"use client";

const SUGGESTED_PROMPTS = [
  "How is my budget looking this month?",
  "Which category am I overspending in?",
  "How close am I to my savings goals?",
  "What's my current net worth?",
  "Summarise my debts and suggest a payoff priority.",
  "Where can I cut spending this month?",
];

/** Quick-reply chips under AlloCat's greeting in an empty chat. */
export default function SuggestedPrompts({ onSelect }: { onSelect: (prompt: string) => void }) {
  return (
    <div className="chip-wrap chat-suggestions" aria-label="Suggested questions">
      {SUGGESTED_PROMPTS.map((text) => (
        <button key={text} type="button" className="chip-filter" onClick={() => onSelect(text)}>
          {text}
        </button>
      ))}
    </div>
  );
}
