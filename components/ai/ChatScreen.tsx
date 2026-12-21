"use client";

import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brand/Brand";
import { Page, PageHead, Section } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { useHaptic } from "@/lib/hooks/useHaptic";
import ChatInput from "./ChatInput";
import ChatMessage from "./ChatMessage";
import SuggestedPrompts from "./SuggestedPrompts";
import VoiceScreen from "./voice/VoiceScreen";
import BillScreen from "./bill/BillScreen";
import { useChat } from "./useChat";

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
  const { messages, isStreaming, startedAt, sendMessage, reset } = useChat();
  const [open, setOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [billOpen, setBillOpen] = useState(false);
  const [input, setInput] = useState("");
  const bodyRef = useRef<HTMLDivElement>(null);
  const haptic = useHaptic();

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

  if (!open && messages.length === 0) {
    return (
      <Page tabbed>
        <PageHead title="AlloCat" />
        <Section>
          <ul className="mode-cards">
            <li>
              <button type="button" className="card mode-card" id="ai-mode-chat" onClick={() => openChat()}>
                <span className="row-icon tone-blue">
                  <Icon name="solar:chat-round-dots-bold" />
                </span>
                <span className="card-title">Chat</span>
                <span className="mode-card-text">Ask about your money</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                className="card mode-card"
                id="ai-mode-voice"
                onClick={() => {
                  haptic.light();
                  setVoiceOpen(true);
                }}
              >
                <span className="row-icon tone-pink">
                  <Icon name="solar:microphone-bold" />
                </span>
                <span className="card-title">Voice log</span>
                <span className="mode-card-text">Say what you spent</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                className="card mode-card"
                id="ai-mode-bill"
                onClick={() => {
                  haptic.light();
                  setBillOpen(true);
                }}
              >
                <span className="row-icon tone-orange">
                  <Icon name="solar:bill-list-bold" />
                </span>
                <span className="card-title">Bill log</span>
                <span className="mode-card-text">Snap or upload a bill</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                className="card mode-card"
                id="ai-mode-budget"
                onClick={() => openChat(BUDGET_PROMPT)}
              >
                <span className="row-icon tone-green">
                  <Icon name="solar:pie-chart-2-bold" />
                </span>
                <span className="card-title">Budget planning</span>
                <span className="mode-card-text">Plan your month</span>
              </button>
            </li>
          </ul>
        </Section>
      </Page>
    );
  }

  const last = messages.length - 1;

  return (
    <div className="chat-screen" data-no-ptr>
      <header className="chat-header">
        <button type="button" className="icon-btn" id="ai-chat-close" aria-label="Back to modes" onClick={backToModes}>
          <Icon name="solar:alt-arrow-left-linear" />
        </button>
        <div className="chat-peer">
          <span className="chat-avatar">
            <BrandMark title="" />
          </span>
          <div className="chat-peer-text">
            <h1 className="chat-peer-name">AlloCat</h1>
            <span className="chat-peer-status">{isStreaming ? "Typing…" : "Active now"}</span>
          </div>
        </div>
        <span className="chat-header-spacer" aria-hidden="true" />
      </header>

      <div className="chat-body" ref={bodyRef} role="log" aria-live="polite" aria-label="Conversation">
        {messages.length === 0 ? (
          <>
            <div className="msg-group msg-group--in">
              <div className="bubble">Hi! I&apos;m AlloCat.</div>
              <div className="bubble">
                Ask me anything about your money: your budget, spending, goals, net worth or debts.
              </div>
            </div>
            <SuggestedPrompts onSelect={(p) => void sendMessage(p)} />
          </>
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
    </div>
  );
}
