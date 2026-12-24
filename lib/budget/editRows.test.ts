import { describe, expect, it } from "vitest";
import { nextEditView, type EditSource } from "@/lib/budget/editRows";

const item = (id: string, name: string, planned = 0) => ({ id, name, planned });
const cat = (over: Partial<EditSource<ReturnType<typeof item>>> = {}) => ({
  id: "c1",
  name: "Needs",
  allocated: 0,
  loaded: true,
  items: [item("a", "Rent", 100)],
  ...over,
});

describe("nextEditView", () => {
  it("does not read a saved total as typed before the items have loaded", () => {
    const loading = nextEditView(null, [cat({ allocated: 100, loaded: false, items: [] })]);
    expect(loading.rows[0]).toMatchObject({ ready: false, initial: null });
    const loaded = nextEditView(loading, [cat({ allocated: 100 })]);
    expect(loaded.rows[0]).toMatchObject({ ready: true, initial: null });
  });

  it("decides typed or not once, however the saved total moves later", () => {
    const first = nextEditView(null, [cat({ allocated: 300 })]);
    expect(first.rows[0].initial).toBe(300);
    const later = nextEditView(first, [cat({ allocated: 100 })]);
    expect(later.rows[0].initial).toBe(300);
  });

  it("keeps keys and items while a category reloads under its real id", () => {
    const first = nextEditView(null, [cat({ id: "temp_c", items: [item("temp_a", "Rent", 100)] })]);
    const { key, items } = first.rows[0];
    const gap = nextEditView(first, [cat({ id: "c1", loaded: false, items: [] })]);
    expect(gap.rows[0].key).toBe(key);
    expect(gap.rows[0].ready).toBe(true);
    expect(gap.rows[0].items.map((r) => r.key)).toEqual([items[0].key]);
    const synced = nextEditView(gap, [cat({ id: "c1", items: [item("a", "Rent", 100)] })]);
    expect(synced.rows[0].items).toEqual([{ key: items[0].key, item: item("a", "Rent", 100) }]);
  });

  it("keeps a row in place when its real id sorts elsewhere", () => {
    const first = nextEditView(null, [cat({ items: [item("m", "Rent"), item("temp_1", "Gym")] })]);
    const synced = nextEditView(first, [cat({ items: [item("b", "Gym"), item("m", "Rent"), item("a", "New")] })]);
    expect(synced.rows[0].items.map((r) => r.item.name)).toEqual(["Rent", "Gym", "New"]);
  });

  it("does not mix up same-named new items in two categories", () => {
    const first = nextEditView(null, [
      cat({ id: "c1", items: [item("temp_1", "Gym")] }),
      cat({ id: "c2", name: "Wants", items: [item("temp_2", "Gym")] }),
    ]);
    const synced = nextEditView(first, [
      cat({ id: "c1", items: [item("temp_1", "Gym")] }),
      cat({ id: "c2", name: "Wants", items: [item("z", "Gym")] }),
    ]);
    expect(synced.rows[1].items[0].key).toBe("temp_2");
  });

  it("remembers which categories had no items when they first loaded", () => {
    const loading = nextEditView(null, [cat({ loaded: false, items: [] })]);
    expect(loading.rows[0].startedEmpty).toBe(false);
    const empty = nextEditView(loading, [cat({ items: [] })]);
    expect(empty.rows[0].startedEmpty).toBe(true);
    expect(nextEditView(empty, [cat()]).rows[0].startedEmpty).toBe(true);
    expect(nextEditView(null, [cat()]).rows[0].startedEmpty).toBe(false);
  });
});
