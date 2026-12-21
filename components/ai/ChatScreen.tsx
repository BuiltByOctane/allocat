"use client";

import { useState } from "react";
import { BrandMark } from "@/components/brand/Brand";
import { Page, Section } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useModeBack } from "./useModeBack";
import { ChatGreeting, PromptCards, useFirstName } from "./ChatChrome";
import VoiceScreen from "./voice/VoiceScreen";
import BillScreen from "./bill/BillScreen";
import PlannerScreen from "./planner/PlannerScreen";
import { PremiumSheet } from "./premium/PremiumSheet";
import { useAiAccess } from "./premium/useAiAccess";
import { lockState } from "./premium/lockState";
import { track } from "@/lib/analytics/client";
import type { AiFeature } from "@/lib/ai/access";

const BUDGET_PROMPT = "Help me plan my budget for this month.";

/**
 * AlloCat AI tab (allocat-design chat-modes.html → chat.html). With no
 * conversation it shows the modes screen (Chat, Voice log, Bill log, Budget
 * planning). Chat and Budget planning open the AI Planner
 * (./planner/PlannerScreen); Voice log and Bill log open their own screens.
 * Free accounts see the modes locked with one small try each.
 */
export default function ChatScreen() {
  const [premiumOpen, setPremiumOpen] = useState(false);
  const access = useAiAccess();
  const [planner, setPlanner] = useState<{ seed?: string } | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [billOpen, setBillOpen] = useState(false);
  const haptic = useHaptic();
  const firstName = useFirstName();

  const openChat = (seed?: string) => {
    haptic.light();
    setPlanner({ seed });
  };

  // Back (in-app chevron, Android button, browser) closes the mode, not the tab.
  const back = useModeBack(voiceOpen || billOpen || !!planner, () => {
    setVoiceOpen(false);
    setBillOpen(false);
    setPlanner(null);
  });

  if (voiceOpen) return <VoiceScreen onBack={back} />;
  if (billOpen) return <BillScreen onBack={back} />;
  if (planner) return <PlannerScreen seed={planner.seed} onBack={back} />;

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
