"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { grantCredits, resyncSubscription } from "@/lib/admin/subscriptionActions";

type Result = { ok: true } | { error: string };

function useRun() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const run = (fn: () => Promise<Result>, okMsg: string) => {
    setMsg(null);
    startTransition(async () => {
      const res = await fn();
      setMsg("error" in res ? `Error: ${res.error}` : okMsg);
      if (!("error" in res)) router.refresh();
    });
  };
  return { pending, msg, run };
}

/** Table-row button: read this account's purchases from Adapty again. */
export function SyncSubscriptionButton({ userId }: { userId: string }) {
  const { pending, msg, run } = useRun();
  return (
    <span className="inline-flex items-center gap-2">
      {msg ? <span className="text-[13px] leading-[18px] text-muted-foreground">{msg}</span> : null}
      <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => resyncSubscription(userId), "Synced")}>
        {pending ? "Syncing" : "Sync"}
      </Button>
    </span>
  );
}

/** Sync with Adapty and add pack credits, for one account. */
export function SubscriptionControls({ userId }: { userId: string }) {
  const { pending, msg, run } = useRun();
  const [credits, setCredits] = useState("");
  const amount = Number(credits);
  const valid = Number.isInteger(amount) && amount >= 1 && amount <= 1000;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => resyncSubscription(userId), "Synced with Adapty")}>
          Sync with Adapty
        </Button>
        <input
          value={credits}
          onChange={(e) => setCredits(e.target.value.replace(/\D/g, ""))}
          inputMode="numeric"
          placeholder="Credits"
          aria-label="Credits to add"
          className="h-9 w-24 rounded-[var(--r-control)] border border-border bg-transparent px-3 text-[13px]"
        />
        <Button
          size="sm"
          variant="outline"
          disabled={pending || !valid}
          onClick={() =>
            run(async () => {
              const res = await grantCredits(userId, amount);
              if (!("error" in res)) setCredits("");
              return res;
            }, `${amount} credits added`)
          }
        >
          Add credits
        </Button>
      </div>
      {msg ? <p className="text-[13px] leading-[18px] text-muted-foreground">{msg}</p> : null}
    </div>
  );
}
