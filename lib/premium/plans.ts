import type { AiFeature } from "@/lib/ai/access";

/**
 * AlloCat Premium: what is sold on Google Play (through Adapty) and what
 * an AI action costs in credits. Shared by the server check and the app.
 * Prices are never written here: the app shows what Play returns.
 */

/** Play subscription id; its base plans are the two plan ids below. */
export const PREMIUM_SUBSCRIPTION = "allocat_premium";
export type PremiumPlan = "monthly" | "yearly";
export const PREMIUM_PLANS: PremiumPlan[] = ["yearly", "monthly"];

/** One-time credit packs: Play product id -> credits. */
export const CREDIT_PACKS: Record<string, number> = {
  credits_25: 25,
  credits_50: 50,
  credits_110: 110,
};

/** Included every credit month (monthly and yearly plans alike). */
export const MONTHLY_CREDITS = 150;
/** Most included credits usable in one day. Pack credits are not limited by day. */
export const DAILY_CREDITS = 30;
/** Packs are offered once this few included credits are left. */
export const LOW_CREDITS = 30;

export const CREDIT_COST = {
  chat: 3,
  /** Budget planning: the questions and the plan reply together. */
  plan: 6,
  voice: 1,
  bill: 2,
  statement: 15,
} as const;

export const DEFAULT_COST: Record<AiFeature, number> = {
  chat: CREDIT_COST.chat,
  voice: CREDIT_COST.voice,
  bill: CREDIT_COST.bill,
};

/** Text longer than this is a statement, not a bill. */
const STATEMENT_CHARS = 4000;

export function billCost(text: string | null): number {
  return text !== null && text.length > STATEMENT_CHARS ? CREDIT_COST.statement : CREDIT_COST.bill;
}

function addMonths(anchor: Date, months: number): Date {
  const d = new Date(anchor);
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(anchor.getUTCDate(), last));
  return d;
}

/**
 * The credit month `now` falls in, counted from the day Premium first started.
 * Counting from a fixed day (not the latest renewal) means a late renewal
 * notice can never hand out the month's credits twice.
 */
export function creditPeriod(anchor: Date, now: Date): { start: Date; end: Date } {
  let n =
    (now.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + (now.getUTCMonth() - anchor.getUTCMonth());
  if (addMonths(anchor, n) > now) n -= 1;
  n = Math.max(0, n);
  return { start: addMonths(anchor, n), end: addMonths(anchor, n + 1) };
}

/** Credit days turn over at midnight in India. */
export function creditDay(now: Date): string {
  return new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

export interface CreditState {
  monthlyLeft: number;
  dailyLeft: number;
  /** Credits from packs; they don't expire. */
  pack: number;
  /** When the included credits come back (ISO). */
  resetsAt: string;
}

export interface CreditRow {
  period_start: string | null;
  period_used: number;
  day: string | null;
  day_used: number;
  pack_balance: number;
}

/** What is left, mirroring `take_ai_credits`: counters from another month or day count as zero. */
export function creditState(row: CreditRow | null, anchor: Date, now: Date): CreditState {
  const { start, end } = creditPeriod(anchor, now);
  const samePeriod = !!row?.period_start && new Date(row.period_start).getTime() === start.getTime();
  const monthlyLeft = Math.max(0, MONTHLY_CREDITS - (samePeriod ? row!.period_used : 0));
  const usedToday = row?.day === creditDay(now) ? row.day_used : 0;
  return {
    monthlyLeft,
    dailyLeft: Math.min(monthlyLeft, Math.max(0, DAILY_CREDITS - usedToday)),
    pack: row?.pack_balance ?? 0,
    resetsAt: end.toISOString(),
  };
}

/** Whether the credits screen offers packs: the included ones are low, or used up for today. */
export function offerPacks(c: CreditState): boolean {
  return c.monthlyLeft <= LOW_CREDITS || c.dailyLeft < CREDIT_COST.chat;
}
