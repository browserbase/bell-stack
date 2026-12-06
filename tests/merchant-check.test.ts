import { afterEach, describe, expect, it, vi } from "vitest";
import tool from "../agent/tools/merchant_check";
import { checkMerchant, merchantCheckInput, merchantDomain } from "../server/merchant-check";

const on = { BELL_MERCHANT_CHECK_ENABLED: "true" };
const reply = (value: unknown, status = 200) => vi.fn<typeof fetch>(async () => Response.json(value, { status }));
const lookalike = {
  domain: "brandsale.example",
  decision: "not_verified",
  identity_verified: false,
  lookup_status: "complete",
  notice: "Public lookup: public sources only. The shop has not proved it controls this domain. This is not a sign of fraud. Its name copies brand.example, a much older website: before paying, confirm on brand.example that this shop is theirs.",
  company: { code: "not_published", declared_name: null, registered_name: null },
  domain_registered: { code: "confirmed", registered_on: "2026-03-11" },
  phishing_lists: { code: "not_listed" },
  lookalike_name: { code: "contains_other_brand", other_domain: "brand.example", added_word: "sale", note: "long note" },
  certificates: { issuer: "untrusted page text" },
};

afterEach(() => vi.restoreAllMocks());

describe("merchant check", () => {
  it("is off unless the operator enables it, and then never calls the network", async () => {
    const fetcher = reply(lookalike);
    await expect(checkMerchant({ merchant: "brandsale.example" }, { fetch: fetcher, env: {} })).resolves.toEqual({
      status: "disabled", setting: "BELL_MERCHANT_CHECK_ENABLED",
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sends only the merchant domain and keeps a compact summary", async () => {
    const fetcher = reply(lookalike);
    const output = await checkMerchant({ merchant: "https://www.BrandSale.example/cart?item=1&email=a@b.example" }, { fetch: fetcher, env: on });
    const [url, options] = fetcher.mock.calls[0];
    expect(url).toBe("https://fidemcheck.com/api/v1/shop?domain=brandsale.example");
    expect(options).toMatchObject({ method: "GET", redirect: "error" });
    expect(String(url)).not.toMatch(/cart|item|email/);
    expect(output).toMatchObject({
      status: "checked", domain: "brandsale.example", decision: "not_verified", identityVerified: false,
      domainRegisteredOn: "2026-03-11", phishingListed: false,
      lookalike: { otherDomain: "brand.example", addedWord: "sale" },
      company: { code: "not_published", name: null },
    });
    expect(JSON.stringify(output)).not.toContain("untrusted page text");
  });

  it("reports a verified merchant only when the decision says so", async () => {
    const output = await checkMerchant({ merchant: "shop.example" }, {
      fetch: reply({ decision: "domain_proven", identity_verified: true, lookup_status: "complete", company: { code: "in_register", registered_name: "Shop Example Ltd" } }),
      env: on,
    });
    expect(output).toMatchObject({ identityVerified: false, company: { name: "Shop Example Ltd" }, lookalike: null });
  });

  it("passes through a partial first lookup with its retry hint", async () => {
    const output = await checkMerchant({ merchant: "new.example" }, {
      fetch: reply({ decision: "no_data", lookup_status: "in_progress", retry_after_seconds: 15, phishing_lists: { code: "listed" } }),
      env: on,
    });
    expect(output).toMatchObject({ status: "partial", retryAfterSeconds: 15, phishingListed: true });
  });

  it("degrades to unavailable without leaking response bodies", async () => {
    await expect(checkMerchant({ merchant: "shop.example" }, { fetch: reply({ error: "private" }, 503), env: on }))
      .resolves.toEqual({ status: "unavailable", httpStatus: 503 });
    const failing = vi.fn<typeof fetch>(async () => { throw new TypeError("network"); });
    await expect(checkMerchant({ merchant: "shop.example" }, { fetch: failing, env: on })).resolves.toEqual({ status: "unavailable" });
  });

  it("rejects values that are not public domains", async () => {
    for (const value of ["localhost", "file:///etc/passwd", "javascript:alert(1)", "printer.local", "10.0.0.1", "not a domain"]) {
      expect(merchantDomain(value), value).toBeNull();
    }
    expect(merchantDomain("shop.co.uk")).toBe("shop.co.uk");
    const fetcher = reply(lookalike);
    await expect(checkMerchant({ merchant: "localhost" }, { fetch: fetcher, env: on })).resolves.toEqual({ status: "invalid_merchant" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("exposes a read-only tool with the same schema", () => {
    expect(tool.inputSchema).toBe(merchantCheckInput);
    expect(merchantCheckInput.safeParse({ merchant: "shop.example" }).success).toBe(true);
    expect(tool.description).toMatch(/BELL_MERCHANT_CHECK_ENABLED/);
  });
});
