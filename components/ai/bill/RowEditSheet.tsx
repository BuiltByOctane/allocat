"use client";

import { useState } from "react";
import { Sheet } from "@/components/kit";
import { AmountField } from "@/components/wealth/parts";
import { AllocateItemList, ItemField, type AllocatePickerItem } from "@/components/sms/AllocateSheet";
import { useCurrency } from "@/lib/providers/CurrencyProvider";
import { amountToInput, parseAmountInput } from "@/lib/budget/amountInput";
import {
  canEditAmount,
  retargetGroup,
  rowAmount,
  type BillCard,
  type BillGroup,
  type GroupTarget,
} from "@/lib/ai/bill/group";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function shortDate(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}`;
}

/** "Chapati · 3 × ₹20 · 12 Dec": the printed count and price of one when the bill shows them. */
function describe(line: BillGroup["lines"][number], fmt: (n: number) => string): string {
  const count = line.quantity ? ` · ${line.quantity}${line.unitPrice ? ` × ${fmt(line.unitPrice)}` : ""}` : "";
  return `${line.description}${count} · ${shortDate(line.date)}`;
}

export interface RowEdit {
  /** Typed amount, or null to log what was read. */
  amount: number | null;
  /** Another item or a new one; null keeps the row's item. */
  target: GroupTarget | null;
}

/**
 * Bill log: edit one payment before it is allocated. The amount it is logged
 * with (a bank SMS already in AlloCat keeps its own) and the item it goes to:
 * one of its cycle's items, an item made on this screen, or a new item named
 * after it. Nothing changes until Save.
 */
export function RowEditSheet({
  card,
  group,
  items,
  fmt,
  onSave,
  onClose,
}: {
  card: BillCard;
  group: BillGroup | null;
  items: AllocatePickerItem[];
  fmt(n: number): string;
  onSave(edit: RowEdit): void;
  onClose(): void;
}) {
  return (
    <Sheet
      open={!!group}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="Edit payment"
      description={group?.lines[0] ? describe(group.lines[0], fmt) : undefined}
    >
      {group ? <RowEditForm key={group.key} card={card} group={group} items={items} fmt={fmt} onSave={onSave} /> : null}
    </Sheet>
  );
}

function RowEditForm({
  card,
  group,
  items,
  fmt,
  onSave,
}: {
  card: BillCard;
  group: BillGroup;
  items: AllocatePickerItem[];
  fmt(n: number): string;
  onSave(edit: RowEdit): void;
}) {
  const { def, code } = useCurrency();
  const editable = canEditAmount(group);
  const [amountText, setAmountText] = useState(() => amountToInput(rowAmount(group), def.locale));
  const [target, setTarget] = useState<GroupTarget | null>(null);
  const [picking, setPicking] = useState(false);

  // What the row would look like with the chosen item, to name it in the field.
  const shown = target ? (retargetGroup(card, group.key, target).groups.find((g) => g.key === group.key) ?? group) : group;
  const shownItem: AllocatePickerItem | undefined = shown.itemId
    ? (items.find((i) => i.id === shown.itemId) ?? { id: shown.itemId, itemName: shown.name, categoryName: shown.category })
    : { id: "new", itemName: `New item: ${shown.name}`, categoryName: shown.category };

  const amount = parseAmountInput(amountText, def.locale);
  const valid = !editable || amount > 0;

  if (picking) {
    return (
      <AllocateItemList
        items={items}
        chosenId={shown.itemId ?? ""}
        currency={code}
        searchable={items.length > 8}
        fill
        emptyText="No items in this budget yet."
        onChoose={(id) => {
          const item = items.find((i) => i.id === id);
          if (item) setTarget({ kind: "item", id, name: item.itemName, categoryName: item.categoryName });
          setPicking(false);
        }}
        onCreateNew={
          group.itemId || target
            ? () => {
                setTarget(group.itemId ? { kind: "new" } : null);
                setPicking(false);
              }
            : undefined
        }
      />
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        onSave({ amount: editable ? amount : null, target });
      }}
    >
      {editable ? (
        <AmountField
          label="Amount"
          value={amountText}
          onChange={setAmountText}
          hint={group.editedAmount !== null ? `Read as ${fmt(group.total)}.` : undefined}
        />
      ) : (
        <div className="field">
          <span className="field-label">Amount</span>
          <span className="field-input bill-edit-static">{fmt(group.total)}</span>
          <span className="field-hint">
            {group.lines.length > 1
              ? "Ungroup to change one payment's amount."
              : "This matches a bank SMS already in AlloCat, so it is logged as that amount."}
          </span>
        </div>
      )}
      <div className="field">
        <span className="field-label">Item</span>
        <ItemField item={shownItem} label="Choose item" onClick={() => setPicking(true)} />
      </div>
      <div className="sheet-actions">
        <button type="submit" className="btn btn--primary" disabled={!valid}>
          Save
        </button>
      </div>
    </form>
  );
}
