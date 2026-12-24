import Link from "next/link";
import { requireAdmin } from "@/lib/admin/guard";
import { listSubscriptions, type SubscriptionRow } from "@/lib/admin/queries";
import { Tile } from "@/components/admin/Tile";
import { SubscriptionStatusChip } from "@/components/admin/SubscriptionStatusChip";
import { SyncSubscriptionButton } from "@/components/admin/SubscriptionControls";
import { num, date, ago } from "@/lib/admin/format";

const FILTERS = [
  { key: "on", label: "On now" },
  { key: "ended", label: "Ended" },
  { key: "test", label: "Test" },
  { key: "all", label: "All" },
] as const;
type Filter = (typeof FILTERS)[number]["key"];

function matches(r: SubscriptionRow, f: Filter): boolean {
  if (f === "all") return true;
  if (f === "test") return r.sandbox;
  if (r.sandbox) return false;
  return f === "on" ? r.status !== "ended" : r.status === "ended";
}

const H = "text-[12px] leading-[16px] font-semibold uppercase tracking-[0.04em] text-muted-foreground mb-2.5";
const TH = "px-4 py-3 font-bold";
const TD = "px-4 py-3 text-[13px] leading-[18px] text-muted-foreground";

/**
 * Paid subscriptions (Google Play, through Adapty) and admin grants.
 *
 * Google owns the money: a subscription is cancelled or refunded in Play
 * Console, and the webhook brings the change here. "Sync" re-reads one account
 * from Adapty when that has not arrived. Grants and credits are managed on the
 * account's own page.
 */
export default async function AdminSubscriptionsPage({
  searchParams,
}: {
  searchParams: Promise<{ show?: string }>;
}) {
  await requireAdmin();
  const { show } = await searchParams;
  const filter: Filter = FILTERS.some((f) => f.key === show) ? (show as Filter) : "on";

  const s = await listSubscriptions();
  const rows = s.rows.filter((r) => matches(r, filter));

  return (
    <div className="flex flex-col gap-5">
      <section>
        <h2 className={H}>Paid subscriptions</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <Tile
            label="Paid · on now"
            value={num(s.paid)}
            tone="accent"
            sub={`${num(s.monthly)} monthly · ${num(s.yearly)} yearly`}
          />
          <Tile
            label="Cancelling"
            value={num(s.cancelling)}
            tone={s.cancelling > 0 ? "warn" : "default"}
            sub="on now, will not renew"
          />
          <Tile label="Ended" value={num(s.ended)} sub={`${num(s.test)} test purchases not counted`} />
          <Tile label="Credit packs sold" value={num(s.packsSold)} sub={`${num(s.granted)} accounts granted by admin`} />
        </div>
      </section>

      <section>
        <div className="flex flex-wrap items-center gap-2 mb-2.5">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={f.key === "on" ? "/admin/subscriptions" : `/admin/subscriptions?show=${f.key}`}
              className="chip-filter"
              aria-current={filter === f.key ? "page" : undefined}
            >
              {f.label}
            </Link>
          ))}
        </div>

        {rows.length === 0 ? (
          <p className="text-[13px] leading-[18px] text-muted-foreground">No subscriptions here.</p>
        ) : (
          <div className="card p-0 overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[11px] leading-[14px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
                  <th className={TH}>Account</th>
                  <th className={TH}>Plan</th>
                  <th className={TH}>Status</th>
                  <th className={TH}>Started</th>
                  <th className={TH}>Renews / ends</th>
                  <th className={TH}>Packs</th>
                  <th className={TH}>Pack credits</th>
                  <th className={TH}>Synced</th>
                  <th className={TH} />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.user_id} className="border-t border-border">
                    <td className="px-4 py-3">
                      <Link
                        href={`/admin/users/${r.user_id}`}
                        className="text-[13px] leading-[18px] font-semibold text-[var(--link)]"
                      >
                        {r.email ?? r.user_id}
                      </Link>
                    </td>
                    <td className={TD}>
                      {r.plan} · {r.store}
                    </td>
                    <td className="px-4 py-3">
                      <SubscriptionStatusChip status={r.status} sandbox={r.sandbox} />
                    </td>
                    <td className={`${TD} font-mono`}>{date(r.started_at)}</td>
                    <td className={`${TD} font-mono`}>{date(r.expires_at)}</td>
                    <td className={`${TD} font-mono`}>{num(r.packs)}</td>
                    <td className={`${TD} font-mono`}>{num(r.pack_balance)}</td>
                    <td className={TD}>{ago(r.updated_at)}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <SyncSubscriptionButton userId={r.user_id} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className={H}>Premium granted by admin</h2>
        {s.grants.length === 0 ? (
          <p className="text-[13px] leading-[18px] text-muted-foreground">No account has a grant.</p>
        ) : (
          <div className="card p-0 divide-y divide-border">
            {s.grants.map((g) => (
              <div key={g.user_id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <Link
                    href={`/admin/users/${g.user_id}`}
                    className="text-[13px] leading-[18px] font-semibold text-[var(--link)]"
                  >
                    {g.email ?? g.user_id}
                  </Link>
                  {g.note ? <div className="text-[13px] leading-[18px] text-muted-foreground">{g.note}</div> : null}
                </div>
                <div className="text-[13px] leading-[18px] text-muted-foreground">
                  {date(g.granted_at)}
                  {g.granted_by ? ` by ${g.granted_by}` : ""}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <p className="text-[13px] leading-[18px] text-muted-foreground">
        To cancel or refund a subscription, use Play Console (Order management), then press Sync on the account. To
        grant or remove Premium, or add credits, open the account.
      </p>
    </div>
  );
}
