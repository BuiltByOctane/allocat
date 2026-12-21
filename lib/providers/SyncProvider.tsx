"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Capacitor } from "@capacitor/core";
import type { PluginListenerHandle } from "@capacitor/core";
import { useQueryClient } from "@tanstack/react-query";
import { SyncEngine } from "@/lib/sync/SyncEngine";
import {
  hydrateAllTables,
  refreshTables,
  canHydrateFromCache,
  isReconcileStale,
  clearWatermarks,
} from "@/lib/db/hydrate";
import { prefetchAllQueries } from "@/lib/db/prefetch";
import { refreshAfterFirstPull } from "./coldStart";
import { CURRENT_PERIOD_KEY } from "@/lib/hooks/useCurrentPeriod";
import { installRandomUUIDPolyfill } from "@/lib/utils/uuid";
import type { SyncQueueItem } from "@/lib/db";

// Insecure-origin WebView (http LAN URL) lacks crypto.randomUUID - patch it
// before any mutation hook runs.
installRandomUUIDPolyfill();

type RefreshTable = Parameters<typeof refreshTables>[0][number];

interface SyncContextValue {
  pendingCount: number;
  isOnline: boolean;
  isHydrated: boolean;
  engine: SyncEngine | null;
}

const SyncContext = createContext<SyncContextValue>({
  pendingCount: 0,
  isOnline: true,
  isHydrated: false,
  engine: null,
});

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const [pendingCount, setPendingCount] = useState(0);
  const [isOnline, setIsOnline] = useState(() =>
    typeof window !== "undefined" ? navigator.onLine : true
  );
  const [isHydrated, setIsHydrated] = useState(false);
  const qc = useQueryClient();

  // Engine is created once - no callbacks yet (registered in the effect below)
  const [engine] = useState(() => new SyncEngine());

  // Re-pull server→IDB when the app returns to the foreground / reconnects.
  // With `staleTime: Infinity` + `refetchOnWindowFocus: false`, cold-launch
  // hydration is otherwise the ONLY server pull, so a backgrounded WebView shows
  // stale data on resume. Throttled so rapid focus flips don't hammer Supabase.
  const lastRefreshRef = useRef(0);
  const refreshFromServer = useCallback(async () => {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    const now = Date.now();
    if (now - lastRefreshRef.current < 20_000) return;
    // A resume within 5 min of the last completed reconcile is a no-op - not
    // even the one-request manifest check.
    if (!(await isReconcileStale())) return;
    lastRefreshRef.current = now;
    // Yield off the interaction path. On a long-background resume the user often
    // taps the bottom nav the instant the app foregrounds; running the heavy
    // 15-table hydrate + a query refetch synchronously here starves the
    // low-priority router transition that drives the native pager, so the page
    // slide stalls for seconds even though the nav pill (optimistic state) moves.
    // Deferring to idle lets the pending navigation commit first.
    const runRefresh = async () => {
      try {
        await hydrateAllTables();
        // Lazy invalidate (not refetchQueries): mark stale and let queries
        // refetch as they're observed, instead of a synchronous re-render storm
        // across every mounted tab pane.
        await qc.invalidateQueries({ type: "active" });
      } catch (err) {
        console.warn("[SyncProvider] Foreground refresh failed:", err);
      }
    };
    if (typeof requestIdleCallback === "function") {
      requestIdleCallback(() => void runRefresh(), { timeout: 2000 });
    } else {
      setTimeout(() => void runRefresh(), 0);
    }
  }, [qc]);

  // Coalesce the heavy post-sync refresh. Under the concurrent drain many items
  // finish near-together; firing refreshTables + refetch per item would pull
  // the same tables dozens of times. Accumulate the union of tables/keys and flush
  // ONCE when the queue comes to rest (engine `onDrainEnd`) - a backlog of 40 SMS
  // used to re-pull budget_items/assets/debts on every wave. Outside a drain (an
  // isolated mutation) the ~150ms timer below still applies.
  // The cheap per-item invalidateQueries stay inline.
  const forcedTablesRef = useRef<Set<RefreshTable>>(new Set());
  const refetchKeysRef = useRef<Set<string>>(new Set());
  const flushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flushForcedRefresh = useCallback(async () => {
    const tables = [...forcedTablesRef.current];
    forcedTablesRef.current.clear();
    const keys = [...refetchKeysRef.current];
    refetchKeysRef.current.clear();
    if (tables.length > 0) {
      try {
        await refreshTables(tables);
      } catch (err) {
        console.warn("[SyncEngine] Coalesced post-sync refresh failed:", err);
      }
    }
    for (const k of keys) qc.refetchQueries({ queryKey: [k], type: "all" });
  }, [qc]);

  const scheduleForcedRefresh = useCallback(
    (tables: RefreshTable[], keys: string[]) => {
      tables.forEach((t) => forcedTablesRef.current.add(t));
      keys.forEach((k) => refetchKeysRef.current.add(k));
      // Mid-drain: just accumulate. onDrainEnd flushes the union once, so a long
      // backlog costs one refresh instead of one per wave.
      if (engine.isDraining) return;
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
      flushTimerRef.current = setTimeout(() => {
        flushTimerRef.current = null;
        void flushForcedRefresh();
      }, 150);
    },
    [flushForcedRefresh, engine]
  );

  // Queue at rest → run the accumulated refresh now (nothing else will).
  const handleDrainEnd = useCallback(() => {
    if (flushTimerRef.current) {
      clearTimeout(flushTimerRef.current);
      flushTimerRef.current = null;
    }
    if (
      forcedTablesRef.current.size === 0 &&
      refetchKeysRef.current.size === 0
    ) {
      return;
    }
    void flushForcedRefresh();
  }, [flushForcedRefresh]);

  // Clear a pending flush on unmount.
  useEffect(
    () => () => {
      if (flushTimerRef.current) clearTimeout(flushTimerRef.current);
    },
    []
  );

  const handleSynced = useCallback(
    (item: SyncQueueItem) => {
      // After a successful sync, real IDs replace temp ones in IDB. Invalidate
      // the queries that read affected tables so UI links pick up real IDs.
      if (
        item.table === "budgets" ||
        item.table === "categories" ||
        item.table === "budget_items"
      ) {
        qc.invalidateQueries({ queryKey: ["budget"] });
        qc.invalidateQueries({ queryKey: ["categoryData"] });
        // Category-detail item list is keyed separately - a temp→real INSERT swap
        // must refresh it too or the row lingers under its temp id.
        qc.invalidateQueries({ queryKey: ["categoryItems"] });
        qc.invalidateQueries({ queryKey: ["dashboard"] });
      }
      if (
        item.table === "assets" ||
        item.table === "asset_categories" ||
        item.table === "asset_value_history"
      ) {
        qc.invalidateQueries({ queryKey: ["net-worth"] });
        qc.invalidateQueries({ queryKey: ["goals"] });
        qc.invalidateQueries({ queryKey: ["dashboard"] });
      }
      if (item.table === "debts") {
        qc.invalidateQueries({ queryKey: ["debt"] });
        qc.invalidateQueries({ queryKey: ["dashboard"] });
      }
      // A synced budgets INSERT swaps its temp id for the real one in IDB; the
      // cached current period still carries the temp `budgetId`.
      if (item.table === "budgets") {
        qc.invalidateQueries({ queryKey: CURRENT_PERIOD_KEY });
      }

      // CARRY_SETUP back-stamps durable identity onto the SOURCE month's budget
      // and items server-side (identity minted for manual budgets) - pull
      // both tables so SMS rule resolution sees the stamped identity without
      // waiting for the next full hydrate.
      if (item.table === "budgets" && item.operation === "CARRY_SETUP") {
        scheduleForcedRefresh(["budgets", "budget_items"], ["budget"]);
      }

      // UNDO_CARRY deletes the carried rows server-side. A full reload between
      // the local undo and this sync re-hydrates the still-live server rows
      // into IDB - force-refresh with delete reconciliation so they're removed
      // again once the server confirms the undo.
      if (item.table === "budgets" && item.operation === "UNDO_CARRY") {
        scheduleForcedRefresh(["budgets", "categories", "budget_items"], ["budget"]);
      }

      // Server-side cascade can mutate other tables. Pull fresh state for
      // those so IDB matches the server before any subsequent read.
      if (
        item.table === "budget_items" &&
        (item.operation === "UPDATE" || item.operation === "PAYMENT")
      ) {
        // UPDATE and PAYMENT (quick-spend) can both cascade server-side into a
        // linked asset/debt - pull fresh state so IDB matches.
        scheduleForcedRefresh(
          ["assets", "asset_value_history", "debts"],
          ["net-worth", "goals", "debt", "asset-history", "dashboard"]
        );
      }
      // SMS ingest / categorize logs a spend server-side (quickLogSpend cascade)
      // → pull fresh budget state so IDB matches the server.
      if (item.table === "sms_transactions") {
        qc.invalidateQueries({ queryKey: ["sms-transactions"] });
        if (
          item.operation === "INSERT" ||
          item.operation === "CATEGORIZE" ||
          item.operation === "SPLIT"
        ) {
          scheduleForcedRefresh(
            ["budget_items", "assets", "debts"],
            ["budget", "dashboard", "sms-transactions"]
          );
        }
      }
      if (item.table === "assets" && item.operation === "ACHIEVE") {
        scheduleForcedRefresh(
          ["assets", "budget_items", "net_worth_snapshots"],
          ["net-worth", "goals", "budget", "dashboard"]
        );
      }
    },
    [qc, scheduleForcedRefresh]
  );

  const handleRollback = useCallback(
    (item: SyncQueueItem, error: string) => {
      if (
        item.table === "budget_items" ||
        item.table === "categories" ||
        item.table === "budgets"
      ) {
        qc.invalidateQueries({ queryKey: ["budget"] });
        qc.invalidateQueries({ queryKey: ["categoryData"] });
      }
      if (item.table === "budgets") {
        qc.invalidateQueries({ queryKey: ["dashboard"] });
      }
      if (item.table === "assets" || item.table === "debts") {
        qc.invalidateQueries({ queryKey: ["net-worth"] });
        qc.invalidateQueries({ queryKey: ["goals"] });
        qc.invalidateQueries({ queryKey: ["dashboard"] });
      }
      if (item.table === "debts") {
        qc.invalidateQueries({ queryKey: ["debt"] });
      }
      // A failed SMS op (e.g. a SPLIT whose source is no longer pending) leaves
      // optimistic budget bumps and source-row edits behind - pull server truth.
      // The rejection changed no server row, so a delta pull would miss them:
      // drop the watermarks first so the refresh is a full pull.
      if (item.table === "sms_transactions") {
        const tables: RefreshTable[] = [
          "sms_transactions",
          "budget_items",
          "assets",
          "debts",
        ];
        void clearWatermarks(tables)
          .catch((err) =>
            console.warn("[SyncEngine] Clearing watermarks failed:", err)
          )
          .then(() =>
            scheduleForcedRefresh(tables, [
              "sms-transactions",
              "budget",
              "dashboard",
            ])
          );
      }
      // TODO: surface a toast with `error`
      console.error("[SyncEngine] Permanent failure, rolled back", {
        table: item.table,
        operation: item.operation,
        error,
      });
    },
    [qc, scheduleForcedRefresh]
  );

  // Register callbacks in an effect (safe - never during render)
  useEffect(() => {
    engine.setCallbacks({
      onPendingChange: setPendingCount,
      onRollback: handleRollback,
      onSynced: handleSynced,
      onDrainEnd: handleDrainEnd,
    });
    return () => engine.setCallbacks({});
  }, [engine, setPendingCount, handleRollback, handleSynced, handleDrainEnd]);

  useEffect(() => {
    let mounted = true;

    // Bring the engine + UI online. `prefetch` warms the React Query cache from
    // IDB (a no-skeleton optimization, not a correctness gate) - it ran on the
    // WebView main thread and once froze the first-run modals, so it's never
    // awaited here.
    const goLive = async () => {
      setIsHydrated(true);
      engine.start();
      void prefetchAllQueries(qc).catch(() => {});
      const count = await engine.getPendingCount();
      if (mounted) setPendingCount(count);
    };

    (async () => {
      // Fast path: this user's data is already in IDB. Render from it
      // IMMEDIATELY (no network gate on first paint) and reconcile with the
      // server in the background (one manifest request; only changed tables
      // are pulled). hydrateAllTables wipes first if the user differs.
      if (await canHydrateFromCache()) {
        if (!mounted) return;
        await goLive();
        void hydrateAllTables()
          // goLive's prefetch cached every screen from the pre-pull IDB (a new
          // budget from onboarding may still be arriving): mark it all stale.
          // Visible screens re-read now, hidden tabs when they are shown.
          .then(() => refreshAfterFirstPull(qc))
          .catch((err) =>
            console.warn("[SyncProvider] Background hydration failed:", err)
          );
        return;
      }

      // Cold path (first-ever launch / fresh signup / different user / empty
      // cache): there's nothing to show, so pull before marking hydrated.
      try {
        await hydrateAllTables();
        if (!mounted) return;
        // Screens that mounted during the pull cached the empty database.
        await refreshAfterFirstPull(qc);
        await goLive();
      } catch (err) {
        console.warn("[SyncProvider] Hydration failed (offline?):", err);
        if (!mounted) return;
        setIsHydrated(true);
        engine.start();
      }
    })();

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      mounted = false;
      engine.stop();
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [engine]);

  // Foreground / reconnect / native-resume → re-pull server state into IDB.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void refreshFromServer();
    };
    const onOnline = () => void refreshFromServer();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);

    let resumeHandle: PluginListenerHandle | undefined;
    if (Capacitor.isNativePlatform()) {
      void import("@capacitor/app")
        .then(({ App }) => App.addListener("resume", () => void refreshFromServer()))
        .then((handle) => {
          resumeHandle = handle;
        })
        .catch(() => {});
    }

    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      void resumeHandle?.remove();
    };
  }, [refreshFromServer]);

  // Stamp `profiles.last_seen_at` + `last_app_mode` at most once per UTC day.
  // `activity_logs` only records mutations, so without this a user who opens the
  // app daily just to read their budget is invisible in the admin portal's
  // DAU/WAU numbers. The day key is written only on success, so an offline
  // launch retries later.
  //
  // This is also the ONLY place the platform gets recorded: the native shell is
  // a Capacitor WebView of this same app, so login and the OAuth callback run
  // identical server code on both platforms and cannot tell them apart. Only the
  // client knows, via Capacitor.isNativePlatform().
  useEffect(() => {
    const KEY = "allocat-last-seen-day";
    const today = new Date().toISOString().slice(0, 10);
    try {
      if (localStorage.getItem(KEY) === today) return;
    } catch {
      return;
    }
    const mode = Capacitor.isNativePlatform() ? "android" : "web";
    void import("@/lib/actions/profile")
      .then(({ touchLastSeen }) => touchLastSeen(mode))
      .then((res) => {
        if (res?.error) return;
        try {
          localStorage.setItem(KEY, today);
        } catch {}
      })
      .catch(() => {});
  }, []);

  return (
    <SyncContext.Provider value={{ pendingCount, isOnline, isHydrated, engine }}>
      {children}
    </SyncContext.Provider>
  );
}

export function useSyncContext() {
  return useContext(SyncContext);
}
