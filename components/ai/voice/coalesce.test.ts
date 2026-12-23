import { describe, expect, it } from "vitest";
import { createCoalescer } from "./coalesce";

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => (resolve = r));
  return { promise, resolve };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe("createCoalescer", () => {
  it("runs one at a time and only the latest value queued while busy", async () => {
    const calls: string[] = [];
    const gates: ReturnType<typeof deferred>[] = [];
    const push = createCoalescer<string>((v) => {
      calls.push(v);
      const d = deferred();
      gates.push(d);
      return d.promise;
    });
    push("a");
    push("b");
    push("c");
    expect(calls).toEqual(["a"]);
    gates[0].resolve();
    await tick();
    expect(calls).toEqual(["a", "c"]);
    gates[1].resolve();
    await tick();
    expect(calls).toEqual(["a", "c"]);
  });

  it("keeps going after a failed run", async () => {
    const calls: string[] = [];
    let first = true;
    const push = createCoalescer<string>(async (v) => {
      calls.push(v);
      if (first) {
        first = false;
        await tick();
        throw new Error("boom");
      }
    });
    push("a");
    push("b");
    await tick();
    await tick();
    expect(calls).toEqual(["a", "b"]);
  });
});
