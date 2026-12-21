"use client";

import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brand/Brand";
import { Page, Section } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { useHaptic } from "@/lib/hooks/useHaptic";
import ChatInput from "./ChatInput";
import { ChatGreeting, ChatHeader, PromptCards, useFirstName } from "./ChatChrome";
import ChatMessage from "./ChatMessage";
import SuggestedPrompts from "./SuggestedPrompts";
import VoiceScreen from "./voice/VoiceScreen";
import BillScreen from "./bill/BillScreen";
import { useChat } from "./useChat";
import { PremiumSheet } from "./premium/PremiumSheet";
import { useAiAccess, useRefreshAiAccess } from "./premium/useAiAccess";
import { lockState } from "./premium/lockState";
import { track } from "@/lib/analytics/client";
import type { AiFeature } from "@/lib/ai/access";

const BUDGET_PROMPT = "Help me plan my budget for this month.";

function formatTime(date: Date) {
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/**
 * AlloCat AI tab (allocat-design chat-modes.html → chat.html). With no
 * conversation it shows the modes screen (Chat, Voice log, Bill log, Budget
 * planning); a mode opens the conversation view, whose composer is pinned
 * above the soft keyboard while only the message list scrolls. Voice log
 * and Bill log open their own screens (./voice/VoiceScreen, ./bill/BillScreen).
 */
export default function ChatScreen() {
  const [premiumOpen, setPremiumOpen] = useState(false);
  const access = useAiAccess();
  const refreshAccess = useRefreshAiAccess();
  const { messages, isStreaming, startedAt, sendMessage, reset } = useChat({
    onPremiumRequired: () => setPremiumOpen(true),
    onReplied: refreshAccess,
  });
  const [open, setOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [billOpen, setBillOpen] = useState(false);
  const [input, setInput] = useState("");
  const bodyRef = useRef<HTMLDivElement>(null);
  const haptic = useHaptic();
  const firstName = useFirstName();

  useEffect(() => {
    const body = bodyRef.current;
    if (body) body.scrollTo({ top: body.scrollHeight, behavior: "smooth" });
  }, [messages]);

  const openChat = (prompt?: string) => {
    haptic.light();
    setOpen(true);
    if (prompt) void sendMessage(prompt);
  };

  const backToModes = () => {
    reset();
    setInput("");
    setOpen(false);
  };

  if (voiceOpen) return <VoiceScreen onBack={() => setVoiceOpen(false)} />;
  if (billOpen) return <BillScreen onBack={() => setBillOpen(false)} />;

  /** Free accounts: a used-up mode opens the Premium sheet instead. */
  const gated = (feature: AiFeature, open: () => void) => {
    const lock = lockState(access.data, feature);
    if (lock.locked) {
      haptic.light();
      track("ai_locked_tapped", { feature });
      setPremiumOpen(true);
      return;
    }
    if (lock.label) track("ai_trial_used", { feature });
    open();
  };
  const badge = (feature: AiFeature) => {
    const lock = lockState(access.data, feature);
    return { badge: lock.label, locked: lock.locked };
  };

  if (!open && messages.length === 0) {
    return (
      <Page tabbed>
        <Section>
          <div className="ai-hub">
            <span className="chat-avatar ai-hub-avatar">
              <BrandMark title="" />
            </span>
            <ChatGreeting name={firstName}>How can I help you today?</ChatGreeting>
            <PromptCards
              label="AI modes"
              items={[
                {
                  id: "ai-mode-chat",
                  icon: <Icon name="solar:chat-round-dots-bold" />,
                  tone: "tone-blue",
                  title: "Chat",
                  text: "Ask about your money",
                  ...badge("chat"),
                  onClick: () => gated("chat", () => openChat()),
                },
                {
                  id: "ai-mode-voice",
                  icon: <Icon name="solar:microphone-bold" />,
                  tone: "tone-pink",
                  title: "Voice log",
                  text: "Say what you spent",
                  ...badge("voice"),
                  onClick: () =>
                    gated("voice", () => {
                      haptic.light();
                      setVoiceOpen(true);
                    }),
                },
                {
                  id: "ai-mode-bill",
                  icon: <Icon name="solar:bill-list-bold" />,
                  tone: "tone-orange",
                  title: "Bill log",
                  text: "Snap or upload a bill",
                  ...badge("bill"),
                  onClick: () =>
                    gated("bill", () => {
                      haptic.light();
                      setBillOpen(true);
                    }),
                },
                {
                  id: "ai-mode-budget",
                  icon: <Icon name="solar:pie-chart-2-bold" />,
                  tone: "tone-green",
                  title: "Budget planning",
                  text: "Plan your month",
                  ...badge("chat"),
                  onClick: () => gated("chat", () => openChat(BUDGET_PROMPT)),
                },
              ]}
            />
          </div>
        </Section>
        <PremiumSheet open={premiumOpen} onOpenChange={setPremiumOpen} />
      </Page>
    );
  }

  const last = messages.length - 1;

  return (
    <div className="chat-screen" data-no-ptr>
      <ChatHeader
        onBack={backToModes}
        action={
          messages.length > 0 ? (
            <button
              type="button"
              className="chat-header-action"
              id="ai-chat-new"
              aria-label="New chat"
              disabled={isStreaming}
              onClick={() => {
                haptic.light();
                reset();
                setInput("");
              }}
            >
              <Icon name="solar:pen-new-square-linear" />
            </button>
          ) : null
        }
      />

      <div className="chat-body" ref={bodyRef} role="log" aria-live="polite" aria-label="Conversation">
        {messages.length === 0 ? (
          <div className="chat-empty">
            <ChatGreeting name={firstName}>Ask me anything about your money.</ChatGreeting>
            <SuggestedPrompts onSelect={(p) => void sendMessage(p)} />
          </div>
        ) : (
          <>
            {startedAt ? (
              <p className="msg-time">
                <b>Today</b> {formatTime(startedAt)}
              </p>
            ) : null}
            {messages.map((msg, i) => (
              <ChatMessage
                key={i}
                role={msg.role}
                content={msg.content}
                isStreaming={isStreaming && i === last && msg.role === "assistant"}
              />
            ))}
          </>
        )}
      </div>

      <ChatInput
        value={input}
        onChange={setInput}
        busy={isStreaming}
        onSend={() => {
          const text = input;
          setInput("");
          void sendMessage(text);
        }}
      />
      <PremiumSheet open={premiumOpen} onOpenChange={setPremiumOpen} />
    </div>
  );
}
