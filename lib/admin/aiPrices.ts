/**
 * List prices for the admin AI cost estimate (USD per million tokens).
 * Cache writes are 1.25x input (5-minute cache). ElevenLabs bills audio
 * time; set ELEVENLABS_USD_PER_MINUTE from the account's plan (0 shows the
 * time without a price).
 */
const PER_MILLION: Record<string, { input: number; output: number; cacheRead: number; cacheWrite: number }> = {
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
};

export const ELEVENLABS_USD_PER_MINUTE = 0;

export interface CostRow {
  model: string;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  audio_seconds: number;
}

/** Estimated USD for one cost-log row, or null for a model with no known price. */
export function estimateCostUsd(row: CostRow): number | null {
  if (row.model === "elevenlabs-scribe") return (row.audio_seconds / 60) * ELEVENLABS_USD_PER_MINUTE;
  const p = PER_MILLION[row.model];
  if (!p) return null;
  return (
    (row.input_tokens * p.input +
      row.output_tokens * p.output +
      row.cache_read_tokens * p.cacheRead +
      row.cache_write_tokens * p.cacheWrite) /
    1_000_000
  );
}
