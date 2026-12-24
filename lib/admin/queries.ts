import "server-only";
import { createServiceClient } from "@/lib/supabase/service";
import { requireAdmin } from "@/lib/admin/guard";
import { subscriptionActive } from "@/lib/server/aiAccess";

/**
 * Read side of the admin portal.
 *
 * Everything here goes through the service-role client because RLS is uniformly
 * "own row" - there is no way for any session to read across users, by design.
 * `server-only` makes an accidental client import a build error rather than a
 * key leak.
 *
 * The aggregates themselves live in Postgres (see
 * supabase/migrations/20260908000000_admin_portal.sql): supabase-js has no
 * GROUP BY / COUNT DISTINCT, and streaming whole tables into Node just to count
 * them would be absurd.
 */

export interface AdminOverview {
  generated_at: string;
  users: {
    total: number;
    onboarded: number;
    new_1d: number;
    new_7d: number;
    new_30d: number;
    android: number;
    web: number;
  };
  active: { dau: number; wau: number; mau: number; engaged_7d: number };
  push: { subscriptions: number; users: number };
  supporters: { count: number; unlinked: number; total_amount: number };
  ai: { messages_today: number; users_today: number; capped_today: number };
  feedback: { unresolved: number; bugs: number };
  sms: { txns_total: number; users: number; txns_7d: number };
  installs: {
    day?: string;
    active_devices?: number | null;
    total_users?: number | null;
    daily_installs?: number | null;
    daily_uninstalls?: number | null;
    synced_at?: string;
  };
  landing: { views_7d: number; play_clicks_7d: number };
}

export interface DailyPoint {
  day: string;
  signups: number;
  active_users: number;
  engaged_users: number;
  ai_messages: number;
  sms_txns: number;
  play_clicks: number;
  installs: number;
  uninstalls: number;
}

export interface AdminUserRow {
  id: string;
  email: string;
  full_name: string;
  is_onboarded: boolean;
  is_supporter: boolean;
  last_app_mode: string | null;
  currency: string;
  created_at: string;
  last_seen_at: string | null;
}

export interface AdminUserDetail {
  profile: Record<string, unknown> | null;
  counts: Record<string, number>;
  ai_usage_7d: Array<{ day: string; count: number }>;
  supporter: Record<string, unknown> | null;
  feedback: Array<{
    id: string;
    kind: string;
    message: string;
    app_version: string | null;
    platform: string | null;
    created_at: string;
    resolved_at: string | null;
  }>;
}

export interface FeatureUsage {
  sms_users: number;
  sms_categorized: number;
  sms_pending: number;
  merchant_rules: number;
  rule_applications: number;
  templates: number;
  goals: number;
  goals_achieved: number;
  debts: number;
  reports: number;
  push_optin_pct: number;
  by_currency: Record<string, number>;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
function rpc(name: string, args?: Record<string, unknown>) {
  const client = createServiceClient() as any;
  return args ? client.rpc(name, args) : client.rpc(name);
}

export async function getOverview(): Promise<AdminOverview> {
  const { data, error } = await rpc("admin_overview");
  if (error) throw new Error(`admin_overview: ${error.message}`);
  return data as AdminOverview;
}

export async function getDailySeries(days = 30): Promise<DailyPoint[]> {
  const { data, error } = await rpc("admin_daily_series", { p_days: days });
  if (error) throw new Error(`admin_daily_series: ${error.message}`);
  return (data ?? []) as DailyPoint[];
}

/** Columns the admin user table may be ordered by (mirrors the SQL whitelist). */
export const ADMIN_USER_SORTS = [
  "email",
  "full_name",
  "created_at",
  "last_seen_at",
  "last_app_mode",
  "is_supporter",
  "is_onboarded",
  "currency",
] as const;
export type AdminUserSort = (typeof ADMIN_USER_SORTS)[number];
export type SortDir = "asc" | "desc";

export interface AdminUserPage {
  rows: AdminUserRow[];
  /** Total matching the query, ignoring limit/offset - drives the pager. */
  total: number;
}

export async function searchUsers(
  q: string,
  opts: { limit?: number; offset?: number; sort?: AdminUserSort; dir?: SortDir } = {},
): Promise<AdminUserPage> {
  const { limit = 30, offset = 0, sort = "created_at", dir = "desc" } = opts;
  const { data, error } = await rpc("admin_user_search", {
    p_q: q,
    p_limit: limit,
    p_offset: offset,
    p_sort: sort,
    p_dir: dir,
  });
  if (error) throw new Error(`admin_user_search: ${error.message}`);
  const payload = (data ?? {}) as { rows?: AdminUserRow[]; total?: number };
  return { rows: payload.rows ?? [], total: Number(payload.total ?? 0) };
}

export async function getUserDetail(userId: string): Promise<AdminUserDetail> {
  const { data, error } = await rpc("admin_user_detail", { p_user: userId });
  if (error) throw new Error(`admin_user_detail: ${error.message}`);
  return data as AdminUserDetail;
}

export interface PushReach {
  web_subscriptions: number;
  web_users: number;
  fcm_tokens: number;
  fcm_users: number;
}

/** Web-push vs FCM reach. Two transports; neither alone covers everyone. */
export async function getPushReach(): Promise<PushReach> {
  const { data, error } = await rpc("admin_push_reach");
  if (error) throw new Error(`admin_push_reach: ${error.message}`);
  return data as PushReach;
}

export async function getFeatureUsage(): Promise<FeatureUsage> {
  const { data, error } = await rpc("admin_feature_usage");
  if (error) throw new Error(`admin_feature_usage: ${error.message}`);
  return data as FeatureUsage;
}

/* ── Plain table reads (no aggregation needed) ───────────────────────────── */

export interface FeedbackRow {
  id: string;
  user_id: string;
  kind: "bug" | "feature" | "feedback";
  message: string;
  app_version: string | null;
  platform: string | null;
  created_at: string;
  resolved_at: string | null;
}

export async function listFeedback(includeResolved = false): Promise<FeedbackRow[]> {
  const client = createServiceClient();
  let q = client
    .from("feedback")
    .select("id, user_id, kind, message, app_version, platform, created_at, resolved_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (!includeResolved) q = q.is("resolved_at", null);
  const { data, error } = await q;
  if (error) throw new Error(`listFeedback: ${error.message}`);
  return (data ?? []) as FeedbackRow[];
}

export interface WaitlistRow {
  email: string;
  preference: string;
  source: string | null;
  platform: string | null;
  created_at: string;
}

export interface WaitlistSummary {
  total: number;
  native: number;
  web: number;
  either: number;
  new_7d: number;
  rows: WaitlistRow[];
}

/**
 * iOS waitlist (landing → app/api/waitlist). Counts are exact head queries so
 * the native/web split stays right past the row cap; `rows` is newest first.
 * Pass `limit: null` for the full list (CSV export).
 */
export async function listWaitlist({ limit = 500 }: { limit?: number | null } = {}): Promise<WaitlistSummary> {
  const client = createServiceClient();
  const head = () => client.from("ios_waitlist").select("id", { count: "exact", head: true });
  const weekAgo = new Date(Date.now() - 7 * 86_400_000).toISOString();

  let rowsQuery = client
    .from("ios_waitlist")
    .select("email, preference, source, platform, created_at")
    .order("created_at", { ascending: false });
  if (limit !== null) rowsQuery = rowsQuery.limit(limit);

  const [all, native, web, either, recent, rows] = await Promise.all([
    head(),
    head().eq("preference", "native"),
    head().eq("preference", "web"),
    head().eq("preference", "either"),
    head().gte("created_at", weekAgo),
    rowsQuery,
  ]);
  const error = all.error ?? native.error ?? web.error ?? either.error ?? recent.error ?? rows.error;
  if (error) throw new Error(`listWaitlist: ${error.message}`);

  return {
    total: all.count ?? 0,
    native: native.count ?? 0,
    web: web.count ?? 0,
    either: either.count ?? 0,
    new_7d: recent.count ?? 0,
    rows: (rows.data ?? []) as WaitlistRow[],
  };
}

export interface AppConfigRow {
  min_android_version_code: number;
  update_message: string | null;
  flags: Record<string, unknown>;
}

export async function getAppConfig(): Promise<AppConfigRow> {
  const client = createServiceClient();
  const { data, error } = await client
    .from("app_config")
    .select("min_android_version_code, update_message, flags")
    .eq("id", 1)
    .single();
  if (error) throw new Error(`getAppConfig: ${error.message}`);
  return {
    min_android_version_code: data.min_android_version_code ?? 0,
    update_message: data.update_message ?? null,
    flags: (data.flags ?? {}) as Record<string, unknown>,
  };
}

export interface CampaignRow {
  id: string;
  title: string;
  body: string;
  url: string | null;
  segment: string;
  sent_count: number;
  failed_count: number;
  created_at: string;
}

export async function listCampaigns(): Promise<CampaignRow[]> {
  const client = createServiceClient();
  const { data, error } = await client
    .from("push_campaigns")
    .select("id, title, body, url, segment, sent_count, failed_count, created_at")
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) throw new Error(`listCampaigns: ${error.message}`);
  return (data ?? []) as CampaignRow[];
}

export interface InstallRow {
  day: string;
  daily_device_installs: number | null;
  daily_device_uninstalls: number | null;
  active_device_installs: number | null;
  total_user_installs: number | null;
  synced_at: string;
}

export async function listInstalls(days = 90): Promise<InstallRow[]> {
  const client = createServiceClient();
  const since = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
  const { data, error } = await client
    .from("play_install_stats")
    .select(
      "day, daily_device_installs, daily_device_uninstalls, active_device_installs, total_user_installs, synced_at",
    )
    .gte("day", since)
    .order("day", { ascending: true });
  if (error) throw new Error(`listInstalls: ${error.message}`);
  return (data ?? []) as InstallRow[];
}

/* ── AI Premium ──────────────────────────────────────────────────────────── */

export interface AiCostDay {
  day: string;
  feature: string;
  model: string;
  requests: number;
  input_tokens: number;
  output_tokens: number;
  cache_read_tokens: number;
  cache_write_tokens: number;
  audio_seconds: number;
}

export interface UserAi {
  premium: boolean;
  grantedAt: string | null;
  grantedBy: string | null;
  note: string | null;
  trials: { feature: string; used: number }[];
  cost30d: AiCostDay[];
}

/** One account's Premium state, free tries used and last 30 days of AI cost. */
export async function getUserAi(userId: string): Promise<UserAi> {
  await requireAdmin();
  const service = createServiceClient();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const [ent, trials, cost] = await Promise.all([
    service.from("ai_entitlements").select("premium, granted_at, granted_by, note").eq("user_id", userId).maybeSingle(),
    service.from("ai_trials").select("feature, used").eq("user_id", userId),
    service
      .from("ai_cost_log")
      .select("day, feature, model, requests, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, audio_seconds")
      .eq("user_id", userId)
      .gte("day", since)
      .order("day", { ascending: false }),
  ]);
  return {
    premium: !!ent.data?.premium,
    grantedAt: ent.data?.granted_at ?? null,
    grantedBy: ent.data?.granted_by ?? null,
    note: ent.data?.note ?? null,
    trials: (trials.data ?? []).map((t) => ({ feature: t.feature, used: t.used })),
    cost30d: (cost.data ?? []) as AiCostDay[],
  };
}

/** Premium account count and every cost-log row of the last 30 days (summed by the page). */
export async function getAiSummary(): Promise<{ premiumAccounts: number; cost30d: AiCostDay[] }> {
  await requireAdmin();
  const service = createServiceClient();
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10);
  const [premium, cost] = await Promise.all([
    service.from("ai_entitlements").select("user_id", { count: "exact", head: true }).eq("premium", true),
    service
      .from("ai_cost_log")
      .select("day, feature, model, requests, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, audio_seconds")
      .gte("day", since)
      .limit(10_000),
  ]);
  return { premiumAccounts: premium.count ?? 0, cost30d: (cost.data ?? []) as AiCostDay[] };
}

export interface FoundingMemberRow {
  user_id: string;
  email: string;
  /** "app": claimed the spot in the app. "kofi": back-filled Ko-fi donor. */
  source: "app" | "kofi";
  platform: string | null;
  claimed_at: string;
  /**
   * The Premium subscription, or null when never bought. A founding member is
   * only ever shown the founder placement, so a subscription here was bought
   * through the founder offer (the offer id itself is not stored).
   */
  subscription: {
    plan: string;
    started_at: string;
    expires_at: string;
    will_renew: boolean;
    sandbox: boolean;
    active: boolean;
  } | null;
  /** Credit packs bought (refunded ones left out). */
  packs: number;
}

export interface FoundingMembersSummary {
  total: number;
  claimed_in_app: number;
  bought: number;
  active: number;
  rows: FoundingMemberRow[];
}

/**
 * The founding-member ledger joined with what each member bought. Both billing
 * tables are read whole (they only hold paying accounts) and matched here, so
 * a long member list never turns into an oversized `in (...)` filter.
 */
export async function listFoundingMembers(): Promise<FoundingMembersSummary> {
  await requireAdmin();
  const client = createServiceClient();
  const [members, subs, packs] = await Promise.all([
    client
      .from("founding_members")
      .select("user_id, email, source, platform, claimed_at")
      .order("claimed_at", { ascending: false }),
    client.from("premium_subscriptions").select("user_id, plan, started_at, expires_at, will_renew, sandbox"),
    (client as any).from("credit_packs").select("user_id").is("refunded_at", null).neq("product_id", "admin_grant"),
  ]);
  const error = members.error ?? subs.error ?? packs.error;
  if (error) throw new Error(`listFoundingMembers: ${error.message}`);

  const now = Date.now();
  const subBy = new Map((subs.data ?? []).map((s) => [s.user_id, s]));
  const packsBy = new Map<string, number>();
  for (const p of (packs.data ?? []) as { user_id: string }[]) {
    packsBy.set(p.user_id, (packsBy.get(p.user_id) ?? 0) + 1);
  }

  const rows: FoundingMemberRow[] = (members.data ?? []).map((m) => {
    const s = subBy.get(m.user_id);
    return {
      ...m,
      subscription: s
        ? {
            plan: s.plan,
            started_at: s.started_at,
            expires_at: s.expires_at,
            will_renew: s.will_renew,
            sandbox: s.sandbox,
            active: Date.parse(s.expires_at) > now,
          }
        : null,
      packs: packsBy.get(m.user_id) ?? 0,
    };
  });

  return {
    total: rows.length,
    claimed_in_app: rows.filter((r) => r.source === "app").length,
    bought: rows.filter((r) => r.subscription && !r.subscription.sandbox).length,
    active: rows.filter((r) => r.subscription?.active && !r.subscription.sandbox).length,
    rows,
  };
}

/* ── Subscriptions ───────────────────────────────────────────────────────── */

/** Product id of credits an admin added by hand (never a Play purchase). */
export const ADMIN_CREDIT_PRODUCT = "admin_grant";

export type SubscriptionStatus = "active" | "cancelling" | "ended";

export interface SubscriptionRow {
  user_id: string;
  email: string | null;
  plan: string;
  store: string;
  started_at: string;
  expires_at: string;
  will_renew: boolean;
  /** A Play license-tester purchase: free, and never counted as paid. */
  sandbox: boolean;
  updated_at: string;
  status: SubscriptionStatus;
  /** Credit packs bought on Play (refunded ones and admin credits left out). */
  packs: number;
  /** Pack credits left (bought or added by an admin). */
  pack_balance: number;
}

export interface PremiumGrantRow {
  user_id: string;
  email: string | null;
  granted_at: string | null;
  granted_by: string | null;
  note: string | null;
}

export interface SubscriptionsSummary {
  /** Real (not test) subscriptions that are on now. */
  paid: number;
  monthly: number;
  yearly: number;
  /** On now, but will not renew. */
  cancelling: number;
  /** Real subscriptions that have ended. */
  ended: number;
  /** Test purchases, on or not. */
  test: number;
  /** Accounts an admin made Premium by hand. */
  granted: number;
  /** Credit packs bought on Play, test ones left out. */
  packsSold: number;
  rows: SubscriptionRow[];
  grants: PremiumGrantRow[];
}

function statusOf(s: { expires_at: string; will_renew: boolean; sandbox: boolean }, now: number): SubscriptionStatus {
  if (!subscriptionActive({ plan: "", started_at: "", ...s }, now)) return "ended";
  return s.will_renew ? "active" : "cancelling";
}

async function emailsFor(ids: string[]): Promise<Map<string, string>> {
  const client = createServiceClient();
  const out = new Map<string, string>();
  // Chunked so a long list never becomes an oversized `in (...)` URL.
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await client.from("profiles").select("id, email").in("id", ids.slice(i, i + 100));
    if (error) throw new Error(`emailsFor: ${error.message}`);
    for (const p of data ?? []) if (p.email) out.set(p.id, p.email);
  }
  return out;
}

/**
 * Every Play subscription and every admin grant, with the counts the overview
 * shows. The billing tables only hold paying accounts, so they are read whole.
 */
export async function listSubscriptions(): Promise<SubscriptionsSummary> {
  await requireAdmin();
  const client = createServiceClient();
  const [subs, packs, accounts, grants] = await Promise.all([
    client
      .from("premium_subscriptions")
      .select("user_id, plan, store, started_at, expires_at, will_renew, sandbox, updated_at")
      .order("started_at", { ascending: false }),
    (client as any)
      .from("credit_packs")
      .select("user_id, sandbox")
      .is("refunded_at", null)
      .neq("product_id", ADMIN_CREDIT_PRODUCT),
    client.from("credit_accounts").select("user_id, pack_balance").gt("pack_balance", 0),
    client
      .from("ai_entitlements")
      .select("user_id, granted_at, granted_by, note")
      .eq("premium", true)
      .order("granted_at", { ascending: false }),
  ]);
  const error = subs.error ?? packs.error ?? accounts.error ?? grants.error;
  if (error) throw new Error(`listSubscriptions: ${error.message}`);

  const packRows = (packs.data ?? []) as { user_id: string; sandbox: boolean }[];
  const packsBy = new Map<string, number>();
  for (const p of packRows) packsBy.set(p.user_id, (packsBy.get(p.user_id) ?? 0) + 1);
  const balanceBy = new Map((accounts.data ?? []).map((a) => [a.user_id, a.pack_balance]));

  const emails = await emailsFor([
    ...new Set([...(subs.data ?? []).map((s) => s.user_id), ...(grants.data ?? []).map((g) => g.user_id)]),
  ]);

  const now = Date.now();
  const rows: SubscriptionRow[] = (subs.data ?? []).map((s) => ({
    ...s,
    email: emails.get(s.user_id) ?? null,
    status: statusOf(s, now),
    packs: packsBy.get(s.user_id) ?? 0,
    pack_balance: balanceBy.get(s.user_id) ?? 0,
  }));

  const real = rows.filter((r) => !r.sandbox);
  const on = real.filter((r) => r.status !== "ended");
  return {
    paid: on.length,
    monthly: on.filter((r) => r.plan === "monthly").length,
    yearly: on.filter((r) => r.plan === "yearly").length,
    cancelling: on.filter((r) => r.status === "cancelling").length,
    ended: real.length - on.length,
    test: rows.length - real.length,
    granted: (grants.data ?? []).length,
    packsSold: packRows.filter((p) => !p.sandbox).length,
    rows,
    grants: (grants.data ?? []).map((g) => ({ ...g, email: emails.get(g.user_id) ?? null })),
  };
}

export interface UserSubscription {
  subscription: (Omit<SubscriptionRow, "email" | "packs" | "pack_balance" | "user_id">) | null;
  /** Pack credits left. */
  packBalance: number;
  /** Included credits used in the stored credit month and day. */
  periodUsed: number;
  dayUsed: number;
}

/** One account's Play subscription and credit counters. */
export async function getUserSubscription(userId: string): Promise<UserSubscription> {
  await requireAdmin();
  const client = createServiceClient();
  const [sub, account] = await Promise.all([
    client
      .from("premium_subscriptions")
      .select("plan, store, started_at, expires_at, will_renew, sandbox, updated_at")
      .eq("user_id", userId)
      .maybeSingle(),
    client.from("credit_accounts").select("pack_balance, period_used, day_used").eq("user_id", userId).maybeSingle(),
  ]);
  const error = sub.error ?? account.error;
  if (error) throw new Error(`getUserSubscription: ${error.message}`);
  return {
    subscription: sub.data ? { ...sub.data, status: statusOf(sub.data, Date.now()) } : null,
    packBalance: account.data?.pack_balance ?? 0,
    periodUsed: account.data?.period_used ?? 0,
    dayUsed: account.data?.day_used ?? 0,
  };
}
