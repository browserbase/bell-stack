"use client";

import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaViewport,
  ScrollAreaScrollToEnd,
} from "@ui-sdk/react/scroll-area";
import { Button } from "@ui-sdk/react/button";
import { signInEnding, type Answer, type Interaction } from "eve/events";
import type { EveMessage } from "eve/react";
import { ApprovalRequest } from "./approval-request";
import { Icon } from "../ui/icon";

type Props = {
  messages: readonly EveMessage[];
  pending: readonly Pick<Interaction, "interactionId" | "request">[];
  onRespond: (answer: Answer) => Promise<void>;
  onNewConversation: () => Promise<void>;
  waiting: boolean;
  busy: boolean;
  error: string;
  status: string;
};

export function MessageThread({
  messages,
  pending,
  onRespond,
  onNewConversation,
  waiting,
  busy,
  error,
  status,
}: Props) {
  const visible = messages.flatMap((message) => {
    const parts = message.parts.map((part, index) => {
      if (part.type === "text" && part.text)
        return (
          <p key={part.id ?? index} className="whitespace-pre-wrap wrap-anywhere not-first:mt-2">
            {part.text}
          </p>
        );

      const interaction = part.type === "tool" ? part.interaction
        : part.type === "interaction" ? part : undefined;
      if (interaction?.request.kind === "sign-in")
        return <SignInPrompt key={interaction.interactionId} interaction={interaction} />;
      return null;
    });
    return parts.some(Boolean) ? [{ id: message.id, role: message.role, parts }] : [];
  });
  return (
    <ScrollArea
      stickToEnd
      className="relative min-h-0 flex-1 rounded-none border-0"
    >
      <ScrollAreaViewport
        role="log"
        aria-label="Conversation with Bell"
        className="h-full w-full overflow-x-hidden!"
      >
        <ScrollAreaContent className="px-3 pb-2 pt-5">
          <p className="mb-5 text-center text-[11px] leading-4 text-[#6b6b72]">
            iMessage
          </p>
          <div className="message-bubble message-incoming" data-tail>
            What can I help with?
          </div>
          {visible.map((message, messageIndex) => (
            <article
              key={message.id}
              aria-label={message.role === "user" ? "You" : "Bell"}
              data-tail={
                visible[messageIndex + 1]?.role !== message.role || undefined
              }
              className={`message-bubble mt-2 ${message.role === "user" ? "message-outgoing" : "message-incoming"}`}
            >
              {message.parts}
            </article>
          ))}
          {busy && pending.length === 0 && (
            <div
              className="message-bubble message-incoming mt-3 flex w-fit gap-1 py-3.5!"
              aria-hidden="true"
            >
              <span className="typing-dot" />
              <span className="typing-dot" />
              <span className="typing-dot" />
            </div>
          )}
          {pending.map((interaction) => (
            <ApprovalRequest
              key={interaction.interactionId}
              interaction={interaction}
              onRespond={onRespond}
            />
          ))}
          {error && (
            <p
              role="alert"
              className="mt-3 rounded-xl bg-red-50 p-3 text-[12px] leading-5 text-error"
            >
              {error}{" "}
              <Button
                type="button"
                className="inline h-auto border-0 bg-transparent p-0 text-inherit underline disabled:opacity-50"
                disabled={waiting}
                onClick={() => void onNewConversation()}
              >
                Start a fresh conversation
              </Button>
            </p>
          )}
          <p
            role="status"
            className="mt-4 text-center text-[11px] text-[#6b6b72] empty:mt-0"
          >
            {pending.length ? "Bell needs your reply" : status}
          </p>
        </ScrollAreaContent>
      </ScrollAreaViewport>
      <ScrollAreaScrollToEnd className="jump-to-latest">
        Latest messages
      </ScrollAreaScrollToEnd>
    </ScrollArea>
  );
}

function SignInPrompt({ interaction: { request, outcome } }: { interaction: Interaction }) {
  const name = request.signIn?.displayName ?? "Account";
  const url = request.link?.url ?? request.signIn?.url;
  const ending = outcome && signInEnding(outcome);
  return (
    <section className="connection-prompt" aria-label={`${name} connection`}>
      <p className="flex items-center gap-2 font-semibold">
        <Icon name={ending === "connected" ? "check" : "lock"} className="size-4 shrink-0" />
        {ending ? `${name} ${ending}.` : request.prompt}
      </p>
      {!ending && (
        <>
          {request.signIn?.instructions && <p>{request.signIn.instructions}</p>}
          {request.signIn?.userCode && <p>{request.signIn.userCode}</p>}
          {url && (
            <a className="connection-action" href={url} target="_blank" rel="noopener noreferrer">
              {request.link?.label ?? `Connect ${name}`}
              <Icon name="arrowUpRight" className="size-3.5 shrink-0" />
              <span className="sr-only">, opens in a new tab</span>
            </a>
          )}
        </>
      )}
    </section>
  );
}
