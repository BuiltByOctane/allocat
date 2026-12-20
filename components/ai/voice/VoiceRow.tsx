"use client";

import { Icon } from "@/components/ui/Icon";
import { categoryIcon } from "@/lib/icons/categoryIcon";
import type { AllocateCategory } from "@/components/sms/AllocateSheet";
import type { VoiceRow as Row } from "./voiceRows";

/**
 * One spend picked up from speech (allocat-design voice-log.js): tile, name,
 * "₹240 · Groceries", Allocate (or Create with a category choice for a spend
 * no item fits), then "Allocated to X" with Undo.
 */
export function VoiceRow({
  row,
  amountLabel,
  itemName,
  itemIcon,
  categories,
  categoryId,
  onPickCategory,
  onAllocate,
  onUndo,
}: {
  row: Row;
  amountLabel: string;
  /** Matched item's name, or null when a new item will be created. */
  itemName: string | null;
  /** Matched item's category icon (null for a new item). */
  itemIcon: string | null;
  categories: AllocateCategory[];
  /** Category a new item goes into (picked, or preselected). */
  categoryId: string | null;
  onPickCategory(categoryId: string): void;
  onAllocate(): void;
  onUndo(): void;
}) {
  const allocated = row.state === "allocated";
  const pending = row.state === "pending";
  const isNew = !row.itemId;
  const chosen = categories.find((c) => c.id === categoryId) ?? null;
  const glyph = isNew ? categoryIcon(chosen?.icon, chosen?.name ?? row.category) : categoryIcon(itemIcon, null);

  return (
    <li className={`voice-row${allocated ? " is-allocated" : ""}`}>
      <div className="row">
        <span className="row-icon row-icon--tint">
          <Icon name={glyph} />
        </span>
        <span className="row-body">
          <span className="row-title row-title--strong">{row.name}</span>
          <span className="row-subtitle">
            {allocated ? (
              <>
                <Icon name="solar:check-circle-bold" />
                Allocated to {row.itemName}
              </>
            ) : (
              `${amountLabel} · ${isNew ? "New item" : itemName}`
            )}
          </span>
        </span>
        {allocated ? (
          <button type="button" className="btn btn--sm btn--gray" onClick={onUndo}>
            <Icon name="solar:undo-left-linear" />
            Undo
          </button>
        ) : (
          <button
            type="button"
            className="btn btn--sm btn--tinted"
            disabled={pending || (isNew && !categoryId)}
            onClick={onAllocate}
          >
            {isNew ? (
              <>
                <Icon name="solar:add-circle-bold" />
                Create
              </>
            ) : (
              "Allocate"
            )}
          </button>
        )}
      </div>
      {isNew && !allocated && categories.length > 0 ? (
        <div className="type-selector" role="group" aria-label={`Category for ${row.name}`}>
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              className="type-option"
              aria-pressed={c.id === categoryId}
              disabled={pending}
              onClick={() => onPickCategory(c.id)}
            >
              {c.name}
            </button>
          ))}
        </div>
      ) : null}
    </li>
  );
}
