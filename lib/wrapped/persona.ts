import type { WrappedStats } from "@/lib/wrapped/types";

export type PersonaId =
  | "steady_planner"
  | "debt_slayer"
  | "autopilot"
  | "goal_getter"
  | "climber"
  | "fresh_start"
  | "work_in_progress";

export interface Persona {
  id: PersonaId;
  /** Smaller first line on the letter (Fraunces). */
  line1: string;
  /** Big second line on the lime highlight (Archivo Black). ≤ 12 chars. */
  line2: string;
  /** One small line of evidence from the user's data. */
  proof: string;
}

export const PERSONA_IDS: PersonaId[] = [
  "steady_planner",
  "debt_slayer",
  "autopilot",
  "goal_getter",
  "climber",
  "fresh_start",
  "work_in_progress",
];

const NEW_USER_DAYS = 60;
const DAY_MS = 86_400_000;

interface Candidate {
  id: PersonaId;
  line1: string;
  line2: string;
  /** metric ÷ threshold; ≥ 1 qualifies. */
  score: (s: WrappedStats) => number;
  proof: (s: WrappedStats) => string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// Table order is the tie-break order.
const CANDIDATES: Candidate[] = [
  {
    id: "steady_planner",
    line1: "the steady",
    line2: "planner.",
    score: (s) => s.cyclesOnPlan / 8,
    proof: (s) => `on plan ${s.cyclesOnPlan} of ${s.cyclesTotal} months`,
  },
  {
    id: "debt_slayer",
    line1: "the",
    line2: "debt slayer.",
    score: (s) => (s.debtClearedPct ?? 0) / 25,
    proof: (s) => `cleared ${s.debtClearedPct}% of your debt`,
  },
  {
    id: "autopilot",
    line1: "the",
    line2: "autopilot.",
    score: (s) => s.smsLogged / 100,
    proof: (s) => `${s.smsLogged} spends logged for you`,
  },
  {
    id: "goal_getter",
    line1: "the",
    line2: "goal getter.",
    score: (s) => s.goalsReached / 1,
    proof: (s) => `${plural(s.goalsReached, "goal", "goals")} reached`,
  },
  {
    id: "climber",
    line1: "the",
    line2: "climber.",
    score: (s) => (s.netWorthChangePct ?? 0) / 10,
    proof: (s) => `net worth up ${s.netWorthChangePct}%`,
  },
];

export function pickPersona(stats: WrappedStats, now: Date): Persona {
  let best: { c: Candidate; score: number } | null = null;
  for (const c of CANDIDATES) {
    const score = c.score(stats);
    if (score >= 1 && (!best || score > best.score)) best = { c, score };
  }
  if (best) {
    const { c } = best;
    return { id: c.id, line1: c.line1, line2: c.line2, proof: c.proof(stats) };
  }

  const joined = Date.parse(stats.joinedAt);
  const days = Number.isFinite(joined) ? Math.max(0, (now.getTime() - joined) / DAY_MS) : Infinity;
  if (days < NEW_USER_DAYS) {
    const weeks = Math.max(1, Math.ceil(days / 7));
    return {
      id: "fresh_start",
      line1: "the",
      line2: "fresh start.",
      proof: `first ${plural(weeks, "week", "weeks")} with AlloCat`,
    };
  }
  return {
    id: "work_in_progress",
    line1: "the work",
    line2: "in progress.",
    proof: `${plural(stats.spendsTracked, "spend", "spends")} tracked this year`,
  };
}
