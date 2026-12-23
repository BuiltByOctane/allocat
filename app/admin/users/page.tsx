import Link from "next/link";
import { requireAdmin } from "@/lib/admin/guard";
import { searchUsers, ADMIN_USER_SORTS, type AdminUserSort, type SortDir } from "@/lib/admin/queries";
import { ago, date, num } from "@/lib/admin/format";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon, type SolarIconName } from "@/components/ui/Icon";

const PAGE_SIZE = 25;

/** Columns that read better newest/most-true first on their first click. */
const DESC_FIRST: AdminUserSort[] = ["created_at", "last_seen_at", "is_supporter", "is_onboarded"];

function parseSort(raw: string | undefined): AdminUserSort {
  return (ADMIN_USER_SORTS as readonly string[]).includes(raw ?? "")
    ? (raw as AdminUserSort)
    : "created_at";
}

interface TableState {
  q: string;
  sort: AdminUserSort;
  dir: SortDir;
  page: number;
}

/** Every link keeps the whole state - search stays bookmarkable and back works. */
function buildHref(state: TableState, next: Partial<TableState>): string {
  const { q, sort, dir, page } = { ...state, ...next };
  const sp = new URLSearchParams();
  if (q) sp.set("q", q);
  if (sort !== "created_at") sp.set("sort", sort);
  if (dir !== "desc") sp.set("dir", dir);
  if (page > 1) sp.set("page", String(page));
  const qs = sp.toString();
  return qs ? `/admin/users?${qs}` : "/admin/users";
}

function SortTh({ label, col, state }: { label: string; col: AdminUserSort; state: TableState }) {
  const active = state.sort === col;
  // Clicking the active column flips it; a fresh column starts in its natural direction.
  const nextDir: SortDir = active
    ? state.dir === "asc"
      ? "desc"
      : "asc"
    : DESC_FIRST.includes(col)
      ? "desc"
      : "asc";
  return (
    <th className="px-4 py-3 font-bold">
      <Link
        href={buildHref(state, { sort: col, dir: nextDir, page: 1 })}
        className={`inline-flex items-center gap-0.5 hover:text-foreground ${active ? "text-foreground" : ""}`}
      >
        {label}
        {active ? (
          state.dir === "asc" ? (
            <Icon name="solar:alt-arrow-up-linear" className="text-[14px]" />
          ) : (
            <Icon name="solar:alt-arrow-down-linear" className="text-[14px]" />
          )
        ) : (
          <Icon name="solar:sort-vertical-linear" className="text-[14px] opacity-35" />
        )}
      </Link>
    </th>
  );
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; sort?: string; dir?: string }>;
}) {
  await requireAdmin();
  const params = await searchParams;
  const q = params.q ?? "";
  const sort = parseSort(params.sort);
  const dir: SortDir = params.dir === "asc" ? "asc" : "desc";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);

  const { rows, total } = await searchUsers(q, {
    limit: PAGE_SIZE,
    offset: (page - 1) * PAGE_SIZE,
    sort,
    dir,
  });

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const first = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const last = (page - 1) * PAGE_SIZE + rows.length;

  const state: TableState = { q, sort, dir, page };
  const href = (next: Partial<TableState>) => buildHref(state, next);

  return (
    <div className="flex flex-col gap-4">
      {/* Plain GET form - search needs no client JS and stays linkable/bookmarkable. */}
      <form className="flex gap-2">
        <input
          name="q"
          defaultValue={q}
          placeholder="Email, name or user id"
          className="field-input flex-1 min-w-0"
        />
        {/* A new search resets to page 1; sort is worth carrying over. */}
        {sort !== "created_at" && <input type="hidden" name="sort" value={sort} />}
        {dir !== "desc" && <input type="hidden" name="dir" value={dir} />}
        <button
          type="submit"
          className="btn btn--primary"
          // .btn is full width by default; here it sits beside the input.
          style={{ width: "auto", flex: "none" }}
        >
          Search
        </button>
      </form>

      {rows.length === 0 ? (
        <EmptyState
          icon="solar:user-cross-rounded-bold"
          title={total > 0 ? "Page is empty" : "No users match"}
          description={
            total > 0 ? "That page is past the end of the results." : q ? `Nothing for “${q}”.` : undefined
          }
          action={total > 0 ? { label: "Back to page 1", href: href({ page: 1 }) } : undefined}
        />
      ) : (
        <div className="card p-0 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-[11px] leading-[14px] font-semibold uppercase tracking-[0.04em] text-muted-foreground">
                <SortTh label="User" col="email" state={state} />
                <SortTh label="Joined" col="created_at" state={state} />
                <SortTh label="Last seen" col="last_seen_at" state={state} />
                <SortTh label="Platform" col="last_app_mode" state={state} />
                <SortTh label="Flags" col="is_supporter" state={state} />
              </tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <tr key={u.id} className="border-t border-border">
                  <td className="px-4 py-3">
                    <Link href={`/admin/users/${u.id}`} className="text-[13px] leading-[18px] font-semibold hover:underline underline-offset-4">
                      {u.email}
                    </Link>
                    <div className="text-[13px] leading-[18px] text-muted-foreground">{u.full_name}</div>
                  </td>
                  <td className="px-4 py-3 text-[13px] leading-[18px] text-muted-foreground font-mono">{date(u.created_at)}</td>
                  <td className="px-4 py-3 text-[13px] leading-[18px] text-muted-foreground">{ago(u.last_seen_at)}</td>
                  <td className="px-4 py-3 text-[13px] leading-[18px] text-muted-foreground">{u.last_app_mode ?? "web"}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1.5 flex-wrap">
                      {!u.is_onboarded && (
                        <span className="chip chip--warning">
                          not onboarded
                        </span>
                      )}
                      {u.is_supporter && (
                        <span className="chip chip--brand">
                          supporter
                        </span>
                      )}
                      <span className="chip chip--neutral">
                        {u.currency}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] leading-[18px] text-muted-foreground">
          {total === 0 ? "No users" : `${num(first)}–${num(last)} of ${num(total)}`}
          {q ? "" : " · newest accounts first by default"}
        </p>

        {pageCount > 1 && (
          <nav className="flex items-center gap-2" aria-label="Pagination">
            <PageLink href={href({ page: page - 1 })} disabled={page <= 1} icon="solar:alt-arrow-left-linear" label="Previous" />
            <span className="text-[13px] leading-[18px] text-muted-foreground">
              Page {num(page)} / {num(pageCount)}
            </span>
            <PageLink
              href={href({ page: page + 1 })}
              disabled={page >= pageCount}
              icon="solar:alt-arrow-right-linear"
              label="Next"
            />
          </nav>
        )}
      </div>
    </div>
  );
}

function PageLink({
  href,
  disabled,
  icon,
  label,
}: {
  href: string;
  disabled: boolean;
  icon: SolarIconName;
  label: string;
}) {
  const base = "icon-btn";
  if (disabled) {
    return (
      <span className={`${base} opacity-40`} aria-disabled="true" aria-label={label}>
        <Icon name={icon} />
      </span>
    );
  }
  return (
    <Link href={href} className={base} aria-label={label}>
      <Icon name={icon} />
    </Link>
  );
}
