/**
 * Run an async job one at a time; values pushed while it runs collapse into
 * the latest one, which runs next. Voice log uses it so each spoken pause does
 * not fire its own parse (each costs a model call and one of the session's
 * parses): the newest transcript always contains the earlier ones.
 */
export function createCoalescer<T>(run: (value: T) => Promise<void>): (value: T) => void {
  let busy = false;
  let pending: { value: T } | null = null;

  const next = async (value: T) => {
    busy = true;
    try {
      await run(value);
    } catch {
      /* the job reports its own errors */
    }
    busy = false;
    if (pending) {
      const { value: latest } = pending;
      pending = null;
      void next(latest);
    }
  };

  return (value: T) => {
    if (busy) pending = { value };
    else void next(value);
  };
}
