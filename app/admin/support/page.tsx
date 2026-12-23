import Link from "next/link";
import { requireAdmin } from "@/lib/admin/guard";
import { listFeedback, listFoundingMembers, type FoundingMemberRow } from "@/lib/admin/queries";
import { FeedbackList } from "@/components/admin/FeedbackList";
import { Tile } from "@/components/admin/Tile";
import { date, num, pct } from "@/lib/admin/format";

type Tab = "feedback" | "founders";
type Show = "all" | "bought" | "unbought";

const TABS: { id: Tab; label: string }[] = [
  { id: "feedback", label: "Feedback" },
  { id: "founders", label: "Founding members" },
];

const SHOW: { id: Show; label: string }[] = [
  { id: "all", label: "All" },
  { id: "bought", label: "Bought" },
  { id: "unbought", label: "Not bought" },
];

/** Real purchase: sandbox (test) subscriptions never count as bought. */
const bought = (r: FoundingMemberRow) => !!r.subscription && !r.subscription.sandbox;

export default async function AdminSupportPage({
  searchParams,
}: {
  searchParams: Promise<{ resolved?: string; tab?: string; show?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const tab: Tab = params.tab === "founders" ? "founders" : "feedback";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <Link
            key={t.id}
            href={t.id === "feedback" ? "/admin/support" : `/admin/support?tab=${t.id}`}
            aria-pressed={tab === t.id}
            className="chip-filter"
          >
            {t.label}
          </Link>
        ))}
      </div>

      {tab === "feedback" ? (
        <FeedbackTab includeResolved={params.resolved === "1"} />
      ) : (
        <FoundersTab show={params.show === "bought" || params.show === "unbought" ? params.show : "all"} />
      )}
    </div>
  );
}

async function FeedbackTab({ includeResolved }: { includeResolved: boolean }) {
  const feedback = await listFeedback(includeResolved);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={includeResolved ? "/admin/support" : "/admin/support?resolved=1"}
          className="ml-auto text-[13px] leading-[18px] text-muted-foreground hover:text-foreground underline underline-offset-4"
        >
          {includeResolved ? "Hide resolved" : "Show resolved"}
        </Link>
      </div>
      <FeedbackList rows={feedback} />
    </>
  );
}

/**
 * Founding members and whether each bought Premium. A founder is only shown
 * the founder placement (half off the first year), so "bought" means they took
 * the founder offer.
 */
async function FoundersTab({ show }: { show: Show }) {
  const f = await listFoundingMembers();
  const rows = f.rows.filter((r) => (show === "all" ? true : show === "bought" ? bought(r) : !bought(r)));
  const unbought = f.total - f.bought;

  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <Tile label="Founding members" value={num(f.total)} tone="accent" sub={`${num(f.claimed_in_app)} claimed in app`} />
        <Tile label="Bought Premium" value={num(f.bought)} sub={`${pct(f.bought, f.total)} of founders`} />
        <Tile label="Active now" value={num(f.active)} sub="subscription not expired" />
        <Tile label="Not bought" value={num(unbought)} tone={unbought > 0 ? "warn" : "default"} sub="still on the founder offer" />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {SHOW.map((s) => (
          <Link
            key={s.id}
            href={s.id === "all" ? "/admin/support?tab=founders" : `/admin/support?tab=founders&show=${s.id}`}
            aria-pressed={show === s.id}
            className="chip-filter"
          >
            {s.label}
          </Link>
        ))}
        <div className="ml-auto flex flex-wrap gap-2">
          <Link href="/admin/broadcast?segment=founders_unbought" className="btn btn--glass btn--sm">
            Notify founders who have not bought
          </Link>
          <Link href="/admin/broadcast?segment=founders" className="btn btn--glass btn--sm">
            Notify all founders
          </Link>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="text-[13px] leading-[18px] text-muted-foreground">
          {f.total === 0 ? "No founding members yet." : "Nobody in this view."}
        </p>
      ) : (
        <div className="card p-0 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-[11px] leading-[14px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
                <th className="px-4 py-3">Member</th>
                <th className="px-4 py-3">Claimed</th>
                <th className="px-4 py-3">Founder offer</th>
                <th className="px-4 py-3">Credit packs</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.user_id} className="border-t border-border align-top">
                  <td className="px-4 py-3">
                    <Link
                      href={`/admin/users/${r.user_id}`}
                      className="text-[13px] leading-[18px] font-semibold hover:underline underline-offset-4"
                    >
                      {r.email}
                    </Link>
                    {r.platform && <div className="text-[13px] leading-[18px] text-muted-foreground">{r.platform}</div>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`chip ${r.source === "app" ? "chip--brand" : "chip--neutral"}`}>
                        {r.source === "app" ? "claimed in app" : "Ko-fi donor"}
                      </span>
                      <span className="text-[13px] leading-[18px] text-muted-foreground font-mono">{date(r.claimed_at)}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <OfferCell row={r} />
                  </td>
                  <td className="px-4 py-3 text-[13px] leading-[18px] text-muted-foreground font-mono">
                    {r.packs > 0 ? num(r.packs) : "–"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function OfferCell({ row }: { row: FoundingMemberRow }) {
  const s = row.subscription;
  if (!s) return <span className="chip chip--neutral">not bought</span>;

  const state = s.sandbox
    ? { label: "test purchase", tone: "chip--neutral" }
    : !s.active
      ? { label: "expired", tone: "chip--danger" }
      : s.will_renew
        ? { label: "active", tone: "chip--positive" }
        : { label: "cancelled, still active", tone: "chip--warning" };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className={`chip ${state.tone}`}>{state.label}</span>
        <span className="chip chip--neutral">{s.plan}</span>
      </div>
      <span className="text-[13px] leading-[18px] text-muted-foreground font-mono">
        bought {date(s.started_at)} · {s.active ? "renews/ends" : "ended"} {date(s.expires_at)}
      </span>
    </div>
  );
}
