"use client";

import { useState, type ReactNode } from "react";
import { BrandMark } from "@/components/brand/Brand";
import { Page, Section } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useModeBack } from "./useModeBack";
import { ChatGreeting, PromptCards, useFirstName } from "./ChatChrome";
import VoiceScreen from "./voice/VoiceScreen";
import BillScreen from "./bill/BillScreen";
import PlannerScreen from "./planner/PlannerScreen";
import PlanInterview from "./plan/PlanInterview";
import { PremiumSheet } from "./premium/PremiumSheet";
import { useAiAccess } from "./premium/useAiAccess";
import { lockState } from "./premium/lockState";
import { track } from "@/lib/analytics/client";
import type { AiFeature } from "@/lib/ai/access";

type Mode = "chat" | "voice" | "bill" | "plan";

/**
 * AlloCat AI tab (allocat-design chat-modes.html → chat.html). The hub lists
 * the modes (Chat, Voice log, Bill log, Budget planning). Chat is the AI
 * Planner (./planner/PlannerScreen) for questions about your money and
 * changes by card. Budget planning runs its interview (./plan/PlanInterview),
 * then shows the plan in its own Planner conversation, never in Chat. Voice
 * log and Bill log open their own screens. A mode opened once stays mounted while you
 * are on the AI tab, so back (or an accidental back) parks it: a reply keeps
 * streaming, a bill keeps reading, answers stay, and tapping the card again
 * continues where you were. Each mode's "New chat" clears it.
 * Free accounts see the modes locked with one small try each.
 */
export default function ChatScreen() {
  const [premiumOpen, setPremiumOpen] = useState(false);
  const access = useAiAccess();
  const [active, setActive] = useState<Mode | null>(null);
  const [opened, setOpened] = useState<Mode[]>([]);
  /** Bumped by "New chat" (and by a finished interview) to start a mode over. */
  const [keys, setKeys] = useState<Record<Mode, number>>({
    chat: 0,
    voice: 0,
    bill: 0,
    plan: 0,
  });
  const [seeded, setSeeded] = useState<{
    seed: string;
    planToken: string;
  } | null>(null);
  const haptic = useHaptic();
  const firstName = useFirstName();

  const show = (mode: Mode) => {
    haptic.light();
    setOpened((o) => (o.includes(mode) ? o : [...o, mode]));
    setActive(mode);
  };
  const restart = (mode: Mode) =>
    setKeys((k) => ({ ...k, [mode]: k[mode] + 1 }));
  /** Budget planning's "Start over": a new interview, and a new plan conversation after it. */
  const startPlanOver = () => {
    setSeeded(null);
    restart("plan");
  };

  // Back (in-app chevron, Android button, browser) parks the mode and shows the hub.
  const back = useModeBack(active !== null, () => setActive(null));

  const slot = (mode: Mode, node: ReactNode) =>
    opened.includes(mode) ? (
      <div key={mode} className="ai-mode" hidden={active !== mode}>
        {node}
      </div>
    ) : null;

  const modes = (
    <>
      {slot(
        "chat",
        <PlannerScreen key={keys.chat} thread="chat" onBack={back} />,
      )}
      {slot(
        "voice",
        <VoiceScreen
          key={keys.voice}
          active={active === "voice"}
          onBack={back}
          onNew={() => restart("voice")}
        />,
      )}
      {slot(
        "bill",
        <BillScreen
          key={keys.bill}
          onBack={back}
          onNew={() => restart("bill")}
        />,
      )}
      {slot(
        "plan",
        seeded ? (
          // The plan is its own conversation; it never shows up in Chat.
          <PlannerScreen
            key={keys.plan}
            thread="plan"
            seed={seeded.seed}
            planToken={seeded.planToken}
            onBack={back}
            onNew={startPlanOver}
          />
        ) : (
          <PlanInterview
            key={keys.plan}
            onBack={back}
            onNew={startPlanOver}
            onDone={(seed, planToken) => setSeeded({ seed, planToken })}
          />
        ),
      )}
    </>
  );

  /** Free accounts: a used-up mode opens the Premium sheet instead. */
  const gated = (feature: AiFeature, mode: Mode) => {
    // A mode already open on this tab just continues; no new try, no gate.
    if (opened.includes(mode)) return show(mode);
    const lock = lockState(access.data, feature);
    if (lock.locked) {
      haptic.light();
      track("ai_locked_tapped", { feature });
      setPremiumOpen(true);
      return;
    }
    if (lock.label) track("ai_trial_used", { feature });
    show(mode);
  };
  const badge = (feature: AiFeature) => {
    const lock = lockState(access.data, feature);
    return { badge: lock.label, locked: lock.locked };
  };

  return (
    <>
      {modes}
      <div className="ai-hub-wrap" hidden={active !== null}>
        <Page tabbed>
          <Section>
            <div className="ai-hub">
              <span className="chat-avatar ai-hub-avatar">
                <BrandMark title="" />
              </span>
              <ChatGreeting name={firstName}>
                How can I help you today?
              </ChatGreeting>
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
                    onClick: () => gated("chat", "chat"),
                  },
                  {
                    id: "ai-mode-voice",
                    icon: <Icon name="solar:microphone-bold" />,
                    tone: "tone-pink",
                    title: "Voice log",
                    text: "Say what you spent",
                    ...badge("voice"),
                    onClick: () => gated("voice", "voice"),
                  },
                  {
                    id: "ai-mode-bill",
                    icon: <Icon name="solar:bill-list-bold" />,
                    tone: "tone-orange",
                    title: "Bill log",
                    text: "Snap a bill or upload a bank statement",
                    ...badge("bill"),
                    onClick: () => gated("bill", "bill"),
                  },
                  {
                    id: "ai-mode-budget",
                    icon: <Icon name="solar:pie-chart-2-bold" />,
                    tone: "tone-green",
                    title: "Budget planning",
                    text: "Answer a few questions, get a plan",
                    ...badge("chat"),
                    onClick: () => gated("chat", "plan"),
                  },
                ]}
              />
            </div>
          </Section>
          <PremiumSheet open={premiumOpen} onOpenChange={setPremiumOpen} />
        </Page>
      </div>
    </>
  );
}
