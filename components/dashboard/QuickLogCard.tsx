"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Icon } from "@/components/ui/Icon";
import { CurrencySymbol } from "@/components/ui/CurrencySymbol";
import { CategoryRing, categoryTone } from "@/components/budget/CategoryRing";
import { ManualSpendSheet } from "@/components/dashboard/ManualSpendSheet";
import { useHaptic } from "@/lib/hooks/useHaptic";
import { useFormatCurrency } from "@/lib/hooks/useFormatCurrency";
import { parseSpend } from "@/lib/ai/parseSpend";
import { categoryIcon } from "@/lib/icons/categoryIcon";
import type { DashboardCategory, DashboardItem } from "@/lib/hooks/useDashboard";

interface Seed {
  amount: number | null;
  label: string | null;
  categoryId: string | null;
}

const EMPTY_SEED: Seed = { amount: null, label: null, categoryId: null };

/**
 * Home's quick-log card: "What did you spend?" opens the log sheet with the
 * amount focused; each category tile (ring = share of the category left this
 * cycle) opens it limited to that category. Also handles `?shared=` (Web Share
 * Target) and `?focus=quick-spend` (manifest shortcut) by opening the sheet.
 */
export default function QuickLogCard({
  categories,
  items,
  budgetLeft,
}: {
  categories: DashboardCategory[];
  items: DashboardItem[];
  budgetLeft: number | null;
}) {
  const haptic = useHaptic();
  const fmt = useFormatCurrency();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [open, setOpen] = useState(false);
  const [seed, setSeed] = useState<Seed>(EMPTY_SEED);

  useEffect(() => {
    const shared = searchParams.get("shared");
    const focusFlag = searchParams.get("focus") === "quick-spend";
    if (!shared && !focusFlag) return;

    queueMicrotask(() => {
      if (shared) {
        const parsed = parseSpend(shared);
        setSeed({ amount: parsed.amount, label: parsed.note || parsed.raw || null, categoryId: null });
      } else {
        setSeed(EMPTY_SEED);
      }
      setOpen(true);

      const url = new URL(window.location.href);
      url.searchParams.delete("shared");
      url.searchParams.delete("focus");
      router.replace(url.pathname + (url.search ? url.search : ""), { scroll: false });
    });
  }, [searchParams, router]);

  const openSheet = (categoryId: string | null) => {
    haptic.light();
    setSeed({ ...EMPTY_SEED, categoryId });
    setOpen(true);
  };

  return (
    <>
      <div className="card quick-log">
        <button
          type="button"
          id="dashboard-quick-spend"
          className="quick-log-field"
          onClick={() => openSheet(null)}
        >
          <CurrencySymbol className="quick-log-symbol" />
          <span className="quick-log-placeholder">What did you spend?</span>
        </button>

        <div className="quick-cats" id="dashboard-category-tiles" role="group" aria-label="Log by category">
          {categories.map((cat, index) => {
            const catItems = items.filter((i) => i.categoryId === cat.id);
            const planned = catItems.reduce((s, i) => s + i.planned, 0);
            const spent = catItems.reduce((s, i) => s + i.actual, 0);
            const left = planned - spent;
            const isOver = planned > 0 && left < 0;
            const leftShare = planned > 0 ? left / planned : 0;
            const leftText =
              planned === 0 ? "No budget" : isOver ? `${fmt(-left)} over` : `${fmt(left)} left`;
            const tone = categoryTone(index, cat.name);
            return (
              <button
                key={cat.id}
                type="button"
                className={`quick-cat tone-${tone}${isOver ? " is-over" : ""}`}
                aria-label={`Log a spend in ${cat.name}, ${leftText}`}
                onClick={() => openSheet(cat.id)}
              >
                <CategoryRing leftShare={leftShare} over={isOver}>
                  <span className="quick-cat-tile row-icon">
                    <Icon name={categoryIcon(cat.icon, cat.name)} />
                  </span>
                </CategoryRing>
                <span className="quick-cat-label">{cat.name}</span>
                <span className="quick-cat-left">{leftText}</span>
              </button>
            );
          })}
        </div>
      </div>

      <ManualSpendSheet
        open={open}
        onOpenChange={setOpen}
        initialAmount={seed.amount}
        initialLabel={seed.label}
        initialCategoryId={seed.categoryId}
        budgetLeft={budgetLeft}
      />
    </>
  );
}
