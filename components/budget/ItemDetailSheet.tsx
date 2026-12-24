"use client";

import { Drawer } from "vaul";
import { useEffect, useMemo, useRef, useState } from "react";
import { computeAutoCompletion } from "@/lib/utils/budget-completion";
import { CurrencyText } from "@/components/ui/CurrencyText";
import { CurrencySymbol } from "@/components/ui/CurrencySymbol";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { BottomSheetSelect } from "@/components/ui/BottomSheetSelect";
import EmojiPickerModal from "@/components/ui/EmojiPickerModal";
import { ItemTransactionList } from "@/components/budget/ItemTransactionList";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { suggestLink } from "@/lib/utils/link-suggest";
import { Icon } from "@/components/ui/Icon";

export const NEW_ITEM_ID = "__new__";

export type LinkType = "asset" | "debt";

export interface LinkTarget {
  id: string;
  name: string;
  icon?: string | null;
}

interface ItemData {
  id: string;
  name: string;
  emoji?: string | null;
  planned: number;
  actual: number;
  is_completed: boolean;
  notes: string | null;
  link_type?: LinkType | null;
  link_id?: string | null;
}

interface ItemDetailSheetProps {
  item: ItemData | null;
  category: {
    name: string;
    icon: string | null;
    type?: "needs" | "wants" | "investments" | "misc" | null;
    allocation: number;
    otherItemsPlanned: number;
  };
  linkTargets?: {
    assets: LinkTarget[];
    debts: LinkTarget[];
  };
  /** Quick-add name suggestions for this category (new items only) - tap to
   *  fill the name field instead of typing. */
  suggestions?: string[];
  /** Hide the "Spent" field and force actual_amount to 0 on create.
   *  Used by the SMS allocate flow, where the spend is applied separately
   *  via categorize (which also cascades to a linked asset/debt). */
  hideActual?: boolean;
  onClose: () => void;
  onSave: (
    itemId: string,
    updates: {
      name?: string;
      emoji?: string | null;
      planned_amount?: number;
      actual_amount?: number;
      is_completed?: boolean;
      notes?: string | null;
      link_type?: LinkType | null;
      link_id?: string | null;
    }
  ) => Promise<void>;
  onCreate: (data: {
    name: string;
    emoji?: string | null;
    planned_amount: number;
    actual_amount: number;
    is_completed: boolean;
    notes: string | null;
    link_type?: LinkType | null;
    link_id?: string | null;
  }) => Promise<void>;
  onDelete: (itemId: string) => void;
}

export function ItemDetailSheet({
  item,
  category,
  linkTargets,
  suggestions = [],
  hideActual = false,
  onClose,
  onSave,
  onCreate,
  onDelete,
}: ItemDetailSheetProps) {
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const nameRef = useRef<HTMLInputElement>(null);
  const isNew = item?.id === NEW_ITEM_ID;

  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState<string | null>(null);
  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [contentNode, setContentNode] = useState<HTMLDivElement | null>(null);
  const [planned, setPlanned] = useState("");
  const [actual, setActual] = useState("");
  const [notes, setNotes] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [linkType, setLinkType] = useState<LinkType | "none">("none");
  const [linkId, setLinkId] = useState<string>("");
  const [userTouchedLink, setUserTouchedLink] = useState(false);
  const [showMore, setShowMore] = useState(false);

  // Planning and tracking are different modes: creation is plan-only (name +
  // amount). Spent is only ever edited on an existing item.
  const hideSpentField = isNew || hideActual;

  useEffect(() => {
    if (item) {
      setName(item.name ?? "");
      setEmoji(isNew ? null : (item.emoji ?? null));
      setEmojiPickerOpen(false);
      setPlanned(item.planned > 0 ? String(item.planned) : "");
      setActual(item.actual > 0 ? String(item.actual) : "");
      setNotes(isNew ? "" : (item.notes ?? ""));
      setLinkType(isNew ? "none" : ((item.link_type as LinkType) ?? "none"));
      setLinkId(isNew ? "" : (item.link_id ?? ""));
      setUserTouchedLink(false);
      setShowMore(!isNew && (!!item.notes || !!item.link_type));
      setError("");
      setConfirmDelete(false);
      setIsSaving(false);

      const timer = setTimeout(() => nameRef.current?.focus(), 80);
      return () => clearTimeout(timer);
    }
  }, [item?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Smart-suggest link type when creating a new item - only after the user
  // opens "More options" (it's collapsed by default, so a silent link would
  // otherwise get set with no visible target and no way to notice it), and
  // only until the user explicitly touches the picker.
  const suggestion = useMemo(
    () => suggestLink(category.type ?? null, name),
    [category.type, name]
  );
  useEffect(() => {
    if (!isNew || userTouchedLink || !showMore) return;
    if (suggestion.link_type && linkType === "none") {
      setLinkType(suggestion.link_type);
    }
  }, [suggestion.link_type, isNew, userTouchedLink, linkType, showMore]);

  const targetOptions = useMemo(() => {
    if (linkType === "asset") return linkTargets?.assets ?? [];
    if (linkType === "debt") return linkTargets?.debts ?? [];
    return [];
  }, [linkType, linkTargets]);

  // Clear stale linkId when type changes
  useEffect(() => {
    if (linkType === "none") {
      setLinkId("");
      return;
    }
    if (linkId && !targetOptions.some((t) => t.id === linkId)) {
      setLinkId("");
    }
  }, [linkType, targetOptions, linkId]);

  const plannedNum = parseFloat(planned) || 0;
  const hasCategoryBudget = category.allocation > 0;
  const available = hasCategoryBudget
    ? category.allocation - category.otherItemsPlanned
    : null;
  const remaining = available !== null ? available - plannedNum : null;
  const isOverAllocation = remaining !== null && remaining < 0;

  async function handleSave() {
    if (!item) return;
    if (!name.trim()) {
      setError("Item name is required.");
      haptic.error();
      return;
    }
    if (isOverAllocation) {
      setError(
        `Exceeds available ${fmt(available!)} by ${fmt(Math.abs(remaining!))}.`
      );
      haptic.error();
      return;
    }

    if (linkType !== "none" && !linkId) {
      setError("Pick a target for the link, or set Link to None.");
      haptic.error();
      return;
    }

    setIsSaving(true);
    setError("");

    try {
      const plannedVal = parseFloat(planned) || 0;
      const actualVal = parseFloat(actual) || 0;
      const notesVal = notes.trim() || null;
      const finalLinkType: LinkType | null = linkType === "none" ? null : linkType;
      const finalLinkId: string | null = finalLinkType ? linkId : null;

      if (isNew) {
        // Spent isn't collected at creation - planning and tracking are
        // separate modes; actual spend is logged later via transactions/SMS.
        const createdActual = 0;
        await onCreate({
          name: name.trim(),
          emoji,
          planned_amount: plannedVal,
          actual_amount: createdActual,
          // Done is derived from spend, not a manual toggle.
          is_completed: computeAutoCompletion(plannedVal, createdActual),
          notes: notesVal,
          link_type: finalLinkType,
          link_id: finalLinkId,
        });
      } else {
        const updates: Parameters<typeof onSave>[1] = {};
        if (name.trim() !== item.name) updates.name = name.trim();
        if (emoji !== (item.emoji ?? null)) updates.emoji = emoji;
        if (plannedVal !== item.planned) updates.planned_amount = plannedVal;
        if (actualVal !== item.actual) updates.actual_amount = actualVal;
        // is_completed is no longer sent explicitly - the update path derives it
        // from actual_amount vs planned.
        if (notesVal !== item.notes) updates.notes = notesVal;
        const prevLinkType = (item.link_type as LinkType | null) ?? null;
        const prevLinkId = item.link_id ?? null;
        if (finalLinkType !== prevLinkType) updates.link_type = finalLinkType;
        if (finalLinkId !== prevLinkId) updates.link_id = finalLinkId;
        await onSave(item.id, updates);
      }

      haptic.success();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save changes.");
      haptic.error();
    } finally {
      setIsSaving(false);
    }
  }

  function handleDelete() {
    if (!item || isNew) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      haptic.heavy();
      return;
    }
    onDelete(item.id);
    onClose();
  }

  return (
    <>
    <Drawer.Root repositionInputs={false}
      open={!!item}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-backdrop" />
        <Drawer.Content
          ref={setContentNode}
          aria-describedby="item-sheet-description"
          className="sheet item-sheet"
        >
          <div className="sheet-handle" aria-hidden />

          <div className="item-sheet-body">
            <div className="sheet-header">
              <Drawer.Title className="sheet-title item-sheet-title">
                {category.icon ? <span aria-hidden>{category.icon} </span> : null}
                {isNew ? `New item · ${category.name}` : category.name}
              </Drawer.Title>
              <Drawer.Close className="icon-btn icon-btn--sm icon-btn--plain" aria-label="Close">
                <Icon name="solar:close-linear" />
              </Drawer.Close>
            </div>

            {/* Category budget context - one line, not a ledger */}
            {hasCategoryBudget ? (
              <p className={`sheet-text ${isOverAllocation ? "text-danger" : ""}`}>
                {isOverAllocation ? (
                  <>
                    −<CurrencyText value={Math.abs(remaining!)} /> over the <strong>{category.name}</strong> budget
                  </>
                ) : (
                  <>
                    <CurrencyText value={remaining!} /> available in <strong>{category.name}</strong>
                  </>
                )}
              </p>
            ) : (
              <p className="callout callout--warning item-sheet-callout" role="status">
                <Icon name="solar:danger-triangle-bold" />
                <span>
                  <strong>No category budget set.</strong> Set the &ldquo;Budget&rdquo; for{" "}
                  <strong>{category.name}</strong> first. Item amounts can only be allocated once a
                  category budget exists.
                </span>
              </p>
            )}

            <p id="item-sheet-description" className="visually-hidden">
              {isNew ? "Add a new budget item" : "Edit budget item details"}
            </p>

            {/* Name */}
            <div className="budget-cat-sheet-name">
              <button
                type="button"
                onClick={() => {
                  haptic.light();
                  setEmojiPickerOpen(true);
                }}
                className="budget-cat-icon-btn pressable"
                title="Choose emoji"
                aria-label="Choose emoji"
              >
                {emoji || <Icon name="solar:emoji-funny-circle-linear" className="item-sheet-emoji-empty" />}
              </button>
              <label className="field">
                <span className="field-label">Item name</span>
                <input
                  ref={nameRef}
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSave();
                  }}
                  className="field-input"
                  placeholder="e.g. Electricity bill"
                />
              </label>
            </div>
            {emoji ? (
              <button
                type="button"
                onClick={() => {
                  haptic.light();
                  setEmoji(null);
                }}
                className="btn btn--plain btn--sm item-sheet-link"
              >
                Remove emoji
              </button>
            ) : null}
            {isNew && suggestions.length > 0 && (
              <div className="chip-wrap item-sheet-suggestions">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    aria-pressed={name === s}
                    onClick={() => {
                      haptic.selection();
                      setName(s);
                    }}
                    className="chip-filter"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {/* Planned + Spent */}
            <div className={hideSpentField ? undefined : "item-sheet-amounts"}>
              <label className="field">
                <span className="field-label">Planned</span>
                <span className="field-amount">
                  <CurrencySymbol className="field-amount-symbol" />
                  <input
                    type="number"
                    inputMode="decimal"
                    value={planned}
                    onChange={(e) => {
                      setPlanned(e.target.value);
                      setError("");
                    }}
                    disabled={!hasCategoryBudget}
                    aria-invalid={isOverAllocation || undefined}
                    className="field-input"
                    placeholder={hasCategoryBudget ? "0" : "-"}
                    min="0"
                  />
                </span>
                {!hasCategoryBudget ? (
                  <span className="field-hint">Set category budget first</span>
                ) : isOverAllocation ? (
                  <span className="field-hint text-danger">
                    Over by <CurrencyText value={Math.abs(remaining!)} />
                  </span>
                ) : remaining !== null && plannedNum > 0 ? (
                  <span className="field-hint">
                    <CurrencyText value={remaining} /> still available
                  </span>
                ) : null}
              </label>
              {!hideSpentField && (
                <label className="field">
                  <span className="field-label">Spent</span>
                  <span className="field-amount">
                    <CurrencySymbol className="field-amount-symbol" />
                    <input
                      type="number"
                      inputMode="decimal"
                      value={actual}
                      onChange={(e) => setActual(e.target.value)}
                      className="field-input"
                      placeholder="0"
                      min="0"
                    />
                  </span>
                </label>
              )}
            </div>

            {/* More options - Link to + Notes, collapsed by default */}
            <button
              type="button"
              onClick={() => {
                haptic.light();
                setShowMore((v) => !v);
              }}
              aria-expanded={showMore}
              className="btn btn--plain btn--sm item-sheet-more"
            >
              More options
              <Icon name="solar:alt-arrow-down-linear" className={showMore ? "is-open" : undefined} />
            </button>

            {showMore && (
              <>
                {/* Link to (cross-section) */}
                <div className="field">
                  <span className="field-label">Link to</span>
                  <BottomSheetSelect<"none" | LinkType>
                    title="Link this item to"
                    placeholder="None"
                    value={linkType}
                    onChange={(v) => {
                      setUserTouchedLink(true);
                      setLinkType(v);
                    }}
                    options={[
                      { value: "none", label: "None" },
                      { value: "asset", label: "Asset / Goal", description: "Investment, savings, or goal" },
                      { value: "debt", label: "Debt", description: "Loan repayment" },
                    ]}
                  />
                  {linkType !== "none" && (
                    <BottomSheetSelect
                      title={`Pick ${linkType}`}
                      placeholder={
                        targetOptions.length === 0
                          ? `No ${linkType}s yet - create one first`
                          : `Select ${linkType}`
                      }
                      value={linkId}
                      onChange={setLinkId}
                      disabled={targetOptions.length === 0}
                      options={targetOptions.map((t) => ({
                        value: t.id,
                        label: t.name,
                        icon: t.icon ?? undefined,
                      }))}
                    />
                  )}
                  {!userTouchedLink &&
                    isNew &&
                    suggestion.link_type &&
                    linkType === suggestion.link_type && (
                      <span className="field-hint">Suggested · {suggestion.reason}</span>
                    )}
                  {linkType !== "none" && linkId && (
                    <span className="field-hint">
                      Spend on this item also flows to the linked {linkType}.
                    </span>
                  )}
                </div>

                {/* Notes */}
                <label className="field">
                  <span className="field-label">Notes</span>
                  <textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    className="field-input item-sheet-notes"
                    placeholder="Optional note…"
                  />
                </label>
              </>
            )}

            <p className="sheet-error" role="alert">
              {error}
            </p>

            {/* Transactions - per-item activity history */}
            {!isNew && item ? (
              <ItemTransactionList
                itemId={item.id}
                itemEmoji={emoji ?? item.emoji ?? null}
                categoryIcon={category.icon}
                nested
              />
            ) : null}
          </div>

          {/* Pinned action footer - outside the scroll body so it stays above
              the keyboard. */}
          <div className="sheet-actions item-sheet-actions">
            {isNew ? (
              <button type="button" onClick={onClose} className="btn btn--gray">
                Cancel
              </button>
            ) : (
              <button
                type="button"
                onClick={handleDelete}
                className={`btn ${confirmDelete ? "btn--danger" : "btn--danger-tinted"}`}
              >
                {confirmDelete ? "Confirm delete" : "Delete"}
              </button>
            )}
            <button
              type="button"
              onClick={handleSave}
              disabled={isSaving}
              aria-busy={isSaving || undefined}
              className="btn btn--primary item-sheet-save"
            >
              {isSaving
                ? "Saving…"
                : isNew
                ? hasCategoryBudget && remaining !== null && plannedNum > 0 && !isOverAllocation
                  ? `Add · ${fmt(remaining)} left after this`
                  : "Add item"
                : "Save"}
            </button>
          </div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>

    <EmojiPickerModal
      isOpen={emojiPickerOpen}
      onClose={() => setEmojiPickerOpen(false)}
      onSelect={(e) => setEmoji(e)}
      container={contentNode}
    />
    </>
  );
}
