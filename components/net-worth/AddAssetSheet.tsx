"use client";

import { useCallback, useEffect, useState } from "react";
import { Sheet } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import EmojiPickerModal from "@/components/ui/EmojiPickerModal";
import { AmountField } from "@/components/wealth/parts";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useAddAsset } from "@/lib/hooks/useNetWorth";
import { useAssetCategories, useAddAssetCategory } from "@/lib/hooks/useAssetCategories";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { parseAmountInput } from "@/lib/budget/amountInput";

/** Category chips (+ "New" inline category) shared by add and edit asset sheets. */
export function AssetCategoryChips({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (id: string) => void;
}) {
  const haptic = useHaptic();
  const { data: categories, refetch } = useAssetCategories();
  const addCategory = useAddAssetCategory();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");

  // The Goals category belongs to goals; plain assets don't pick it.
  const options = (categories ?? []).filter((c) => c.name !== "Goals" || c.id === value);

  async function create() {
    const trimmed = name.trim();
    if (!trimmed) return;
    haptic.light();
    try {
      const created = await addCategory.mutateAsync({ name: trimmed, icon: "📦" });
      await refetch();
      onChange(created.id);
      setAdding(false);
      setName("");
    } catch {
      haptic.error();
    }
  }

  return (
    <div className="field">
      <span className="field-label">Category</span>
      <div className="choice-chips" role="group" aria-label="Category">
        {options.map((c) => (
          <button
            key={c.id}
            type="button"
            className="chip-filter"
            aria-pressed={value === c.id}
            onClick={() => {
              haptic.selection();
              onChange(c.id);
            }}
          >
            {c.icon ? `${c.icon} ` : ""}
            {c.name}
          </button>
        ))}
        <button
          type="button"
          className="chip-filter chip-filter--add"
          aria-pressed={adding}
          onClick={() => setAdding((a) => !a)}
        >
          <Icon name="solar:add-circle-linear" />
          New
        </button>
      </div>
      {adding && (
        <div className="wealth-new-category">
          <label className="field">
            <span className="visually-hidden">New category name</span>
            <input
              className="field-input"
              placeholder="Category name"
              maxLength={32}
              autoComplete="off"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void create();
                }
              }}
            />
          </label>
          <button
            type="button"
            className="btn btn--tinted btn--sm"
            disabled={!name.trim() || addCategory.isPending}
            onClick={() => void create()}
          >
            Add
          </button>
        </div>
      )}
    </div>
  );
}

/** Wealth → Net worth "+" (allocat-design wealth-sheet.js, net-worth kind). */
export function AddAssetSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const haptic = useHaptic();
  const { def } = useCurrency();
  const addAsset = useAddAsset();
  const [contentNode, setContentNode] = useState<HTMLDivElement | null>(null);
  // The emoji picker portals into the sheet so vaul doesn't treat taps as outside.
  const formRef = useCallback((n: HTMLFormElement | null) => setContentNode(n?.closest<HTMLDivElement>(".sheet") ?? null), []);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<string | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName("");
    setIcon(null);
    setCategoryId(null);
    setValue("");
    setError("");
    setSaving(false);
  }, [open]);

  async function save() {
    if (!name.trim()) return fail("Asset name is required.");
    if (!categoryId) return fail("Please select a category.");
    const amount = parseAmountInput(value, def.locale);
    if (!value.trim() || amount < 0) return fail("Please enter a valid value.");
    setSaving(true);
    setError("");
    try {
      await addAsset.mutateAsync({ name: name.trim(), categoryId, value: amount, icon });
      haptic.success();
      onClose();
    } catch (err) {
      fail(err instanceof Error ? err.message : "Could not save asset.");
    } finally {
      setSaving(false);
    }
  }

  function fail(message: string) {
    setError(message);
    haptic.error();
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} title="Add asset">
      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="budget-cat-sheet-name">
          <button
            type="button"
            className="budget-cat-icon-btn pressable"
            aria-label="Choose emoji"
            onClick={() => setEmojiOpen(true)}
          >
            {icon ? <span>{icon}</span> : <Icon name="solar:gallery-add-linear" />}
          </button>
          <label className="field">
            <span className="field-label">Name</span>
            <input
              className="field-input"
              placeholder="e.g. SBI Savings"
              maxLength={40}
              autoComplete="off"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        </div>
        <AssetCategoryChips value={categoryId} onChange={setCategoryId} />
        <AmountField label="Current value" value={value} onChange={setValue} />
        <p className="sheet-note">Counted in your net worth.</p>
        <p className="sheet-error" role="alert">
          {error}
        </p>
        <div className="sheet-actions">
          <button type="submit" className="btn btn--primary" aria-busy={saving} disabled={saving}>
            Save asset
          </button>
        </div>
      </form>
      <EmojiPickerModal
        isOpen={emojiOpen}
        onClose={() => setEmojiOpen(false)}
        onSelect={(e) => {
          setIcon(e);
          setEmojiOpen(false);
        }}
        container={contentNode}
      />
    </Sheet>
  );
}
