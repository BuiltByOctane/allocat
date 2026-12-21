/**
 * Bill log: statement text in pieces small enough for one read each. Whole
 * pages are packed together; a page longer than `max` is split at line breaks.
 */
function splitPage(page: string, max: number): string[] {
  const out: string[] = [];
  let current = "";
  for (const line of page.split("\n")) {
    const next = current ? `${current}\n${line}` : line;
    if (next.length <= max) {
      current = next;
      continue;
    }
    if (current) out.push(current);
    current = line.length <= max ? line : line.slice(0, max);
  }
  if (current) out.push(current);
  return out;
}

export function chunkPages(pages: string[], max: number): string[] {
  const out: string[] = [];
  let current = "";
  for (const page of pages.flatMap((p) => (p.length > max ? splitPage(p, max) : [p]))) {
    const next = current ? `${current}\n${page}` : page;
    if (next.length <= max) current = next;
    else {
      if (current) out.push(current);
      current = page;
    }
  }
  if (current) out.push(current);
  return out;
}

/** A CSV as chunks that each start with its header row, so every read knows the columns. */
export function chunkCsv(text: string, max: number): string[] {
  const [header, ...rows] = text.split("\n");
  if (!rows.length) return chunkPages([text], max);
  const room = Math.max(1, max - header.length - 1);
  return chunkPages([rows.join("\n")], room).map((c) => `${header}\n${c}`);
}
