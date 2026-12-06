# Merchant check before purchase

Link approval tells Bell that the operator agreed to spend a given amount at a given merchant. It
does not say who runs the merchant's website. The optional `merchant_check` tool looks the merchant
domain up with [Fidem](https://fidemcheck.com) before Bell asks for that approval, so the
confirmation can include public facts about the counterparty:

- the company the site says runs it, and whether an official register confirms it (EU VIES,
  UK Companies House, or a signed verification file the merchant published);
- when the domain was registered;
- whether the domain is on an open phishing list;
- whether the domain name copies a much older website plus a word such as `sale`, `outlet` or `us`
  (for example a 2026 domain named after a brand whose own site dates from 2008).

These are facts with sources, not a safety verdict. Most real shops come back `not_verified`,
which only means the merchant has not proved control of its domain to Fidem. It is not a reason
to stop a purchase on its own.

## Enable it

Set this in `.env.local` and restart Bell:

```dotenv
BELL_MERCHANT_CHECK_ENABLED=true
```

No key or account is needed. The tool sends only the merchant domain to
`https://fidemcheck.com/api/v1/shop`: never the operator, items, amounts, delivery details or any
credential. A URL is reduced to its host before the request. The tool is off by default and
returns `disabled` without calling the network.

## How Bell uses it

The `create-payment-credential` skill calls `merchant_check` for the merchant domain before
`link__create_spend_request` and repeats its `notice` in the purchase confirmation. When the
domain is on a phishing list, or its name copies an older website, Bell says so and creates the
spend request only if the operator confirms that merchant again. Link's own approval is unchanged.

The first lookup of a domain the service has never seen may return `partial` with
`retryAfterSeconds`. Bell can retry once after that delay or continue with what it has. If the
service does not answer, the tool returns `unavailable` and the purchase flow continues as before.

## Try it

With `pnpm dev` running and the setting enabled, ask Bell to "check the merchant
outdoorvoicessale.com before buying". The result includes `lookalike.otherDomain:
"outdoorvoices.com"`. A long-standing shop such as `allbirds.com` returns `lookalike: null`.
