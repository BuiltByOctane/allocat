import { describe, expect, it } from "vitest";
import { csvToText } from "./csv";

describe("csvToText", () => {
  it("keeps a quoted field with a comma as one cell", () => {
    expect(csvToText('Date,Narration,Debit\n01/12/2026,"Swiggy, Bangalore",240')).toBe(
      "Date | Narration | Debit\n01/12/2026 | Swiggy, Bangalore | 240",
    );
  });

  it("handles CRLF, escaped quotes and blank lines", () => {
    expect(csvToText('a,b\r\n\r\n"say ""hi""",2\r\n')).toBe('a | b\nsay "hi" | 2');
  });
});
