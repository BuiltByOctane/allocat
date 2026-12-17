"use client";

import { List, Row } from "@/components/kit";
import type { SolarIconName } from "@/components/ui/Icon";
import type { RowTone } from "@/components/kit";

const SUGGESTED_PROMPTS: { text: string; icon: SolarIconName; tone: RowTone }[] = [
  { text: "How is my budget looking this month?", icon: "solar:wallet-bold", tone: "blue" },
  { text: "Which category am I overspending in?", icon: "solar:fire-bold", tone: "red" },
  { text: "How close am I to my savings goals?", icon: "solar:target-bold", tone: "green" },
  { text: "What's my current net worth?", icon: "solar:graph-up-bold", tone: "indigo" },
  { text: "Summarise my debts and suggest a payoff priority.", icon: "solar:card-bold", tone: "orange" },
  { text: "Where can I cut spending this month?", icon: "solar:scissors-bold", tone: "teal" },
];

interface SuggestedPromptsProps {
  onSelect: (prompt: string) => void;
  /** `list` = inset list (modes screen), `chips` = wrapping chips (empty chat). */
  variant?: "list" | "chips";
}

export default function SuggestedPrompts({ onSelect, variant = "list" }: SuggestedPromptsProps) {
  if (variant === "chips") {
    return (
      <div className="chip-wrap chat-suggestions" aria-label="Suggested questions">
        {SUGGESTED_PROMPTS.map((p) => (
          <button key={p.text} type="button" className="chip-filter" onClick={() => onSelect(p.text)}>
            {p.text}
          </button>
        ))}
      </div>
    );
  }

  return (
    <List>
      {SUGGESTED_PROMPTS.map((p) => (
        <Row key={p.text} icon={p.icon} tone={p.tone} title={p.text} wrap chevron onClick={() => onSelect(p.text)} />
      ))}
    </List>
  );
}
