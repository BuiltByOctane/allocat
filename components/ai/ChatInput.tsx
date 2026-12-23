"use client";

import { useRef, useEffect } from "react";
import { Icon } from "@/components/ui/Icon";

interface ChatInputProps {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  /** A reply is streaming: typing stays allowed, sending waits. */
  busy?: boolean;
  /** Shows a paperclip that picks a bill or statement (photo, PDF or CSV). */
  onAttach?: (files: File[]) => void;
  /** With onAttach: a camera button too (snap a paper bill). */
  camera?: boolean;
  placeholder?: string;
  /** Element ids, for a second composer on the AI tab (modes stay mounted). */
  ids?: { input: string; send: string };
}

/** Glass capsule composer with a round send button (allocat-design chat.css). */
export default function ChatInput({
  value,
  onChange,
  onSend,
  busy,
  onAttach,
  camera,
  placeholder = "Message AlloCat…",
  ids = { input: "ai-chat-input", send: "ai-chat-send" },
}: ChatInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const pick = (input: HTMLInputElement) => {
    const files = [...(input.files ?? [])];
    input.value = "";
    if (files.length) onAttach?.(files);
  };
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
        {onAttach ? (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/*,application/pdf,.pdf,.csv,text/csv"
              multiple
              hidden
              onChange={(e) => pick(e.target)}
            />
            <button
              type="button"
              className="icon-btn composer-add"
              aria-label="Send a bill or statement"
              onClick={() => fileRef.current?.click()}
            >
              <Icon name="solar:paperclip-linear" />
            </button>
            {camera ? (
              <>
                <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => pick(e.target)} />
                <button
                  type="button"
                  className="icon-btn composer-add"
                  aria-label="Take a photo of a bill"
                  onClick={() => cameraRef.current?.click()}
                >
                  <Icon name="solar:camera-linear" />
                </button>
              </>
            ) : null}
          </>
        ) : null}
        <div className="composer-field">
          <textarea
            ref={textareaRef}
            id={ids.input}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (canSend) onSend();
              }
            }}
            placeholder={placeholder}
            aria-label="Message"
            autoComplete="off"
            enterKeyHint="send"
          />
          <button
            id={ids.send}
            className="composer-send"
            type="submit"
            aria-label="Send message"
            disabled={!canSend}
            // Keep focus (and the soft keyboard) in the textarea when tapping send.
            onPointerDown={(e) => e.preventDefault()}
          >
            {/* iOS-style paper plane; the duotone halves are drawn solid in chat.css. */}
            <Icon name="solar:plain-2-bold-duotone" />
          </button>
        </div>
      </form>
    </footer>
  );
}
