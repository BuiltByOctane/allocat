"use client";

import { useReducer } from "react";
import { startDayChoice } from "@/lib/budget/period";
import { DEFAULT_PRESET, SPLIT_PRESETS, type SplitPreset } from "@/lib/budget/starterPlan";

/** The onboarding steps, in order. "sms" only runs in the Android app. */
export type OnboardingStep = "welcome" | "amount" | "payday" | "plan" | "sms";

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
}

export const initialState: OnboardingState = {
  step: "welcome",
  dir: 1,
  amount: 0,
  payday: null,
  preset: DEFAULT_PRESET,
};

export type OnboardingAction =
  | { type: "GO"; step: OnboardingStep; dir?: 1 | -1 }
  | { type: "SET_AMOUNT"; amount: number }
  | { type: "SET_PAYDAY"; payday: number }
  | { type: "SET_PRESET"; id: SplitPreset["id"] };

/** Where the back chevron (and Android back) goes from each step. */
export const PREVIOUS: Record<OnboardingStep, OnboardingStep | null> = {
  welcome: null,
  amount: "welcome",
  payday: "amount",
  plan: "payday",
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
      // An invalid day is ignored — it must never become an explicit 1.
      const payday = startDayChoice(action.payday);
      return payday === null ? state : { ...state, payday };
    }
    case "SET_PRESET": {
      const preset = SPLIT_PRESETS.find((p) => p.id === action.id);
      return preset ? { ...state, preset } : state;
    }
    default:
      return state;
  }
}

export function useOnboarding() {
  return useReducer(reducer, initialState);
}
