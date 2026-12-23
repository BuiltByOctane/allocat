/**
 * A bill or statement sent in Chat: what the conversation keeps of it (the
 * card itself lives only on the screen, like Bill log) and the short note
 * the AI Planner is given about it, so the user can ask about the upload.
 */
import type { BillCard } from "./group";
import type { NotLoggedReason } from "./resolve";

export interface ChatUpload {
  name: string;
  kind: "image" | "pdf" | "csv" | null;
  size: number;
  status: "reading" | "done" | "failed";
  /** What the model is told about the document once it is read. */
  note: string | null;
}

/** Room for the note inside one chat message (the server keeps 3,000 characters). */
export const UPLOAD_NOTE_MAX = 2500;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const REASON: Record<NotLoggedReason, string> = {
  card_bill: "card bill payment",
  self_transfer: "own account transfer",
  reversed: "reversed",
  no_savings_item: "no matching savings item",
  no_loan_item: "no matching loan item",
};

const amt = (n: number) => String(Math.round(n * 100) / 100);
const sum = (xs: { amount: number }[]) => xs.reduce((s, x) => s + x.amount, 0);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function uploadNote(card: BillCard): string {
  const what = card.docType === "statement" ? "a bank statement" : "a bill";
  const from = card.merchant ? ` from ${card.merchant}` : "";
  const range = card.dateFrom ? (card.dateFrom === card.dateTo ? `, dated ${card.dateFrom}` : `, ${card.dateFrom} to ${card.dateTo}`) : "";
  const head = [
    `[I uploaded ${what}${from}${range}. It is on a review card in this chat, where I allocate its rows myself with the card's buttons.`,
  ];
  const tail: string[] = [];
  if (card.cycleChoice && !card.cycleChosen) {
    tail.push(`It is dated ${card.cycleChoice.billDate}, before this budget cycle; the card asks me which budget it goes to.`);
  }
  if (card.billAlreadyLogged) tail.push(`Its total ${amt(card.billAlreadyLogged.amount)} looks already logged.`);
  if (card.logged.length) {
    tail.push(`Already logged before: ${plural(card.logged.length, "debit", "debits")}, ${amt(sum(card.logged))}.`);
  }
  if (card.notLogged.length) {
    const why = [...new Set(card.notLogged.map((l) => (l.notLogged ? REASON[l.notLogged] : "")))].filter(Boolean).join(", ");
    tail.push(`Not logged: ${plural(card.notLogged.length, "line", "lines")}, ${amt(sum(card.notLogged))} (${why}).`);
  }
  for (const nb of card.noBudget) {
    tail.push(`No budget for ${MONTHS[nb.month - 1]} ${nb.year}: ${plural(nb.lines.length, "line", "lines")}, ${amt(sum(nb.lines))}.`);
  }

  const body: string[] = [];
  if (card.groups.length) body.push("Rows to allocate:");
  let used = [...head, ...tail].join(" ").length + 20;
  let skipped = 0;
  for (const g of card.groups) {
    const row = `- ${g.itemId ? g.name : `new item ${g.name}`} (${MONTHS[g.cycleMonth - 1]} budget): ${plural(g.lines.length, "payment", "payments")}, ${amt(g.total)}`;
    if (used + row.length + 1 > UPLOAD_NOTE_MAX) {
      skipped += g.lines.length;
      continue;
    }
    body.push(row);
    used += row.length + 1;
    for (const l of g.lines) {
      const count = l.quantity ? ` x${l.quantity}${l.unitPrice ? ` at ${amt(l.unitPrice)}` : ""}` : "";
      const line = `  ${l.date} ${l.description}${count} ${amt(l.amount)}`;
      if (used + line.length + 1 > UPLOAD_NOTE_MAX - 40) {
        skipped += 1;
        continue;
      }
      body.push(line);
      used += line.length + 1;
    }
  }
  if (skipped) body.push(`(and ${plural(skipped, "more line", "more lines")})`);
  return [head.join(" "), ...body, ...tail].join("\n").concat("]").slice(0, UPLOAD_NOTE_MAX);
}

/** The message a Chat upload stands for in the conversation sent to the model ("" = left out). */
export function uploadMessage(upload: ChatUpload): string {
  if (upload.status === "done" && upload.note) return upload.note;
  return "";
}
