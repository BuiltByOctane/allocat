"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { track } from "@/lib/analytics/client";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

const PREMIUM_TEXT =
  "That was the last of your free messages. AlloCat AI chat is part of Premium.";
const RATE_LIMIT_TEXT = "Whoa, slow down a sec! 😅 Give me a minute and try again.";
const ERROR_TEXT = "Oops, something went wrong. Try again in a sec! 🙈";

/**
 * Text deltas in one chunk of the OpenAI-style SSE stream from /api/ai/chat.
 * Stops at `[DONE]`; non-data and malformed lines are skipped.
 */
export function extractDeltas(chunk: string): string[] {
  const deltas: string[] = [];
  for (const line of chunk.split("\n")) {
    if (!line.startsWith("data: ")) continue;
    const data = line.slice(6).trim();
    if (data === "[DONE]") break;
    try {
      const delta = JSON.parse(data)?.choices?.[0]?.delta?.content;
      if (typeof delta === "string" && delta) deltas.push(delta);
    } catch {
      // skip malformed SSE lines
    }
  }
  return deltas;
}

/**
 * AlloCat AI conversation state: POSTs the history to /api/ai/chat and streams
 * the SSE reply into the last assistant message. The conversation lives in
 * memory only; the in-flight request is aborted on `reset()` and on unmount.
 */
export function useChat(opts: { onPremiumRequired?(): void; onReplied?(): void } = {}) {
  const optsRef = useRef(opts);
  useEffect(() => {
    optsRef.current = opts;
  });
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [startedAt, setStartedAt] = useState<Date | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const sendMessage = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || isStreaming) return;
      track("ai_chat_sent", { first_in_session: messages.length === 0 });
      if (messages.length === 0) setStartedAt(new Date());

      const nextMessages: ChatMessage[] = [...messages, { role: "user", content: trimmed }];
      const assistantIdx = nextMessages.length;
      setMessages([...nextMessages, { role: "assistant", content: "" }]);
      setIsStreaming(true);

      const setAssistant = (content: string) =>
        setMessages((prev) => {
          const updated = [...prev];
          updated[assistantIdx] = { role: "assistant", content };
          return updated;
        });

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch("/api/ai/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: nextMessages }),
          signal: controller.signal,
        });

        // Premium and the burst limit are the "no"s the chat can give. Say them
        // plainly rather than letting them surface as a connection error.
        if (res.status === 402) {
          setAssistant(PREMIUM_TEXT);
          optsRef.current.onPremiumRequired?.();
          return;
        }

        if (res.status === 429) {
          setAssistant(RATE_LIMIT_TEXT);
          return;
        }

        if (!res.ok || !res.body) throw new Error("Failed to connect to AlloCat AI.");

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const deltas = extractDeltas(decoder.decode(value, { stream: true }));
          if (deltas.length) {
            accumulated += deltas.join("");
            setAssistant(accumulated);
          }
        }
      } catch (err: unknown) {
        if (err instanceof Error && err.name === "AbortError") return;
        setAssistant(ERROR_TEXT);
      } finally {
        optsRef.current.onReplied?.();
        if (abortRef.current === controller) {
          setIsStreaming(false);
          abortRef.current = null;
        }
      }
    },
    [messages, isStreaming],
  );

  /** Abort any reply in flight and start a fresh conversation. */
  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setMessages([]);
    setStartedAt(null);
  }, []);

  return { messages, isStreaming, startedAt, sendMessage, reset };
}
