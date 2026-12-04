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
  if (best) return personaCopy(best.c.id, stats, now);
  return personaCopy(daysSinceJoined(stats, now) < NEW_USER_DAYS ? "fresh_start" : "work_in_progress", stats, now);
}

/**
 * Copy for a given persona id. The id is chosen once and stored; this renders
 * it (in-app and on the public card) without re-deciding, so a frozen snapshot
 * keeps its persona even after the clock would pick another.
 */
export function personaCopy(id: PersonaId, stats: WrappedStats, now: Date): Persona {
  const c = CANDIDATES.find((x) => x.id === id);
  if (c) return { id, line1: c.line1, line2: c.line2, proof: c.proof(stats) };
  if (id === "fresh_start") {
    const weeks = Math.max(1, Math.ceil(daysSinceJoined(stats, now) / 7));
    return {
      id,
      line1: "the",
      line2: "fresh start.",
      proof: `first ${plural(Number.isFinite(weeks) ? weeks : 1, "week", "weeks")} with AlloCat`,
    };
  }
  return {
    id: "work_in_progress",
    line1: "the work",
    line2: "in progress.",
    proof:
      stats.spendsTracked > 0
        ? `${plural(stats.spendsTracked, "spend", "spends")} tracked this year`
        : "your plan is set for 2027",
  };
}

function daysSinceJoined(stats: WrappedStats, now: Date): number {
  const joined = Date.parse(stats.joinedAt);
  return Number.isFinite(joined) ? Math.max(0, (now.getTime() - joined) / DAY_MS) : Infinity;
}
