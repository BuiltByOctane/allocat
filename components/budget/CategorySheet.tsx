"use client";

import { useEffect, useState } from "react";
import { Drawer } from "vaul";
import { Icon } from "@/components/ui/Icon";
import EmojiPickerModal from "@/components/ui/EmojiPickerModal";
import { ColorPicker } from "@/components/ui/ColorPicker";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useUpdateCategoryColor, useUpdateCategoryIcon } from "@/lib/hooks/useBudget";
import { categoryIcon } from "@/lib/icons/categoryIcon";
import type { CatKey } from "@/lib/theme/dataViz";
import { useDeleteCategory, useRenameCategory } from "@/components/budget/useBudgetEdits";

export interface CategorySheetTarget {
  id: string;
  name: string;
  icon: string | null;
  color: CatKey | null;
  itemCount: number;
}

/**
 * Edit-mode category sheet: rename, icon (emoji), colour, delete. Moved here
 * from the old category detail screen; writes go through the same paths.
 */
export function CategorySheet({
  category,
  month,
  year,
  onClose,
}: {
  category: CategorySheetTarget | null;
  month: number;
  year: number;
  onClose: () => void;
}) {
  const haptic = useHaptic();
  const rename = useRenameCategory();
  const remove = useDeleteCategory();
  const updateIcon = useUpdateCategoryIcon();
  const updateColor = useUpdateCategoryColor();
  const [contentNode, setContentNode] = useState<HTMLDivElement | null>(null);
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<string | null>(null);
  const [color, setColor] = useState<CatKey | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!category) return;
     
    setName(category.name);
    setIcon(category.icon);
    setColor(category.color);
    setConfirmDelete(false);
    setError("");
    setBusy(false);
     
  }, [category]);

  async function save() {
    if (!category) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Category name is required.");
      haptic.error();
      return;
    }
    setBusy(true);
    try {
      if (trimmed !== category.name) await rename(category.id, trimmed, month, year);
      if (icon && icon !== category.icon) await updateIcon.mutateAsync({ categoryId: category.id, icon, month, year });
      if (color !== category.color) await updateColor.mutateAsync({ categoryId: category.id, color, month, year });
      haptic.success();
      onClose();
    } catch {
      haptic.error();
      setError("Couldn't save the category right now.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!category) return;
    if (!confirmDelete) {
      haptic.heavy();
      setConfirmDelete(true);
      return;
    }
    setBusy(true);
    try {
      await remove(category.id, month, year);
      onClose();
    } catch {
      haptic.error();
      setError("Couldn't delete the category right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Drawer.Root open={!!category} onOpenChange={(open) => !open && onClose()} repositionInputs={false}>
      <Drawer.Portal>
        <Drawer.Overlay className="sheet-backdrop" />
        <Drawer.Content ref={setContentNode} className="sheet" aria-describedby={undefined}>
          <div className="sheet-handle" aria-hidden />
          <div className="sheet-header">
            <Drawer.Title className="sheet-title">Edit category</Drawer.Title>
            <Drawer.Close className="icon-btn icon-btn--sm icon-btn--plain" aria-label="Close">
              <Icon name="solar:close-linear" />
            </Drawer.Close>
          </div>

          <div className="budget-cat-sheet-name">
            <button
              type="button"
              className="budget-cat-icon-btn pressable"
              aria-label="Choose icon"
              onClick={() => {
                haptic.light();
                setPickerOpen(true);
              }}
            >
              {icon ? <span>{icon}</span> : <Icon name={categoryIcon(null, name)} />}
            </button>
            <label className="field">
              <span className="field-label">Name</span>
              <input
                className="field-input"
                value={name}
                maxLength={40}
                onChange={(e) => {
                  setName(e.target.value);
                  setError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void save();
                }}
                autoComplete="off"
              />
            </label>
          </div>

          <div className="field">
            <span className="field-label">Colour</span>
            <ColorPicker value={color} onChange={setColor} />
          </div>

          <p className="sheet-error" role="alert">
            {error}
          </p>

          <div className="sheet-actions btn-stack">
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void save()}>
              Save
            </button>
            <button type="button" className="btn btn--danger-tinted" disabled={busy} onClick={() => void handleDelete()}>
              {confirmDelete
                ? category && category.itemCount > 0
                  ? `Delete category and ${category.itemCount} ${category.itemCount === 1 ? "item" : "items"}`
                  : "Confirm delete"
                : "Delete category"}
            </button>
          </div>

          <EmojiPickerModal
            isOpen={pickerOpen}
            onClose={() => setPickerOpen(false)}
            onSelect={(e) => setIcon(e)}
            container={contentNode}
          />
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
