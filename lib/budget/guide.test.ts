import { describe, expect, it } from "vitest";
import { guideFor, guideGroupOf, guideNote, guideNoteText } from "./guide";

const fmt = (n: number) => `₹${n}`;

describe("guideGroupOf", () => {
  it("counts Other as Wants and ignores legacy names", () => {
    expect(guideGroupOf("Needs")).toBe("Needs");
    expect(guideGroupOf("other")).toBe("Wants");
    expect(guideGroupOf("Groceries")).toBeNull();
  });
});

describe("guideFor", () => {
  it("splits the budget 50/30/20 and sums each group", () => {
    const groups = guideFor(
      [
        { category: "Needs", planned: 50000 },
        { category: "Wants", planned: 20000 },
        { category: "Other", planned: 10000 },
        { category: "Savings", planned: 20000 },
      ],
      100000,
    );
    expect(groups.Needs).toMatchObject({ yours: 50000, guide: 50000, status: "close" });
    expect(groups.Wants).toMatchObject({ yours: 30000, guide: 30000, status: "close" });
    expect(groups.Savings).toMatchObject({ yours: 20000, guide: 20000, status: "close" });
  });

  it("treats within 5% of the budget as close, beyond as over/under", () => {
    const close = guideFor([{ category: "Needs", planned: 54000 }], 100000);
    expect(close.Needs.status).toBe("close");
    const over = guideFor([{ category: "Needs", planned: 56000 }], 100000);
    expect(over.Needs).toMatchObject({ status: "over", diff: 6000 });
    expect(over.Savings).toMatchObject({ status: "under", diff: -20000 });
  });

  it("has zero guides for a zero budget", () => {
    const groups = guideFor([{ category: "Needs", planned: 100 }], 0);
    expect(groups.Needs).toMatchObject({ guide: 0, status: "over" });
    expect(groups.Wants).toMatchObject({ guide: 0, status: "close" });
  });
});

describe("guideNote", () => {
  it("is empty without a budget or entries", () => {
    expect(guideNote([], 100000)).toBeNull();
    expect(guideNote([{ category: "Needs", planned: 100 }], 0)).toBeNull();
    expect(guideNoteText(null, fmt)).toBe("");
  });

  it("says close when every group is close", () => {
    const note = guideNote(
      [
        { category: "Needs", planned: 50000 },
        { category: "Wants", planned: 30000 },
        { category: "Savings", planned: 20000 },
      ],
      100000,
    );
    expect(guideNoteText(note, fmt)).toBe("Close to the 50/30/20 guide.");
  });

  it("names the group furthest off, over or under", () => {
    const over = guideNote(
      [
        { category: "Needs", planned: 70000 },
        { category: "Wants", planned: 30000 },
        { category: "Savings", planned: 14000 },
      ],
      100000,
    );
    expect(guideNoteText(over, fmt)).toBe("Needs is ₹20000 over the 50/30/20 guide.");
    const under = guideNote(
      [
        { category: "Needs", planned: 50000 },
        { category: "Wants", planned: 10000 },
        { category: "Savings", planned: 20000 },
      ],
      100000,
    );
    expect(guideNoteText(under, fmt)).toBe("Wants is ₹20000 under the 50/30/20 guide.");
  });

  it("praises Savings above the guide", () => {
    const note = guideNote(
      [
        { category: "Needs", planned: 50000 },
        { category: "Wants", planned: 30000 },
        { category: "Savings", planned: 35000 },
      ],
      100000,
    );
    expect(note).toMatchObject({ kind: "off", group: "Savings", praise: true });
    expect(guideNoteText(note, fmt)).toBe("Savings is ₹15000 above the 50/30/20 guide, nice.");
  });
});
