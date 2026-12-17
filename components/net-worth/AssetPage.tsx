"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { Page, NavBar, Sheet } from "@/components/kit";
import { Icon } from "@/components/ui/Icon";
import { ColorPicker } from "@/components/ui/ColorPicker";
import EmojiPickerModal from "@/components/ui/EmojiPickerModal";
import { DetailMenu, DetailNotFound, DetailSkeleton, HeroFigure, useWealthDates } from "@/components/wealth/parts";
import { AssetEntrySheet, type AssetEntryType } from "./AssetEntrySheet";
import { AssetCategoryChips } from "./AddAssetSheet";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { useNetWorthData, useUpdateAsset, useDeleteAsset } from "@/lib/hooks/useNetWorth";
import { useAssetHistory, useAddAssetEntry } from "@/lib/hooks/useAssetHistory";
import { parseDay } from "@/lib/wealth/wealth";
import { resolveColor, type CatKey } from "@/lib/theme/dataViz";

const BACK = "/wealth";

interface Asset {
  id: string;
  name: string;
  icon?: string | null;
  color?: string | null;
  category_id: string | null;
  category_name: string;
  category_icon: string;
  value: number;
  invested_amount?: number;
  is_goal?: boolean;
}

const ENTRY_STYLE: Record<string, { label: string; sign: string }> = {
  initial: { label: "Initial", sign: "" },
  add_funds: { label: "Added", sign: "+" },
  withdraw: { label: "Withdrawn", sign: "−" },
  update_value: { label: "Revalued", sign: "" },
};

/** Asset detail page (allocat-design asset.html): value, gain, history. */
export default function AssetPage({ assetId }: { assetId: string }) {
  const router = useRouter();
  const { data, isLoading } = useNetWorthData();
  const asset = (data?.assets as Asset[] | undefined)?.find((a) => a.id === assetId);

  // Goals are assets too, but they have their own page.
  const isGoal = Boolean(asset?.is_goal);
  useEffect(() => {
    if (isGoal) router.replace(`/wealth/goal/${assetId}`);
  }, [isGoal, assetId, router]);

  if (isLoading || isGoal) return <DetailSkeleton backHref={BACK} />;
  if (!asset)
    return (
      <DetailNotFound backHref={BACK} icon="solar:safe-square-bold" title="Asset not found" backLabel="Back to Net worth" />
    );
  return <AssetContent asset={asset} />;
}

function AssetContent({ asset }: { asset: Asset }) {
  const router = useRouter();
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const dates = useWealthDates();
  const { data: history, isLoading: historyLoading } = useAssetHistory(asset.id, 30);
  const addEntry = useAddAssetEntry();
  const deleteAsset = useDeleteAsset();
  const [entryType, setEntryType] = useState<AssetEntryType | null>(null);
  const [lastEntryType, setLastEntryType] = useState<AssetEntryType>("add_funds");
  const [editOpen, setEditOpen] = useState(false);

  const openEntry = (type: AssetEntryType) => {
    haptic.light();
    setLastEntryType(type);
    setEntryType(type);
  };

  const invested = asset.invested_amount ?? asset.value;
  const gain = asset.value - invested;
  const hasGain = invested > 0 && Math.abs(gain) >= 0.005;
  const gainPct = invested > 0 ? Math.abs((gain / invested) * 100).toFixed(1) : "0.0";
  const foot = hasGain
    ? `${asset.category_name} · Invested ${fmt(invested)} · ${fmt(Math.abs(gain))} ${gain > 0 ? "gain" : "loss"}`
    : asset.category_name;
  const tint = resolveColor(asset);
  const glyph = asset.icon ?? asset.category_icon;

  return (
    <Page className="wealth-detail">
      <NavBar
        backHref={BACK}
        action={
          <DetailMenu
            label="Asset options"
            items={[
              { label: "Edit", icon: "solar:pen-linear", onSelect: () => setEditOpen(true) },
              { label: "Withdraw", icon: "solar:minus-circle-linear", onSelect: () => openEntry("withdraw") },
              { label: "Update value", icon: "solar:refresh-circle-linear", onSelect: () => openEntry("update_value") },
              {
                label: "Delete",
                icon: "solar:trash-bin-trash-linear",
                danger: true,
                onSelect: () => {
                  deleteAsset.mutate(asset.id);
                  haptic.success();
                  router.replace(BACK);
                },
              },
            ]}
          />
        }
      />

      <div className="page-head">
        <div className="page-head-text">
          <h1 className="page-title wealth-detail-title">
            {glyph ? `${glyph} ` : ""}
            {asset.name}
          </h1>
        </div>
      </div>

      <section className="section">
        <div className="card card--hero paw-watermark" role="group" aria-label="Current value">
          <div className="card-head">
            <span className="card-label">Current value</span>
            {hasGain && (
              <span className={`chip ${gain > 0 ? "chip--positive" : "chip--danger"}`}>
                <Icon name={gain > 0 ? "solar:arrow-right-up-linear" : "solar:arrow-right-down-linear"} />
                {gainPct}% {gain > 0 ? "gain" : "loss"}
              </span>
            )}
          </div>
          <HeroFigure text={fmt(asset.value)} />
          <p className="card-foot">{foot}</p>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">History</h2>
        </div>
        <ul className="list" style={{ "--row-color": tint } as CSSProperties}>
          {(history ?? []).length === 0 ? (
            <li className="wealth-empty-row">{historyLoading ? "Loading…" : "No history yet."}</li>
          ) : (
            (history ?? []).map((entry) => {
              const style = ENTRY_STYLE[entry.entry_type] ?? { label: entry.entry_type, sign: "" };
              const isMove = entry.entry_type === "add_funds" || entry.entry_type === "withdraw";
              const day = parseDay(entry.entry_date);
              return (
                <li key={entry.id}>
                  <div className="row">
                    <span className="row-icon row-icon--tint">
                      {entry.entry_type === "add_funds" ? (
                        <Icon name="solar:add-circle-bold" />
                      ) : entry.entry_type === "withdraw" ? (
                        <Icon name="solar:minus-circle-bold" />
                      ) : (
                        <Icon name="solar:refresh-circle-bold" />
                      )}
                    </span>
                    <span className="row-body">
                      <span className="row-title">
                        {style.label}
                        {entry.note ? ` · ${entry.note}` : ""}
                      </span>
                      <span className="row-subtitle">
                        {day ? dates.longDay(day) : ""}
                        {isMove ? ` · ${fmt(Number(entry.running_total))} total` : ""}
                      </span>
                    </span>
                    <span
                      className={`row-amount wealth-entry-amount${entry.entry_type === "add_funds" ? " text-positive" : ""}`}
                    >
                      {isMove
                        ? `${style.sign}${fmt(Number(entry.amount))}`
                        : fmt(Number(entry.running_total))}
                    </span>
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </section>

      <footer className="action-bar">
        <button type="button" className="btn btn--primary" onClick={() => openEntry("add_funds")}>
          <Icon name="solar:add-circle-linear" />
          Add funds
        </button>
      </footer>

      <AssetEntrySheet
        open={entryType !== null}
        entryType={entryType ?? lastEntryType}
        currentValue={asset.value}
        onClose={() => setEntryType(null)}
        onSave={async (p) => {
          await addEntry.mutateAsync({ assetId: asset.id, ...p });
        }}
      />

      <AssetEditSheet open={editOpen} onClose={() => setEditOpen(false)} asset={asset} />
    </Page>
  );
}

function AssetEditSheet({ open, onClose, asset }: { open: boolean; onClose: () => void; asset: Asset }) {
  const haptic = useHaptic();
  const updateAsset = useUpdateAsset();
  const [contentNode, setContentNode] = useState<HTMLDivElement | null>(null);
  const formRef = useCallback(
    (n: HTMLFormElement | null) => setContentNode(n?.closest<HTMLDivElement>(".sheet") ?? null),
    [],
  );
  const [name, setName] = useState("");
  const [icon, setIcon] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [color, setColor] = useState<CatKey | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
     
    setName(asset.name);
    setIcon(asset.icon ?? null);
    setCategoryId(asset.category_id);
    setColor((asset.color as CatKey | null) ?? null);
    setError("");
  // Keyed on the id: a background refetch must not wipe what the user is typing.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, asset.id]);

  function save() {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Asset name is required.");
      haptic.error();
      return;
    }
    const updates: Parameters<typeof updateAsset.mutate>[0]["updates"] = {};
    if (trimmed !== asset.name) updates.name = trimmed;
    if (icon && icon !== (asset.icon ?? null)) updates.icon = icon;
    if (categoryId !== asset.category_id) updates.category_id = categoryId;
    if (color !== ((asset.color as CatKey | null) ?? null)) updates.color = color;
    if (Object.keys(updates).length > 0) updateAsset.mutate({ id: asset.id, updates });
    haptic.success();
    onClose();
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} title="Edit asset">
      <form
        ref={formRef}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="budget-cat-sheet-name">
          <button
            type="button"
            className="budget-cat-icon-btn pressable"
            aria-label="Choose emoji"
            onClick={() => setEmojiOpen(true)}
          >
            {icon ?? asset.category_icon ? <span>{icon ?? asset.category_icon}</span> : <Icon name="solar:gallery-add-linear" />}
          </button>
          <label className="field">
            <span className="field-label">Name</span>
            <input
              className="field-input"
              maxLength={40}
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        </div>
        <AssetCategoryChips value={categoryId} onChange={setCategoryId} />
        <div className="field">
          <span className="field-label">Colour</span>
          <ColorPicker value={color} onChange={setColor} />
        </div>
        <p className="sheet-error" role="alert">
          {error}
        </p>
        <div className="sheet-actions">
          <button type="submit" className="btn btn--primary">
            Save changes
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
