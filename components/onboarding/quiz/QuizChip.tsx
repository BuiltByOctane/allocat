"use client";

import { splitEmojiLabel } from "./emojiLabel";

export interface QuizChipProps {
  label: string;
  active: boolean;
  onToggle: () => void;
}

/** Multi-select chip (Q2 Life, Q4 Treat): kit .chip-filter at touch height. */
export function QuizChip({ label, active, onToggle }: QuizChipProps) {
  const { emoji, text } = splitEmojiLabel(label);
  return (
    <button className="chip-filter" type="button" aria-pressed={active} onClick={onToggle}>
      {emoji ? <span aria-hidden="true">{emoji}</span> : null}
      {text}
    </button>
  );
}
