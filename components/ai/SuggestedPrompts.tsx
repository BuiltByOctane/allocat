"use client";

import { Icon } from "@/components/ui/Icon";
import { PromptCards } from "./ChatChrome";

/** Starter questions shown as cards in an empty chat. */
export default function SuggestedPrompts({ onSelect }: { onSelect: (prompt: string) => void }) {
  const items = [
    {
      icon: <Icon name="solar:pie-chart-2-bold" />,
      tone: "tone-blue",
      text: "How is my budget looking this month?",
    },
    {
      icon: <Icon name="solar:fire-bold" />,
      tone: "tone-orange",
      text: "Which category am I overspending in?",
    },
    {
      icon: <Icon name="solar:target-bold" />,
      tone: "tone-green",
      text: "How close am I to my savings goals?",
    },
    {
      icon: <Icon name="solar:scissors-bold" />,
      tone: "tone-pink",
      text: "Where can I cut spending this month?",
    },
  ];
  return (
    <PromptCards
      label="Suggested questions"
      items={items.map((item) => ({ ...item, onClick: () => onSelect(item.text) }))}
    />
  );
}
