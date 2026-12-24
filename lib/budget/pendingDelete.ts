/** How long Undo stays available. */
const UNDO_MS = 5000;

/**
 * A delete that waits for its Undo to run out. One at a time: starting another
 * commits the one before it. `flush` commits right away (leaving the screen).
 */
export function createPendingDelete<T>(commit: (item: T) => void, ms = UNDO_MS) {
  let held: { item: T; timer: ReturnType<typeof setTimeout> } | null = null;

  const take = (): { item: T } | null => {
    const taken = held;
    held = null;
    if (taken) clearTimeout(taken.timer);
    return taken;
  };
  const flush = () => {
    const taken = take();
    if (taken) commit(taken.item);
  };

  return {
    start(item: T): void {
      flush();
      held = { item, timer: setTimeout(flush, ms) };
    },
    undo(): T | null {
      return take()?.item ?? null;
    },
    flush,
  };
}
