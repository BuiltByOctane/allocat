"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { resetAiTrials, setAiPremium } from "@/lib/admin/aiActions";

/** Grant or revoke AI Premium for one account, and give its free tries back. */
export function AiPremiumControls({
  userId,
  premium,
  note,
}: {
  userId: string;
  premium: boolean;
  note: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [text, setText] = useState(note ?? "");

  const run = (fn: () => Promise<{ ok: true } | { error: string }>, okMsg: string) => {
    setMsg(null);
    startTransition(async () => {
      const res = await fn();
      setMsg("error" in res ? `Error: ${res.error}` : okMsg);
      if (!("error" in res)) router.refresh();
    });
  };

  return (
    <div className="flex flex-col gap-3">
      <input
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Note (optional)"
        className="h-9 rounded-[var(--r-control)] border border-border bg-transparent px-3 text-[13px]"
      />
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant={premium ? "outline" : "primary"}
          disabled={pending}
          onClick={() => run(() => setAiPremium(userId, !premium, text), premium ? "Premium removed" : "Premium granted")}
        >
          {premium ? "Remove Premium" : "Grant Premium"}
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => resetAiTrials(userId), "Free tries reset")}>
          Reset free tries
        </Button>
      </div>
      {msg ? <p className="text-[13px] leading-[18px] text-muted-foreground">{msg}</p> : null}
    </div>
  );
}
