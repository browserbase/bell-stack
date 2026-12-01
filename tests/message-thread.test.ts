import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { EveMessage } from "eve/react";
import type { Interaction } from "eve/events";
import { describe, expect, it } from "vitest";
import { MessageThread } from "../components/phone/message-thread";

const signIn: Interaction = {
  interactionId: "connect-notion",
  turnId: "turn",
  stepIndex: 0,
  status: "open",
  request: {
    kind: "sign-in",
    prompt: "Connect your workspace",
    signIn: { name: "notion", displayName: "Notion", url: "https://example.com/authorize" },
  },
};

function render(parts: EveMessage["parts"]) {
  return renderToStaticMarkup(createElement(MessageThread, {
    messages: [{ id: "message", role: "assistant", parts }],
    pending: [],
    onRespond: async () => {},
    onNewConversation: async () => {},
    waiting: false,
    busy: false,
    error: "",
    status: "",
  }));
}

describe("sign-in prompts in the refreshed conversation", () => {
  it("keeps a standalone sign-in visible without assistant text", () => {
    const html = render([{ ...signIn, type: "interaction" }]);
    expect(html).toContain("Connect your workspace");
    expect(html).toContain('href="https://example.com/authorize"');
  });

  it("renders a completed tool sign-in without the old authorization link", () => {
    const html = render([{
      type: "tool", callId: "call", name: "notion", label: "Notion",
      kind: "tool", state: "completed", stepIndex: 0,
      interaction: { ...signIn, status: "settled", outcome: "accepted" },
    }]);
    expect(html).toContain("Notion connected.");
    expect(html).not.toContain("https://example.com/authorize");
  });
});
