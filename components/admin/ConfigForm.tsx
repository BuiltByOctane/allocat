"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { saveAppConfig } from "@/lib/admin/actions";
import type { AppFlags } from "@/lib/config/flags";

const FLAG_COPY: Record<keyof AppFlags, { label: string; hint: string }> = {
  ai_enabled: {
    label: "AI",
    hint: "Off refuses the AI Planner chat, Voice log and Bill log. Use if Claude spend runs away.",
  },
  sms_enabled: {
    label: "SMS tracking",
    hint: "Off unmounts the SMS bridge: no live ingest, no queue drain, no rule mirror.",
  },
  daily_ai_messages: {
    label: "Daily AI messages",
    hint: "Unused: AI has no daily cap since AI became Premium (burst limits only). Kept so old configs still parse.",
  },
  analytics_enabled: {
    label: "Product analytics",
    hint: "Off stops PostHog capture + session replay on every client after its next flag fetch.",
  },
  festive_enabled: {
    label: "Festive decorations",
    hint: "Christmas theme: red tab highlight, Santa hat on the Home budget card, drifting app backdrop. No date window, so turn it off here when the season ends. Users can also turn them off in Profile.",
  },
  voice_enabled: {
    label: "Voice log",
    hint: "Off shows \"Voice log is switched off\" in the AI tab and refuses new ElevenLabs sessions. Use if speech-to-text spend runs away.",
  },
  bill_enabled: {
    label: "Bill log",
    hint: "Bill and statement upload in the AI tab. Off shows \"Bill log is switched off\" and refuses new reads.",
  },
  planner_enabled: {
    label: "AI Planner",
    hint: "The AI chat that reads the budget and proposes changes. Off refuses new chat messages.",
  },
};

export function ConfigForm({
  initial,
}: {
  initial: { minAndroidVersionCode: number; updateMessage: string | null; flags: AppFlags };
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [flags, setFlags] = useState<AppFlags>(initial.flags);
  const [minCode, setMinCode] = useState(String(initial.minAndroidVersionCode));
  const [message, setMessage] = useState(initial.updateMessage ?? "");
  const [msg, setMsg] = useState<string | null>(null);

  const save = () => {
    setMsg(null);
    startTransition(async () => {
      const res = await saveAppConfig({
        minAndroidVersionCode: Number(minCode) || 0,
        updateMessage: message,
        flags,
      });
      setMsg("error" in res ? `✕ ${res.error}` : "✓ Saved. Live within 60s");
      if (!("error" in res)) router.refresh();
    });
  };

  const field =
    "field-input";

  return (
    <div className="flex flex-col gap-4">
      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-[12px] leading-[16px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">Kill switches</h2>
        {(Object.keys(FLAG_COPY) as Array<keyof AppFlags>).map((key) => {
          const copy = FLAG_COPY[key];
          const value = flags[key];
          return (
            <div key={key} className="flex items-start justify-between gap-4 border-t border-border pt-3 first:border-0 first:pt-0">
              <div className="min-w-0">
                <div className="text-[13px] leading-[18px] font-semibold">{copy.label}</div>
                <p className="text-[13px] leading-[18px] text-muted-foreground">{copy.hint}</p>
              </div>
              {typeof value === "boolean" ? (
                <button
                  type="button"
                  onClick={() => setFlags((f) => ({ ...f, [key]: !value }))}
                  aria-pressed={value}
                  className={`shrink-0 btn btn--sm ${value ? "btn--tinted" : "btn--danger-tinted"}`}
                >
                  {value ? "On" : "Off"}
                </button>
              ) : (
                <input
                  type="number"
                  min={1}
                  value={value}
                  onChange={(e) =>
                    setFlags((f) => ({ ...f, [key]: Math.max(1, Number(e.target.value) || 1) }))
                  }
                  className={`${field} w-20 shrink-0 font-mono text-right`}
                />
              )}
            </div>
          );
        })}
      </section>

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-[12px] leading-[16px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">Android force-update</h2>
        <p className="text-[13px] leading-[18px] text-muted-foreground">
          Builds with a lower <span className="font-mono">versionCode</span> are hard-blocked by
          ForceUpdateGate. Set to 0 to disable.
        </p>
        <input
          className={`${field} font-mono`}
          type="number"
          min={0}
          value={minCode}
          onChange={(e) => setMinCode(e.target.value)}
          placeholder="min versionCode"
        />
        <textarea
          className={`${field} min-h-[80px] resize-y`}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder="Message shown on the block screen (optional)"
        />
      </section>

      <div className="flex items-center gap-3">
        <Button variant="lime" disabled={pending} loading={pending} onClick={save}>
          Save config
        </Button>
        {msg && <span className="text-[13px] leading-[18px] font-semibold">{msg}</span>}
      </div>
    </div>
  );
}
