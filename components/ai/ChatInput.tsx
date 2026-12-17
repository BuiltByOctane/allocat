"use client";

import { useRef, useEffect } from "react";
import { Icon } from "@/components/ui/Icon";

interface ChatInputProps {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  /** A reply is streaming: typing stays allowed, sending waits. */
  busy?: boolean;
}

/** Glass capsule composer with a round send button (allocat-design chat.css). */
export default function ChatInput({ value, onChange, onSend, busy }: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const canSend = !busy && value.trim() !== "";

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [value]);

  return (
    <footer className="composer">
      <form
        className="composer-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (canSend) onSend();
        }}
      >
        <div className="composer-field">
          <textarea
            ref={textareaRef}
            id="ai-chat-input"
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (canSend) onSend();
              }
            }}
            placeholder="Message AlloCat…"
            aria-label="Message"
            autoComplete="off"
            enterKeyHint="send"
          />
          <button
            id="ai-chat-send"
            className="composer-send"
            type="submit"
            aria-label="Send message"
            disabled={!canSend}
            // Keep focus (and the soft keyboard) in the textarea when tapping send.
            onPointerDown={(e) => e.preventDefault()}
          >
            <Icon name="solar:arrow-up-bold" />
          </button>
        </div>
      </form>
    </footer>
  );
}
