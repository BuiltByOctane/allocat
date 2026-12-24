"use client";

import { useMemo, useState } from "react";
import { Drawer } from "vaul";
import { useQuery } from "@tanstack/react-query";
import { getDB } from "@/lib/db";
import { Empty, NavBar, Page, PageHead, Section, Segmented } from "@/components/kit";
import { Icon, type SolarIconName } from "@/components/ui/Icon";
import { categoryPaint } from "@/components/budget/CategoryRing";
import { categoryIcon } from "@/lib/icons/categoryIcon";
import { ItemTile } from "@/components/sms/AllocateSheet";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { useAllTransactions } from "@/lib/hooks/useSmsTransactions";
import { fitFontSize } from "@/lib/utils/fitText";
import { groupByLabel } from "@/lib/notify/inboxFormat";
import type { SmsTransactionRow } from "@/lib/db";

// ─── Item/category name lookup (read from IDB) ────────────────────────────────

interface ItemMeta {
  itemName: string;
  categoryName: string;
  /** Item's own emoji - preferred glyph. */
  emoji: string | null;
  /** Category icon - fallback glyph when the item has no emoji. */
  icon: string | null;
  /** Category colour and position in its budget, for the detail sheet's tint. */
  color: string | null;
  categoryIndex: number;
}

const LOOKUP_KEY = ["transactions", "lookup"] as const;

/** Map budget_item_id → { item, category } for resolving txn labels. */
async function loadItemLookup(): Promise<Record<string, ItemMeta>> {
  const db = getDB();
  const [items, categories] = await Promise.all([
    db.budget_items.toArray(),
    db.categories.toArray(),
  ]);
  const catById = new Map(categories.map((c) => [c.id, c]));
  // Position within its own budget, oldest first (same order as Home and Budget).
  const indexById = new Map<string, number>();
  const seen = new Map<string, number>();
  for (const c of [...categories].sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    const n = seen.get(c.budget_id) ?? 0;
    indexById.set(c.id, n);
    seen.set(c.budget_id, n + 1);
  }
  const lookup: Record<string, ItemMeta> = {};
  for (const it of items) {
    const cat = catById.get(it.category_id);
    lookup[it.id] = {
      itemName: it.name,
      categoryName: cat?.name ?? "",
      emoji: it.emoji ?? null,
      icon: cat?.icon ?? null,
      color: cat?.color ?? null,
      categoryIndex: indexById.get(it.category_id) ?? 0,
    };
  }
  return lookup;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
// Grouping stays calendar-based on purpose (not budget cycles).

function whenOf(txn: SmsTransactionRow): string {
  return txn.occurred_at ?? txn.created_at;
}

function timeLabel(iso: string, locale?: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleTimeString(locale, { hour: "numeric", minute: "2-digit" });
}

function fullDateLabel(iso: string, locale?: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" });
}

/** "Today" / "Yesterday" / "12 Jun 2026" for the day-group header. */
function dayHeading(iso: string, locale?: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "Earlier";
  const today = new Date();
  const isSameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (isSameDay(d, today)) return "Today";
  if (isSameDay(d, yesterday)) return "Yesterday";
  return fullDateLabel(iso, locale);
}

function monthKey(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(key: string, locale?: string): string {
  if (!key) return "All months";
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(locale, { month: "long", year: "numeric" });
}

function sourceLabel(t: SmsTransactionRow): string {
  return (t.source ?? "sms") === "manual" ? "Manual" : "SMS";
}

type SourceFilter = "all" | "sms" | "manual";

export default function TransactionsPage() {
  const { data: txns, isLoading } = useAllTransactions();
  const { data: lookup } = useQuery({
    queryKey: LOOKUP_KEY,
    queryFn: loadItemLookup,
  });
  const fmt = useFormatCurrency();
  const { def } = useCurrency();
  const locale = def.locale;
  const money = (n: number) => fmt(n, { maximumFractionDigits: 0 });

  const [month, setMonth] = useState<string>(""); // "" = all
  const [itemFilter, setItemFilter] = useState<string>(""); // "" = all items
  const [source, setSource] = useState<SourceFilter>("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<SmsTransactionRow | null>(null);

  const meta = lookup ?? {};
  const all = useMemo(() => txns ?? [], [txns]);

  // Month options derived from the data, newest first.
  const monthOptions = useMemo(() => {
    const keys = new Set<string>();
    for (const t of all) {
      const k = monthKey(whenOf(t));
      if (k) keys.add(k);
    }
    return Array.from(keys).sort((a, b) => b.localeCompare(a));
  }, [all]);

  // Item options for the item filter.
  const itemOptions = useMemo(() => {
    const ids = new Set<string>();
    for (const t of all) if (t.budget_item_id) ids.add(t.budget_item_id);
    return Array.from(ids)
      .map((id) => ({ id, name: meta[id]?.itemName ?? "Unknown item" }))
      .sort((a, b) => a.name.localeCompare(b.name));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, lookup]);

  const labelOf = (t: SmsTransactionRow) => t.label || t.merchant_raw || "Transaction";

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return all.filter((t) => {
      if (month && monthKey(whenOf(t)) !== month) return false;
      if (itemFilter && t.budget_item_id !== itemFilter) return false;
      if (source !== "all" && (t.source ?? "sms") !== source) return false;
      if (q) {
        const hay = `${t.label ?? ""} ${t.merchant_raw ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [all, month, itemFilter, source, search]);

  // Group filtered rows by day (already newest-first from the hook).
  const groups = useMemo(() => groupByLabel(filtered, (t) => dayHeading(whenOf(t), locale)), [filtered, locale]);

  const isFiltered = !!(month || itemFilter || source !== "all" || search.trim());
  const clearFilters = () => {
    setMonth("");
    setItemFilter("");
    setSource("all");
    setSearch("");
  };

  const selMeta = selected?.budget_item_id ? meta[selected.budget_item_id] : undefined;
  const selPaint = selMeta ? categoryPaint(selMeta.categoryName, selMeta.color, selMeta.categoryIndex) : null;
  const selAmount = selected && typeof selected.amount === "number" ? money(selected.amount) : "-";

  return (
    <Page className="history">
      <NavBar backHref="/profile" />
      <PageHead
        title="History"
        subtitle={isLoading && all.length === 0 ? undefined : `${filtered.length} transaction${filtered.length === 1 ? "" : "s"}`}
      />

      <Section className="history-filters" id="transactions-filters">
        <label className="search-field">
          <Icon name="solar:magnifer-linear" />
          <span className="visually-hidden">Search transactions</span>
          <input
            className="field-input"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or merchant"
            autoComplete="off"
          />
        </label>

        <div className="chip-row history-selects">
          <label className={`chip-filter select-chip${month ? " is-set" : ""}`}>
            <Icon name="solar:calendar-linear" />
            <select value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Month">
              <option value="">All months</option>
              {monthOptions.map((k) => (
                <option key={k} value={k}>
                  {monthLabel(k, locale)}
                </option>
              ))}
            </select>
            <Icon name="solar:alt-arrow-down-linear" className="select-chip-caret" />
          </label>
          <label className={`chip-filter select-chip${itemFilter ? " is-set" : ""}`}>
            <Icon name="solar:tag-linear" />
            <select value={itemFilter} onChange={(e) => setItemFilter(e.target.value)} aria-label="Budget item">
              <option value="">All items</option>
              {itemOptions.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.name}
                </option>
              ))}
            </select>
            <Icon name="solar:alt-arrow-down-linear" className="select-chip-caret" />
          </label>
        </div>

        <div id="transactions-source">
          <Segmented<SourceFilter>
            label="Source"
            value={source}
            onChange={setSource}
            options={[
              { value: "all", label: "All" },
              { value: "sms", label: "SMS" },
              { value: "manual", label: "Manual" },
            ]}
          />
        </div>
      </Section>

      {isLoading && all.length === 0 ? (
        <div className="skel-stack history-list" aria-busy="true" aria-label="Loading">
          <span className="skel" style={{ height: 18, width: 120 }} />
          <span className="skel" style={{ height: 200, borderRadius: 20 }} />
        </div>
      ) : filtered.length === 0 ? (
        <Section className="history-empty">
          {isFiltered ? (
            <Empty
              icon="solar:inbox-linear"
              title="No matching transactions"
              text="Try another search, month or item."
              action={{ label: "Clear filters", onClick: clearFilters }}
            />
          ) : (
            <Empty
              icon="solar:inbox-linear"
              title="No transactions yet"
              text="Your spending shows up here - auto-captured from bank SMS or logged by hand. Set up a budget, then log a spend to get started."
              action={{ label: "Go to Budget", href: "/budget" }}
            />
          )}
        </Section>
      ) : (
        <div className="history-list">
          {groups.map((group) => {
            const total = group.items.reduce((sum, t) => sum + (typeof t.amount === "number" ? t.amount : 0), 0);
            return (
              <Section key={group.label}>
                <div className="section-head section-head--caption">
                  <h2 className="section-caption">{group.label}</h2>
                  <span className="section-meta">{money(total)}</span>
                </div>
                <ul className="list">
                  {group.items.map((txn) => {
                    const m = txn.budget_item_id ? meta[txn.budget_item_id] : undefined;
                    const where = m ? [m.itemName, m.categoryName].filter(Boolean).join(" · ") : "Unallocated";
                    return (
                      <li key={txn.id}>
                        <button
                          type="button"
                          className={`row history-row${m ? "" : " is-unallocated"}`}
                          aria-haspopup="dialog"
                          onClick={() => setSelected(txn)}
                        >
                          {m ? (
                            <ItemTile item={m} />
                          ) : (
                            <span className="row-icon row-icon--tint" aria-hidden>
                              <Icon name="solar:inbox-in-bold" />
                            </span>
                          )}
                          <span className="row-body">
                            <span className="history-row-title">
                              <span className="row-title">{labelOf(txn)}</span>
                              <span className="tag">{sourceLabel(txn)}</span>
                            </span>
                            <span className="row-subtitle">
                              {where} · {timeLabel(whenOf(txn), locale)}
                            </span>
                          </span>
                          {typeof txn.amount === "number" ? (
                            <span className="row-amount">{money(txn.amount)}</span>
                          ) : null}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Section>
            );
          })}
        </div>
      )}

      {/* Detail sheet */}
      <Drawer.Root
        repositionInputs={false}
        open={!!selected}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <Drawer.Portal>
          <Drawer.Overlay className="sheet-backdrop" />
          <Drawer.Content
            aria-describedby={undefined}
            className={selPaint ? `sheet sheet--glow ${selPaint.className}` : "sheet"}
            style={selPaint?.style}
          >
            <div className="sheet-handle" aria-hidden />
            {selected && (
              <>
                <div className="sheet-header">
                  <Drawer.Close className="icon-btn icon-btn--plain" aria-label="Close">
                    <Icon name="solar:close-linear" />
                  </Drawer.Close>
                </div>
                <div className="sheet-hero">
                  <span className={selMeta?.emoji ? "sheet-hero-icon is-emoji" : "sheet-hero-icon"} aria-hidden>
                    {selMeta?.emoji ? (
                      selMeta.emoji
                    ) : (
                      <Icon name={selMeta ? categoryIcon(selMeta.icon, selMeta.categoryName) : "solar:inbox-in-bold"} />
                    )}
                  </span>
                  <strong className="sheet-hero-amount" style={{ fontSize: fitFontSize(selAmount, 46, 24, 9) }}>
                    {selAmount}
                  </strong>
                  <Drawer.Title className="sheet-hero-title">{labelOf(selected)}</Drawer.Title>
                  <p className="sheet-hero-meta">
                    {[selMeta?.categoryName, sourceLabel(selected) === "SMS" ? "From SMS" : "Added by you"]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                </div>
                <ul className="list list--flush detail-list">
                  <DetailRow label="Item" value={selMeta?.itemName ?? "Unallocated"} />
                </ul>
                <ul className="list list--icons detail-list">
                  <DetailRow icon="solar:calendar-linear" label="Date" value={fullDateLabel(whenOf(selected), locale)} />
                  <DetailRow icon="solar:clock-circle-linear" label="Time" value={timeLabel(whenOf(selected), locale)} />
                  {typeof selected.original_amount === "number" && (
                    <DetailRow icon="solar:bill-list-linear" label="Originally" value={money(selected.original_amount)} />
                  )}
                </ul>
              </>
            )}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </Page>
  );
}

function DetailRow({ icon, label, value }: { icon?: SolarIconName; label: string; value: string }) {
  return (
    <li>
      <div className="row">
        {icon ? <Icon name={icon} className="detail-icon" /> : null}
        <span className="row-body">
          <span className="row-title">{label}</span>
        </span>
        <span className="row-value">{value}</span>
      </div>
    </li>
  );
}
