import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import ChatMessage from "./ChatMessage";

describe("ChatMessage", () => {
  it("renders a markdown table from the AI as a real table", () => {
    const md = "| Category | Spent |\n|---|---:|\n| Needs | 18,450 |\n| Wants | 14,200 |";
    const html = renderToStaticMarkup(<ChatMessage role="assistant" content={md} />);
    expect(html).toContain('<div class="md-table"><table>');
    expect(html).toContain("<th>Category</th>");
    expect(html).toContain('<td style="text-align:right">18,450</td>');
    expect(html).not.toContain("|---|");
  });
});
