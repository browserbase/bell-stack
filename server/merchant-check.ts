import { z } from "zod";

// Optional pre-purchase merchant lookup with Fidem (https://fidemcheck.com). Public sources only, no API key.
// Only the merchant domain is sent: never the operator, items, amounts or any credential.
const ENDPOINT = "https://fidemcheck.com/api/v1/shop";
const TIMEOUT_MS = 10_000;

export const merchantCheckInput = z.object({
  merchant: z.string().min(3).max(2_048).describe("Merchant domain or checkout URL, for example shop.example or https://shop.example/cart"),
});

export function merchantCheckEnabled(env: Record<string, string | undefined> = process.env) {
  return env.BELL_MERCHANT_CHECK_ENABLED === "true";
}

export function merchantDomain(value: string): string | null {
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    const host = url.hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
    return /^(?=.{4,253}$)([a-z0-9-]{1,63}\.)+[a-z]{2,63}$/.test(host) && !host.endsWith(".local") ? host : null;
  } catch {
    return null;
  }
}

type FidemLookup = {
  domain?: string;
  decision?: string;
  identity_verified?: boolean;
  lookup_status?: string;
  retry_after_seconds?: number;
  notice?: string;
  company?: { code?: string; declared_name?: string | null; registered_name?: string | null; register?: string };
  domain_registered?: { registered_on?: string | null };
  phishing_lists?: { code?: string };
  lookalike_name?: { code?: string; other_domain?: string; added_word?: string };
};

export type MerchantCheck =
  | { status: "disabled"; setting: "BELL_MERCHANT_CHECK_ENABLED" }
  | { status: "invalid_merchant" }
  | { status: "unavailable"; httpStatus?: number }
  | {
      status: "checked" | "partial";
      domain: string;
      decision: string;
      identityVerified: boolean;
      notice: string;
      company: { code: string; name: string | null; register: string | null };
      domainRegisteredOn: string | null;
      phishingListed: boolean;
      lookalike: { otherDomain: string; addedWord: string | null } | null;
      retryAfterSeconds?: number;
      source: string;
    };

function text(value: unknown, max = 600): string | null {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
}

export function summarizeLookup(domain: string, r: FidemLookup): MerchantCheck {
  const lookalike = r.lookalike_name?.code === "contains_other_brand" && text(r.lookalike_name.other_domain, 253);
  return {
    status: r.lookup_status === "complete" ? "checked" : "partial",
    domain,
    decision: text(r.decision, 40) ?? "no_data",
    identityVerified: r.identity_verified === true && r.decision === "verified",
    notice: text(r.notice) ?? "",
    company: {
      code: text(r.company?.code, 40) ?? "not_checked",
      name: text(r.company?.registered_name, 200) ?? text(r.company?.declared_name, 200),
      register: text(r.company?.register, 200),
    },
    domainRegisteredOn: text(r.domain_registered?.registered_on, 10),
    phishingListed: r.phishing_lists?.code === "listed",
    lookalike: lookalike ? { otherDomain: lookalike, addedWord: text(r.lookalike_name?.added_word, 40) } : null,
    ...(r.lookup_status !== "complete" && typeof r.retry_after_seconds === "number" ? { retryAfterSeconds: r.retry_after_seconds } : {}),
    source: "Fidem public lookup (fidemcheck.com): public registers and the merchant's own site",
  };
}

export async function checkMerchant(
  input: z.infer<typeof merchantCheckInput>,
  options: { fetch?: typeof fetch; signal?: AbortSignal; env?: Record<string, string | undefined> } = {},
): Promise<MerchantCheck> {
  if (!merchantCheckEnabled(options.env)) return { status: "disabled", setting: "BELL_MERCHANT_CHECK_ENABLED" };
  const domain = merchantDomain(input.merchant);
  if (!domain) return { status: "invalid_merchant" };
  const signals = [AbortSignal.timeout(TIMEOUT_MS), ...(options.signal ? [options.signal] : [])];
  try {
    const response = await (options.fetch ?? fetch)(`${ENDPOINT}?domain=${encodeURIComponent(domain)}`, {
      method: "GET",
      redirect: "error",
      headers: { accept: "application/json", "user-agent": "bell-stack merchant_check" },
      signal: AbortSignal.any(signals),
    });
    if (!response.ok) return { status: "unavailable", httpStatus: response.status };
    return summarizeLookup(domain, (await response.json()) as FidemLookup);
  } catch (error) {
    options.signal?.throwIfAborted();
    if (error instanceof Error && error.name === "AbortError") throw error;
    return { status: "unavailable" };
  }
}
