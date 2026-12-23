"use client";

import { useReducer } from "react";
import { startDayChoice } from "@/lib/budget/period";
import { DEFAULT_PRESET, SPLIT_PRESETS, type SplitPreset } from "@/lib/budget/starterPlan";
import type { FixedCategoryName } from "@/lib/budget/fixedCategories";
import {
  addDraftItem,
  buildPlanDraft,
  removeDraftItem,
  setDraftItemAmount,
  setDraftTarget,
  type CustomSplit,
  type SplitCategory,
  setDraftItemName,
  type PlanDraft,
} from "@/lib/budget/planDraft";

/** The onboarding steps, in order. "sms" only runs in the Android app. */
export type OnboardingStep =
  | "welcome"
  | "amount"
  | "payday"
  | "plan"
  | "needs"
  | "wants"
  | "savings"
  | "other"
  | "sms";

/** The category each per-category step edits. */
export const STEP_CATEGORY: Partial<Record<OnboardingStep, FixedCategoryName>> = {
  needs: "Needs",
  wants: "Wants",
  savings: "Savings",
  other: "Other",
};

export interface OnboardingState {
  step: OnboardingStep;
  /** 1 = forward, -1 = back: which way the step slides in. */
  dir: 1 | -1;
  /** Monthly budget total, whole units. */
  amount: number;
  /** Budget cycle start day (1–28 or 31 = last day), null until chosen.
   *  "No fixed salary" is an explicit 1. Never defaulted on the user's behalf. */
  payday: number | null;
  preset: SplitPreset;
  /** Category amounts typed on the Plan step when "Custom" is chosen; null =
   *  the preset's split. */
  custom: CustomSplit | null;
  /** The plan being built on the category steps; null until the Plan step is left. */
  draft: PlanDraft | null;
  /** Counter for user-added item keys (keeps the reducer pure). */
  seq: number;
}

export const initialState: OnboardingState = {
  step: "welcome",
  dir: 1,
  amount: 0,
  payday: null,
  preset: DEFAULT_PRESET,
  custom: null,
  draft: null,
  seq: 0,
};

export type OnboardingAction =
  | { type: "GO"; step: OnboardingStep; dir?: 1 | -1 }
  | { type: "SET_AMOUNT"; amount: number }
  | { type: "SET_PAYDAY"; payday: number }
  | { type: "SET_PRESET"; id: SplitPreset["id"] | "custom" }
  | { type: "SET_CUSTOM"; category: SplitCategory; amount: number }
  /** Leave the Plan step: build the draft (or keep it when nothing changed). */
  | { type: "OPEN_CATEGORIES" }
  | { type: "ADD_ITEM"; category: FixedCategoryName; name?: string }
  | { type: "REMOVE_ITEM"; category: FixedCategoryName; key: string }
  | { type: "SET_ITEM_AMOUNT"; category: FixedCategoryName; key: string; amount: number }
  | { type: "SET_ITEM_NAME"; category: FixedCategoryName; key: string; name: string }
  | { type: "SET_TARGET"; category: SplitCategory; amount: number };

/** Where the back chevron (and Android back) goes from each step. */
export const PREVIOUS: Record<OnboardingStep, OnboardingStep | null> = {
  welcome: null,
  amount: "welcome",
  payday: "amount",
  plan: "payday",
  needs: "plan",
  wants: "needs",
  savings: "wants",
  other: "savings",
  sms: null, // the budget is already saved by then
};

export function reducer(state: OnboardingState, action: OnboardingAction): OnboardingState {
  switch (action.type) {
    case "GO":
      return { ...state, step: action.step, dir: action.dir ?? 1 };
    case "SET_AMOUNT": {
      const amount = Number.isFinite(action.amount) ? Math.max(0, Math.round(action.amount)) : 0;
      return { ...state, amount };
    }
    case "SET_PAYDAY": {
      // An invalid day is ignored - it must never become an explicit 1.
      const payday = startDayChoice(action.payday);
      return payday === null ? state : { ...state, payday };
    }
    case "SET_PRESET": {
      if (action.id === "custom") {
        return { ...state, custom: state.custom ?? { Needs: 0, Wants: 0, Savings: 0 } };
      }
      const preset = SPLIT_PRESETS.find((p) => p.id === action.id);
      return preset ? { ...state, preset, custom: null } : state;
    }
    case "SET_CUSTOM": {
      if (!state.custom) return state;
      const amount = Number.isFinite(action.amount) ? Math.max(0, Math.round(action.amount)) : 0;
      return { ...state, custom: { ...state.custom, [action.category]: amount } };
    }
    case "OPEN_CATEGORIES":
      return { ...state, draft: buildPlanDraft(state.amount, state.preset, state.draft, state.custom) };
    case "ADD_ITEM": {
      if (!state.draft) return state;
      const seq = state.seq + 1;
      return { ...state, seq, draft: addDraftItem(state.draft, action.category, `new-${seq}`, action.name) };
    }
    case "REMOVE_ITEM":
      return state.draft ? { ...state, draft: removeDraftItem(state.draft, action.category, action.key) } : state;
    case "SET_ITEM_AMOUNT":
      return state.draft
        ? { ...state, draft: setDraftItemAmount(state.draft, action.category, action.key, action.amount) }
        : state;
    case "SET_TARGET":
      return state.draft ? { ...state, draft: setDraftTarget(state.draft, action.category, action.amount) } : state;
    case "SET_ITEM_NAME":
      return state.draft
        ? { ...state, draft: setDraftItemName(state.draft, action.category, action.key, action.name) }
        : state;
    default:
      return state;
  }
}

export function useOnboarding() {
  return useReducer(reducer, initialState);
}
