import { describe, expect, it } from "vitest";
import { billRowsReducer, stateOf, type BillRowsState } from "./billRows";

const empty: BillRowsState = {};

describe("billRowsReducer", () => {
  it("starts idle", () => {
    expect(stateOf(empty, "c:g")).toEqual({ state: "idle", txnIds: [], smsIds: [], createCategoryId: null, createdItemId: null });
  });

  it("goes pending only from idle", () => {
    const s1 = billRowsReducer(empty, { type: "pending", key: "c:g" });
    expect(stateOf(s1, "c:g").state).toBe("pending");
    const s2 = billRowsReducer(s1, { type: "pending", key: "c:g" });
    expect(s2).toBe(s1);
    const s3 = billRowsReducer(billRowsReducer(s1, { type: "allocated", key: "c:g", txnIds: ["t"], smsIds: [] }), {
      type: "pending",
      key: "c:g",
    });
    expect(stateOf(s3, "c:g").state).toBe("allocated");
  });

  it("stores the written ids when allocated", () => {
    const s = billRowsReducer(billRowsReducer(empty, { type: "pending", key: "k" }), {
      type: "allocated",
      key: "k",
      txnIds: ["t1", "t2"],
      smsIds: ["s1"],
    });
    expect(stateOf(s, "k")).toMatchObject({ state: "allocated", txnIds: ["t1", "t2"], smsIds: ["s1"] });
  });

  it("returns to idle on failure and on undo, clearing ids", () => {
    const pending = billRowsReducer(empty, { type: "pending", key: "k" });
    expect(stateOf(billRowsReducer(pending, { type: "failed", key: "k" }), "k").state).toBe("idle");
    const allocated = billRowsReducer(pending, { type: "allocated", key: "k", txnIds: ["t"], smsIds: [] });
    const undone = billRowsReducer(allocated, { type: "undone", key: "k" });
    expect(stateOf(undone, "k")).toMatchObject({ state: "idle", txnIds: [], smsIds: [] });
  });

  it("keeps the state when a category is chosen", () => {
    const pending = billRowsReducer(empty, { type: "pending", key: "k" });
    const s = billRowsReducer(pending, { type: "category", key: "k", categoryId: "cat1" });
    expect(stateOf(s, "k")).toMatchObject({ state: "pending", createCategoryId: "cat1" });
  });

  it("remembers an item it created, even when the spend then fails", () => {
    const s1 = billRowsReducer(billRowsReducer(empty, { type: "pending", key: "k" }), { type: "created", key: "k", itemId: "item9" });
    const s2 = billRowsReducer(s1, { type: "failed", key: "k" });
    expect(stateOf(s2, "k")).toMatchObject({ state: "idle", createdItemId: "item9" });
  });

  it("forgets the new-item choices of an idle row moved to another item", () => {
    const s1 = billRowsReducer(billRowsReducer(empty, { type: "category", key: "k", categoryId: "cat1" }), {
      type: "created",
      key: "k",
      itemId: "item9",
    });
    const s2 = billRowsReducer(s1, { type: "retarget", key: "k" });
    expect(stateOf(s2, "k")).toMatchObject({ state: "idle", createCategoryId: null, createdItemId: null });
  });

  it("never retargets a row that is pending or allocated", () => {
    const pending = billRowsReducer(empty, { type: "pending", key: "k" });
    expect(billRowsReducer(pending, { type: "retarget", key: "k" })).toBe(pending);
    const allocated = billRowsReducer(pending, { type: "allocated", key: "k", txnIds: ["t"], smsIds: [] });
    expect(billRowsReducer(allocated, { type: "retarget", key: "k" })).toBe(allocated);
  });
});
