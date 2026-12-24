import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin/guard";
import { getUserAi, getUserDetail, getUserSubscription } from "@/lib/admin/queries";
import { SubscriptionControls } from "@/components/admin/SubscriptionControls";
import { SubscriptionStatusChip } from "@/components/admin/SubscriptionStatusChip";
import { AiPremiumControls } from "@/components/admin/AiPremiumControls";
import { estimateCostUsd } from "@/lib/admin/aiPrices";
import { AI_FEATURES, AI_TRIAL_LIMITS } from "@/lib/ai/access";
import { UserActions } from "@/components/admin/UserActions";
import { Tile } from "@/components/admin/Tile";
import { num, ago, date } from "@/lib/admin/format";

interface ProfileShape {
  id: string;
  email: string;
  full_name: string;
  currency: string;
  is_onboarded: boolean;
  is_supporter: boolean;
  last_app_mode: string | null;
  created_at: string;
  last_seen_at: string | null;
}

export default async function AdminUserDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAdmin();
  const { id } = await params;
  const [detail, ai, billing] = await Promise.all([
    getUserDetail(id),
    getUserAi(id),
    // Null when the billing tables are not deployed yet.
    getUserSubscription(id).catch(() => null),
  ]);
  const profile = detail.profile as unknown as ProfileShape | null;
  if (!profile) notFound();

  const aiTotal = detail.ai_usage_7d.reduce((a, b) => a + b.count, 0);
  const aiCost = ai.cost30d.reduce((sum, r) => sum + (estimateCostUsd(r) ?? 0), 0);
  const trialUsed = (f: string) => ai.trials.find((t) => t.feature === f)?.used ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <Link href="/admin/users" className="text-[13px] leading-[18px] text-muted-foreground hover:text-foreground w-fit">
        ← All users
      </Link>

      <div className="card p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-[22px] leading-[28px] font-bold tracking-[-0.02em]">{profile.full_name || "Unnamed"}</h2>
            <p className="text-[13px] leading-[18px] text-muted-foreground font-mono">{profile.email}</p>
            <p className="text-[13px] leading-[18px] text-muted-foreground font-mono">{profile.id}</p>
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {profile.is_supporter && (
              <span className="chip chip--brand">supporter</span>
            )}
            <span className="chip chip--neutral">
              {profile.last_app_mode ?? "web"}
            </span>
            <span className="chip chip--neutral">{profile.currency}</span>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-x-6 gap-y-2 text-[13px] leading-[18px]">
          <div>
            <span className="text-muted-foreground">Joined </span>
            <span className="font-mono">{date(profile.created_at)}</span>
          </div>
          <div>
            <span className="text-muted-foreground">Last seen </span>
            {ago(profile.last_seen_at)}
          </div>
          <div>
            <span className="text-muted-foreground">Onboarded </span>
            {profile.is_onboarded ? "yes" : "no"}
          </div>
          <div>
            <span className="text-muted-foreground">AI · 7d </span>
            <span className="font-mono">{num(aiTotal)}</span>
          </div>
        </div>
      </div>

      <section>
        <h3 className="text-[12px] leading-[16px] font-semibold uppercase tracking-[0.04em] text-muted-foreground mb-2.5">Data</h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {Object.entries(detail.counts).map(([k, v]) => (
            <Tile key={k} label={k.replace(/_/g, " ")} value={num(v)} />
          ))}
        </div>
      </section>

      <section>
        <h3 className="text-[12px] leading-[16px] font-semibold uppercase tracking-[0.04em] text-muted-foreground mb-2.5">AI Premium</h3>
        <div className="card p-5 flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 text-[13px] leading-[18px]">
            <span className={`chip ${ai.premium ? "chip--brand" : "chip--neutral"}`}>{ai.premium ? "Premium" : "Free"}</span>
            {ai.premium && ai.grantedAt ? (
              <span className="text-muted-foreground">
                since {date(ai.grantedAt)}
                {ai.grantedBy ? ` by ${ai.grantedBy}` : ""}
              </span>
            ) : null}
            {ai.note ? <span className="text-muted-foreground">· {ai.note}</span> : null}
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {AI_FEATURES.map((f) => (
              <Tile key={f} label={`${f} tries`} value={`${trialUsed(f)} / ${AI_TRIAL_LIMITS[f]}`} />
            ))}
          </div>
          <AiPremiumControls userId={profile.id} premium={ai.premium} note={ai.note} />
          <div>
            <div className="text-[13px] leading-[18px] text-muted-foreground mb-1.5">
              Last 30 days: ${aiCost.toFixed(2)} estimated
            </div>
            {ai.cost30d.length === 0 ? (
              <p className="text-[13px] leading-[18px] text-muted-foreground">No AI use.</p>
            ) : (
              <div className="divide-y divide-border text-[13px] leading-[18px]">
                {ai.cost30d.map((r) => {
                  const cost = estimateCostUsd(r);
                  return (
                    <div key={`${r.day}-${r.feature}-${r.model}`} className="flex justify-between gap-3 py-1.5">
                      <span className="font-mono">{r.day}</span>
                      <span>{r.feature}</span>
                      <span className="text-muted-foreground truncate">{r.model}</span>
                      <span className="font-mono">{num(r.requests)} req</span>
                      <span className="font-mono">
                        {num(r.input_tokens + r.cache_read_tokens + r.cache_write_tokens)} in / {num(r.output_tokens)} out
                      </span>
                      <span className="font-mono">{cost === null ? "n/a" : `$${cost.toFixed(3)}`}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      <section>
        <h3 className="text-[12px] leading-[16px] font-semibold uppercase tracking-[0.04em] text-muted-foreground mb-2.5">Subscription</h3>
        <div className="card p-5 flex flex-col gap-4">
          {billing?.subscription ? (
            <div className="flex flex-wrap items-center gap-2 text-[13px] leading-[18px]">
              <SubscriptionStatusChip status={billing.subscription.status} sandbox={billing.subscription.sandbox} />
              <span className="text-muted-foreground">
                {billing.subscription.plan} on {billing.subscription.store} · started {date(billing.subscription.started_at)} ·{" "}
                {billing.subscription.will_renew ? "renews" : "ends"} {date(billing.subscription.expires_at)} · synced{" "}
                {ago(billing.subscription.updated_at)}
              </span>
            </div>
          ) : (
            <p className="text-[13px] leading-[18px] text-muted-foreground">
              {billing ? "No Play subscription." : "Subscription could not be read."}
            </p>
          )}
          {billing ? (
            <div className="grid grid-cols-3 gap-2.5">
              <Tile label="Pack credits left" value={num(billing.packBalance)} />
              <Tile label="Used this month" value={num(billing.periodUsed)} sub="last stored credit month" />
              <Tile label="Used today" value={num(billing.dayUsed)} sub="last stored credit day" />
            </div>
          ) : null}
          <SubscriptionControls userId={profile.id} />
          <p className="text-[13px] leading-[18px] text-muted-foreground">
            Cancel or refund in Play Console, then sync. Added credits never expire and are used after the included ones.
          </p>
        </div>
      </section>

      <section>
        <h3 className="text-[12px] leading-[16px] font-semibold uppercase tracking-[0.04em] text-muted-foreground mb-2.5">Actions</h3>
        <div className="card p-5">
          <UserActions userId={profile.id} email={profile.email} />
        </div>
      </section>

      {detail.feedback.length > 0 && (
        <section>
          <h3 className="text-[12px] leading-[16px] font-semibold uppercase tracking-[0.04em] text-muted-foreground mb-2.5">Feedback from this user</h3>
          <div className="flex flex-col gap-2">
            {detail.feedback.map((f) => (
              <div key={f.id} className="card p-3.5">
                <div className="flex justify-between gap-3 text-[13px] leading-[18px] text-muted-foreground">
                  <span className="font-semibold uppercase">{f.kind}</span>
                  <span className="font-mono">{date(f.created_at)}</span>
                </div>
                <p className="text-[13px] leading-[18px] mt-1 whitespace-pre-wrap">{f.message}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
