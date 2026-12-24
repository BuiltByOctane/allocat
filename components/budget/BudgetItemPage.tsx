"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Drawer } from "vaul";
import { Empty, Meter, NavBar, Page, Segmented, SheetHead } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { CurrencySymbol } from "@/components/ui/CurrencySymbol";
import EmojiPickerModal from "@/components/ui/EmojiPickerModal";
import { ItemTransactionList } from "@/components/budget/ItemTransactionList";
import { ManualSpendSheet } from "@/components/dashboard/ManualSpendSheet";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { useCategoryData } from "@/lib/hooks/useCategoryData";
import { useDeleteBudgetItem, useUpdateBudgetItem } from "@/lib/hooks/useBudget";
import { getDB } from "@/lib/db";
import { suggestLink } from "@/lib/utils/link-suggest";
import { amountToInput, formatAmountInput, parseAmountInput } from "@/lib/budget/amountInput";
import { categoryIcon } from "@/lib/icons/categoryIcon";
import { categoryPaint } from "@/components/budget/CategoryRing";
import { catVar, type CatKey } from "@/lib/theme/dataViz";
import { fitFontSize } from "@/lib/utils/fitText";
import { useItemHome, useSyncCategoryAllocation } from "@/components/budget/useBudgetEdits";

type LinkType = "asset" | "debt";

interface LinkTarget {
  id: string;
  name: string;
  icon?: string | null;
  isGoal?: boolean;
  achieved?: boolean;
}

interface Item {
  id: string;
  name: string;
  emoji?: string | null;
  planned: number;
  actual: number;
  notes: string | null;
  link_type?: LinkType | null;
  link_id?: string | null;
}

/** Assets (goals included) and debts an item can link to, from IDB. */
function useLinkTargets() {
  const [targets, setTargets] = useState<{ assets: LinkTarget[]; debts: LinkTarget[] }>({ assets: [], debts: [] });
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const db = getDB();
      const [assets, debts] = await Promise.all([db.assets.toArray(), db.debts.toArray()]);
      if (cancelled) return;
      setTargets({
        assets: assets.map((a) => ({
          id: a.id,
          name: a.name,
          icon: a.icon,
          isGoal: !!a.is_goal,
          achieved: !!a.achieved_at,
        })),
        debts: debts.map((d) => ({ id: d.id, name: d.name, icon: d.icon })),
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  return targets;
}

function linkHref(type: LinkType, target: LinkTarget): string {
  if (type === "debt") return `/wealth/debt/${target.id}`;
  return target.isGoal ? `/wealth/goal/${target.id}` : `/wealth/asset/${target.id}`;
}

export default function BudgetItemPage({ itemId }: { itemId: string }) {
  const home = useItemHome(itemId);
  const categoryId = home.data?.categoryId ?? "";
  const category = useCategoryData(categoryId);

  if (home.isLoading || (categoryId && category.isLoading)) {
    return (
      <Page className="budget-item budget-skeleton">
        <NavBar backHref="/budget" />
        <div className="page-head" aria-hidden>
          <span className="skel" style={{ width: 180, height: 34 }} />
        </div>
        <section className="section" aria-busy="true" aria-label="Loading">
          <span className="skel" style={{ height: 170, borderRadius: 24 }} />
        </section>
        <section className="section">
          <span className="skel" style={{ height: 160, borderRadius: 20 }} />
        </section>
      </Page>
    );
  }

  const item = category.data?.items.find((i) => i.id === home.data?.itemId);
  if (!home.data || !category.data || !item) {
    return (
      <Page className="budget-item">
        <NavBar backHref="/budget" />
        <section className="section">
          <Empty
            icon="solar:bill-cross-bold"
            title="Item not found"
            text="It may have been deleted, or it belongs to another account."
            action={{ label: "Back to Budget", href: "/budget" }}
          />
        </section>
      </Page>
    );
  }

  return (
    <ItemContent
      item={item}
      category={{
        id: category.data.id,
        name: category.data.name,
        icon: category.data.icon ?? null,
        color: (category.data.color as CatKey | null) ?? null,
        type: category.data.type ?? null,
        index: home.data.categoryIndex,
      }}
      month={home.data.month}
      year={home.data.year}
    />
  );
}

function ItemContent({
  item,
  category,
  month,
  year,
}: {
  item: Item;
  category: { id: string; name: string; icon: string | null; color: CatKey | null; type: string | null; index: number };
  month: number;
  year: number;
}) {
  const router = useRouter();
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const deleteItem = useDeleteBudgetItem();
  const syncAllocation = useSyncCategoryAllocation();
  const targets = useLinkTargets();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [spendOpen, setSpendOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const budgetHref = `/budget?month=${month}&year=${year}&category=${encodeURIComponent(category.id)}`;

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) {
        setMenuOpen(false);
        setConfirmDelete(false);
      }
    };
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        setConfirmDelete(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const left = item.planned - item.actual;
  const over = left < 0;
  const usedShare = item.planned > 0 ? item.actual / item.planned : item.actual > 0 ? 1 : 0;
  const figure = fmt(Math.abs(left));
  const tint = category.color ? catVar(category.color) : undefined;

  const linkTarget =
    item.link_type && item.link_id
      ? (item.link_type === "asset" ? targets.assets : targets.debts).find((t) => t.id === item.link_id) ?? null
      : null;

  async function handleDelete() {
    if (!confirmDelete) {
      haptic.heavy();
      setConfirmDelete(true);
      return;
    }
    setMenuOpen(false);
    try {
      await deleteItem.mutateAsync({ itemId: item.id, month, year });
      await syncAllocation(category.id, month, year);
      haptic.success();
      router.replace(budgetHref);
    } catch {
      haptic.error();
    }
  }

  return (
    <Page className="budget-item">
      <NavBar
        backHref={budgetHref}
        action={
          <div className="menu-anchor" ref={menuRef}>
            <button
              type="button"
              className="icon-btn"
              aria-label="Item options"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => {
                haptic.light();
                setMenuOpen((open) => !open);
                setConfirmDelete(false);
              }}
            >
              <Icon name="solar:menu-dots-circle-linear" />
            </button>
            <div className="menu" role="menu" hidden={!menuOpen}>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  setEditOpen(true);
                }}
              >
                <span>Edit</span>
                <Icon name="solar:pen-linear" />
              </button>
              <button
                type="button"
                role="menuitem"
                className={`menu-item menu-item--danger${confirmDelete ? " is-confirming" : ""}`}
                onClick={() => void handleDelete()}
              >
                <span>{confirmDelete ? "Confirm delete" : "Delete"}</span>
                <Icon name="solar:trash-bin-trash-linear" />
              </button>
            </div>
          </div>
        }
      />

      <div className="page-head">
        <div className="page-head-text">
          <h1 className="page-title budget-item-title">
            {item.emoji ? `${item.emoji} ` : ""}
            {item.name}
          </h1>
        </div>
      </div>

      <section className="section">
        <div className={`card card--hero${over ? " is-over" : ""}`} role="group" aria-label="Budget for this item">
          <div className="card-head">
            <span className="card-label">{over ? "Over budget" : "Left"}</span>
            <span className="chip chip--neutral">{category.name}</span>
          </div>
          <p className="figure" style={{ fontSize: fitFontSize(figure, 44, 22, 9) }}>
            {figure}
          </p>
          <Meter value={usedShare} large label="Budget used" />
          <p className="card-foot">
            {fmt(item.actual)} spent of {fmt(item.planned)}
          </p>
          {linkTarget && item.link_type && (
            <Link className="item-link-chip" href={linkHref(item.link_type, linkTarget)}>
              <Icon name="solar:link-round-bold" />
              <span>
                Linked to <span className="item-link-name">{linkTarget.name}</span>
              </span>
              <Icon name="solar:alt-arrow-right-linear" className="item-link-chevron" />
            </Link>
          )}
          {item.notes ? <p className="card-text">{item.notes}</p> : null}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Transactions</h2>
        </div>
        <ItemTransactionList itemId={item.id} itemEmoji={item.emoji ?? null} showHeading={false} tint={tint} />
      </section>

      <footer className="action-bar">
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => {
            haptic.light();
            setSpendOpen(true);
          }}
        >
          <Icon name="solar:add-circle-linear" />
          Log a spend
        </button>
      </footer>

      <ItemEditSheet
        open={editOpen}
        onClose={() => setEditOpen(false)}
        item={item}
        categoryId={category.id}
        categoryType={category.type}
        categoryGlyph={categoryIcon(category.icon, category.name)}
        paint={categoryPaint(category.name, category.color, category.index)}
        targets={targets}
        month={month}
        year={year}
      />

      <ManualSpendSheet open={spendOpen} onOpenChange={setSpendOpen} initialCategoryId={category.id} />
    </Page>
  );
}

// ─── Edit sheet ──────────────────────────────────────────────────────────────

function ItemEditSheet({
  open,
  onClose,
  item,
  categoryId,
  categoryType,
  categoryGlyph,
  paint,
  targets,
  month,
  year,
}: {
  open: boolean;
  onClose: () => void;
  item: Item;
  categoryId: string;
  categoryType: string | null;
  categoryGlyph: ReturnType<typeof categoryIcon>;
  paint: ReturnType<typeof categoryPaint>;
  targets: { assets: LinkTarget[]; debts: LinkTarget[] };
  month: number;
  year: number;
}) {
  const haptic = useHaptic();
  const { def } = useCurrency();
  const locale = def.locale;
  const updateItem = useUpdateBudgetItem();
  const syncAllocation = useSyncCategoryAllocation();
  const [contentNode, setContentNode] = useState<HTMLDivElement | null>(null);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState<string | null>(null);
  const [planned, setPlanned] = useState("");
  const [actual, setActual] = useState("");
  const [notes, setNotes] = useState("");
  const [linkType, setLinkType] = useState<LinkType | null>(null);
  const [linkId, setLinkId] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
     
    setName(item.name);
    setEmoji(item.emoji ?? null);
    setPlanned(amountToInput(item.planned, locale));
    setActual(amountToInput(item.actual, locale));
    setNotes(item.notes ?? "");
    setLinkType(item.link_type ?? null);
    setLinkId(item.link_id ?? null);
    setError("");
    setSaving(false);
     
  }, [open, item, locale]);

  // Achieved goals aren't valid targets, unless this item already points at one.
  const assetOptions = useMemo(
    () => targets.assets.filter((a) => !a.achieved || (linkType === "asset" && a.id === linkId)),
    [targets.assets, linkType, linkId],
  );
  const currentTarget =
    linkType && linkId ? (linkType === "asset" ? targets.assets : targets.debts).find((t) => t.id === linkId) ?? null : null;
  const suggestion = linkType ? null : suggestLink(categoryType, name).link_type;

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Item name is required.");
      haptic.error();
      return;
    }
    const plannedVal = parseAmountInput(planned, locale);
    const actualVal = parseAmountInput(actual, locale);
    const notesVal = notes.trim() || null;
    const updates: Parameters<typeof updateItem.mutateAsync>[0]["updates"] = {};
    if (trimmed !== item.name) updates.name = trimmed;
    if (emoji !== (item.emoji ?? null)) updates.emoji = emoji;
    if (plannedVal !== item.planned) updates.planned_amount = plannedVal;
    if (actualVal !== item.actual) updates.actual_amount = actualVal;
    if (notesVal !== item.notes) updates.notes = notesVal;
    const nextLinkId = linkType ? linkId : null;
    if (linkType !== (item.link_type ?? null)) updates.link_type = linkType;
    if (nextLinkId !== (item.link_id ?? null)) updates.link_id = nextLinkId;
    if (Object.keys(updates).length === 0) {
      onClose();
      return;
    }
    setSaving(true);
    setError("");
    try {
      await updateItem.mutateAsync({ itemId: item.id, updates, month, year });
      if (updates.planned_amount !== undefined) await syncAllocation(categoryId, month, year);
      haptic.success();
      onClose();
    } catch (err) {
      haptic.error();
      setError(err instanceof Error ? err.message : "Couldn't save changes.");
    } finally {
      setSaving(false);
    }
  }

  const amountRow = (label: string, value: string, set: (v: string) => void) => (
    <li>
      <label className="row ios-edit-row">
        <span className="row-body">
          <span className="row-title">{label}</span>
        </span>
        <span className="sheet-amount">
          <CurrencySymbol />
          <input
            className="ios-amount"
            inputMode="decimal"
            size={Math.max(1, value.length)}
            placeholder="0"
            autoComplete="off"
            value={value}
            onChange={(e) => set(formatAmountInput(e.target.value, locale))}
          />
        </span>
        <Icon name="solar:pen-2-linear" className="ios-amount-edit" />
      </label>
    </li>
  );

  return (
    <Drawer.Root open={open} onOpenChange={(next) => !next && onClose()} repositionInputs={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-backdrop" />
        <Drawer.Content
          ref={setContentNode}
          className={`sheet sheet--glow ${paint.className}`}
          style={paint.style}
          aria-describedby={undefined}
        >
          <div className="sheet-handle" aria-hidden />
          <SheetHead title="Edit item" save={{ form: "edit-item-form", label: "Save item", busy: saving }} />
          <form
            id="edit-item-form"
            className="sheet-fill"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <div className="sheet-hero sheet-hero--edit">
              <button
                type="button"
                className="sheet-hero-icon is-emoji pressable"
                aria-label="Choose emoji"
                onClick={() => {
                  haptic.light();
                  setEmojiOpen(true);
                }}
              >
                {emoji ? <span>{emoji}</span> : <Icon name={categoryGlyph} />}
              </button>
              <label className="sheet-hero-name">
                <span className="visually-hidden">Item name</span>
                <input
                  maxLength={40}
                  size={Math.max(8, name.length)}
                  placeholder="Item name"
                  autoComplete="off"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setError("");
                  }}
                />
                <Icon name="solar:pen-2-linear" className="ios-amount-edit" />
              </label>
              {emoji && (
                <button type="button" className="btn btn--plain btn--sm" onClick={() => setEmoji(null)}>
                  Remove emoji
                </button>
              )}
            </div>
            <ul className="list list--flush">
              {amountRow("Planned", planned, setPlanned)}
              {amountRow("Spent", actual, setActual)}
            </ul>

            <ul className="list item-link-list">
              <li>
                <button
                  type="button"
                  className="row"
                  onClick={() => {
                    haptic.light();
                    setLinkOpen(true);
                  }}
                >
                  <span className="row-icon tone-indigo">
                    <Icon name="solar:link-round-bold" />
                  </span>
                  <span className="row-body">
                    <span className="row-title">Link to</span>
                  </span>
                  <span className="row-value">{currentTarget ? currentTarget.name : "None"}</span>
                  <Icon name="solar:alt-arrow-right-linear" className="row-chevron" />
                </button>
              </li>
            </ul>
            {suggestion && (
              <button type="button" className="item-link-suggest" onClick={() => setLinkOpen(true)}>
                {suggestion === "debt"
                  ? "Looks like a loan payment. Link it to a debt?"
                  : "Looks like an investment. Link it to an asset or goal?"}
              </button>
            )}
            {currentTarget && (
              <p className="field-hint item-link-note">
                Spends on this item also flow to {currentTarget.name}.
              </p>
            )}

            <label className="field">
              <span className="field-label">
                Notes <span>Optional</span>
              </span>
              <textarea
                className="field-input"
                rows={2}
                placeholder="Optional note"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </label>

            <p className="sheet-error" role="alert">
              {error}
            </p>
          </form>

          <LinkSheet
            open={linkOpen}
            onClose={() => setLinkOpen(false)}
            assets={assetOptions}
            debts={targets.debts}
            linkType={linkType}
            linkId={linkId}
            initialTab={linkType ?? suggestion ?? "asset"}
            onPick={(type, id) => {
              setLinkType(type);
              setLinkId(id);
              setLinkOpen(false);
            }}
          />

          <EmojiPickerModal
            isOpen={emojiOpen}
            onClose={() => setEmojiOpen(false)}
            onSelect={(e) => setEmoji(e)}
            container={contentNode}
          />
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

function LinkSheet({
  open,
  onClose,
  assets,
  debts,
  linkType,
  linkId,
  initialTab,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  assets: LinkTarget[];
  debts: LinkTarget[];
  linkType: LinkType | null;
  linkId: string | null;
  initialTab: LinkType;
  onPick: (type: LinkType | null, id: string | null) => void;
}) {
  const [tab, setTab] = useState<LinkType>(initialTab);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- open on the current link's tab
    if (open) setTab(initialTab);
  }, [open, initialTab]);
  const options = tab === "asset" ? assets : debts;

  return (
    <Drawer.NestedRoot open={open} onOpenChange={(next) => !next && onClose()} repositionInputs={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-backdrop" />
        <Drawer.Content className="sheet" aria-describedby={undefined}>
          <div className="sheet-handle" aria-hidden />
          <div className="sheet-header">
            <Drawer.Title className="sheet-title">Link this item to</Drawer.Title>
            <Drawer.Close className="icon-btn icon-btn--sm icon-btn--plain" aria-label="Close">
              <Icon name="solar:close-linear" />
            </Drawer.Close>
          </div>
          <p className="sheet-text">
            Spends on a linked item also flow there: added to an asset, saved toward a goal, or paid toward a debt.
          </p>
          <ul className="list">
            <li>
              <button type="button" className="row" role="menuitemradio" aria-checked={!linkType} onClick={() => onPick(null, null)}>
                <span className="row-icon tone-gray">
                  <Icon name="solar:link-broken-bold" />
                </span>
                <span className="row-body">
                  <span className="row-title">Don&apos;t link</span>
                </span>
                {!linkType && <Icon name="solar:check-linear" className="link-check" />}
              </button>
            </li>
          </ul>
          <Segmented
            className="link-tabs"
            label="Link to"
            value={tab}
            onChange={setTab}
            options={[
              { value: "asset", label: "Assets & goals" },
              { value: "debt", label: "Debts" },
            ]}
          />
          <ul className="list link-group">
            {options.length === 0 ? (
              <li className="link-empty">{tab === "debt" ? "No open debts." : "No assets or goals yet."}</li>
            ) : (
              options.map((option) => {
                const checked = linkType === tab && linkId === option.id;
                return (
                  <li key={option.id}>
                    <button
                      type="button"
                      className="row"
                      role="menuitemradio"
                      aria-checked={checked}
                      onClick={() => onPick(tab, option.id)}
                    >
                      <span className={`row-icon ${tab === "debt" ? "tone-red" : option.isGoal ? "tone-green" : "tone-blue"}`}>
                        {tab === "debt" ? (
                          <Icon name="solar:card-bold" />
                        ) : option.isGoal ? (
                          <Icon name="solar:target-bold" />
                        ) : (
                          <Icon name="solar:chart-2-bold" />
                        )}
                      </span>
                      <span className="row-body">
                        <span className="row-title">{option.name}</span>
                        {option.isGoal && <span className="row-subtitle">Goal</span>}
                      </span>
                      {checked && <Icon name="solar:check-linear" className="link-check" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.NestedRoot>
  );
}
