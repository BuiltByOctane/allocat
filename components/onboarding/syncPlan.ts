/**
 * After onboarding saves the plan: pull it onto the device and warm the
 * screens' queries, then mark every cached answer stale. Onboarding cached
 * Home's data on entry, before the budget existed; without the final refresh a
 * slow pull left Home showing "no budget" until some later sync.
 * Never throws; "timeout" means the pull is still running in the background.
 */
export async function syncPlanToDevice(deps: {
  pull: () => Promise<void>;
  prefetch: () => Promise<void>;
  refreshAll: () => Promise<void>;
  timeoutMs: number;
}): Promise<"ready" | "timeout"> {
  const work = (async () => {
    try {
      await deps.pull();
      await deps.prefetch();
    } catch {
      /* the background sync retries; the refresh below re-reads whatever landed */
    }
    return "ready" as const;
  })();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), deps.timeoutMs);
  });
  const result = await Promise.race([work, timeout]);
  clearTimeout(timer);
  try {
    await deps.refreshAll();
  } catch {
    /* nothing cached to refresh */
  }
  return result;
}
