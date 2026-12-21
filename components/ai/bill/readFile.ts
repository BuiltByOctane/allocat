"use client";

import { BILL_LIMITS } from "@/lib/ai/bill/lines";
import { maskText } from "@/lib/ai/bill/mask";
import { csvToText } from "@/lib/ai/bill/csv";
import { chunkPages } from "@/lib/ai/bill/chunk";

/**
 * Bill log: turning an uploaded file into what the parse route reads, on the
 * device. Photos are re-encoded through a canvas (drops EXIF, including GPS)
 * and shrunk to 1600 px. PDFs are opened with pdf.js; a locked PDF asks for
 * its password, which is used here only. Text is masked (maskText) before it
 * leaves the device; a scanned PDF with no text layer becomes page images.
 */

export type FileKind = "image" | "pdf" | "csv";
export type ReadResult = { images: string[] } | { chunks: string[] };

export class PdfPasswordError extends Error {
  constructor(public reason: "need" | "wrong") {
    super(reason === "need" ? "PDF needs a password" : "Wrong PDF password");
  }
}

export class BillReadError extends Error {
  constructor(public reason: "too_big" | "too_many_pages" | "unreadable") {
    super(reason);
  }
}

/** The route caps one image at 1.5M base64 characters (Vercel body limit). */
const IMAGE_CHARS = 1_500_000;
/** Below this many characters per page on average, a PDF is treated as a scan. */
const SCAN_CHARS_PER_PAGE = 40;

export function fileKind(file: File): FileKind | null {
  const type = file.type.toLowerCase();
  const name = file.name.toLowerCase();
  if (type.startsWith("image/")) return "image";
  if (type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (type === "text/csv" || name.endsWith(".csv")) return "csv";
  return null;
}

function canvasToJpeg(canvas: HTMLCanvasElement): string {
  for (const quality of [0.8, 0.65, 0.5]) {
    const data = canvas.toDataURL("image/jpeg", quality).split(",")[1] ?? "";
    if (data.length <= IMAGE_CHARS) return data;
  }
  throw new BillReadError("too_big");
}

function fitCanvas(width: number, height: number): HTMLCanvasElement {
  const scale = Math.min(1, BILL_LIMITS.imageEdge / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  return canvas;
}

async function readImage(file: File): Promise<string> {
  if (file.size > BILL_LIMITS.imageBytes) throw new BillReadError("too_big");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new BillReadError("unreadable");
  }
  const canvas = fitCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new BillReadError("unreadable");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvasToJpeg(canvas);
}

async function loadPdfjs() {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  }
  return pdfjs;
}

async function readPdf(file: File, password?: string): Promise<ReadResult> {
  if (file.size > BILL_LIMITS.fileBytes) throw new BillReadError("too_big");
  const pdfjs = await loadPdfjs();
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data, password });
  let doc: Awaited<typeof task.promise>;
  try {
    doc = await task.promise;
  } catch (error) {
    if (error instanceof pdfjs.PasswordException) {
      throw new PdfPasswordError(error.code === pdfjs.PasswordResponses.INCORRECT_PASSWORD ? "wrong" : "need");
    }
    throw new BillReadError("unreadable");
  }
  try {
    if (doc.numPages > BILL_LIMITS.pdfPages) throw new BillReadError("too_many_pages");
    const pages: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      let text = "";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        text += item.str + (item.hasEOL ? "\n" : " ");
      }
      pages.push(text.replace(/[ \t]+\n/g, "\n").trim());
    }
    const chars = pages.reduce((s, p) => s + p.length, 0);
    if (chars / Math.max(1, pages.length) >= SCAN_CHARS_PER_PAGE) {
      return { chunks: chunkPages(pages.map(maskText), BILL_LIMITS.textChars) };
    }
    // A scan: no text layer to mask, so the first pages go as images.
    const images: string[] = [];
    for (let n = 1; n <= Math.min(doc.numPages, BILL_LIMITS.scanPages); n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const scale = BILL_LIMITS.imageEdge / Math.max(base.width, base.height);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      images.push(canvasToJpeg(canvas));
    }
    return { images };
  } finally {
    void task.destroy();
  }
}

export async function readFile(file: File, password?: string): Promise<ReadResult> {
  const kind = fileKind(file);
  if (kind === "image") return { images: [await readImage(file)] };
  if (kind === "pdf") return readPdf(file, password);
  if (kind === "csv") {
    if (file.size > BILL_LIMITS.fileBytes) throw new BillReadError("too_big");
    const text = maskText(csvToText(await file.text()));
    if (!text.trim()) throw new BillReadError("unreadable");
    return { chunks: chunkPages([text], BILL_LIMITS.textChars) };
  }
  throw new BillReadError("unreadable");
}
