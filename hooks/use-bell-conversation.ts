"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useEveAgent } from "eve/react";
import { Client, ClientError, SessionNotActiveError } from "eve/client";
import { activeTurn, openInteractions, type Answer } from "eve/events";
import { browserPreview } from "../app/projection";

export function useBellConversation(sessionId?: string) {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [retiring, setRetiring] = useState(false);
  const sending = useRef(false);
  const agent = useEveAgent({
    initialSession: sessionId ? { sessionId, streamIndex: 0 } : undefined,
    resume: Boolean(sessionId),
    onSessionChange(session) {
      if (session && !sessionId)
        window.history.replaceState(
          null,
          "",
          `/s/${encodeURIComponent(session.sessionId)}`,
        );
    },
  });
  const busy = agent.status === "busy";
  const waiting = busy || agent.status === "resuming" || retiring;
  const pending = openInteractions(agent.view).filter(
    ({ request }) => request.kind !== "sign-in",
  );

  async function send(text: string) {
    const message = text.trim();
    if (!message || waiting || sending.current) return;
    sending.current = true;
    setError("");
    setInput("");
    try {
      await agent.send(message);
    } catch {
      setInput((draft) => draft || text);
      setError(
        "Your message couldn't be sent. If the development server restarted, start a fresh conversation.",
      );
    } finally {
      sending.current = false;
    }
  }

  async function newConversation() {
    if (waiting || sending.current) return;
    setRetiring(true);
    setError("");
    try {
      try {
        if (agent.session) await agent.end();
        else if (sessionId)
          await new Client({ baseUrl: "" }).sessions.attach(sessionId).end();
      } catch (error) {
        const inactive = SessionNotActiveError.is(error) && !error.retryable;
        const expired = ClientError.is(error) && error.code === "session_expired";
        if (!inactive && !expired) throw error;
      }
      agent.newSession();
      setInput("");
      router.push("/");
    } catch {
      setError("Couldn't close this conversation. Please try again.");
    } finally {
      setRetiring(false);
    }
  }

  async function respond(answer: Answer) {
    await agent.respond([answer]);
  }

  async function stop() {
    try {
      await agent.cancel();
    } catch {
      setError("Couldn't stop this request. Please try again.");
    }
  }

  return {
    input,
    setInput,
    busy,
    canStop: activeTurn(agent.view) !== undefined,
    waiting,
    pending,
    messages: agent.messages,
    preview: browserPreview(agent.events),
    status: retiring
      ? "Closing conversation"
      : agent.status === "resuming"
        ? "Reconnecting"
        : busy
          ? "Working…"
          : "",
    error:
      error ||
      (agent.error
        ? "Bell couldn't finish this request. If the development server restarted, start a fresh conversation."
        : ""),
    send,
    respond,
    stop,
    newConversation,
  };
}
