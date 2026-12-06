import { defineTool, toolOutput } from "eve/tools";
import { checkMerchant, merchantCheckInput } from "../../server/merchant-check";

export default defineTool({
  description: "Before asking for Link purchase approval, look up public facts about the merchant domain with Fidem: the company the site says runs it and whether an official register confirms it, domain age, open phishing lists, and whether the domain name copies a much older website. Sends only the domain. Facts, not a safety verdict: not_verified alone is common and is not a reason to stop. Disabled unless BELL_MERCHANT_CHECK_ENABLED=true.",
  inputSchema: merchantCheckInput,
  execute: (input, ctx) => checkMerchant(input, { signal: ctx.abortSignal }),
  toModelOutput: output => toolOutput.json(output),
});
