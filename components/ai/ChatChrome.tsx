"use client";

import type { ReactNode } from "react";
import { BrandMark } from "@/components/brand/Brand";
import { Icon } from "@/components/ui/Icon";
import { useProfile } from "@/lib/hooks/useProfile";

/** The signed-in user's first name, or "" until the profile loads. */
export function useFirstName(): string {
  const { data: profile } = useProfile();
  return profile?.full_name?.trim().split(/\s+/)[0] ?? "";
}

/**
 * Shared header of every AI screen (Chat, Voice log, Bill log): back on the
 * left, AlloCat's avatar centred with the mode as a pill badge and the name
 * underneath, an optional round action on the right.
 */
export function ChatHeader({
  mode,
  status,
  onBack,
  action,
}: {
  mode: string;
  /** Replaces the name line, e.g. "Typing…" while a reply streams. */
  status?: string | null;
  onBack(): void;
  action?: ReactNode;
}) {
  return (
    <header className="chat-header">
      <button type="button" className="chat-header-back" aria-label="Back to modes" onClick={onBack}>
        <Icon name="solar:alt-arrow-left-linear" />
      </button>
      <div className="chat-peer">
        <span className="chat-avatar">
          <BrandMark title="" />
          <span className="chat-avatar-badge">{mode}</span>
        </span>
        <h1 className={`chat-peer-name${status ? " is-status" : ""}`}>{status || "AlloCat"}</h1>
      </div>
      <span className="chat-header-side">{action}</span>
    </header>
  );
}

/** Big two-tone greeting: gradient "Hello, Name", muted question below. */
export function ChatGreeting({ name, children }: { name: string; children: ReactNode }) {
  return (
    <h2 className="chat-greeting">
      <span className="chat-greeting-hello">{name ? `Hello, ${name}` : "Hello"}</span>
      <span className="chat-greeting-ask">{children}</span>
    </h2>
  );
}

export interface PromptCardItem {
  id?: string;
  icon: ReactNode;
  tone: string;
  title?: string;
  text: string;
  disabled?: boolean;
  onClick(): void;
}

/** 2-up grid of tall cards: round icon at the top, text at the bottom. */
export function PromptCards({ items, label }: { items: PromptCardItem[]; label: string }) {
  return (
    <ul className="prompt-cards" aria-label={label}>
      {items.map((item) => (
        <li key={item.id ?? item.text}>
          <button
            type="button"
            id={item.id}
            className="card prompt-card"
            disabled={item.disabled}
            onClick={item.onClick}
          >
            <span className={`prompt-card-icon ${item.tone}`}>{item.icon}</span>
            <span className="prompt-card-body">
              {item.title ? <span className="prompt-card-title">{item.title}</span> : null}
              <span className="prompt-card-text">{item.text}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
