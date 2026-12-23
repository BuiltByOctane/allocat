"use client";

import { Icon } from "@/components/ui/Icon";
import type { FileKind } from "./readFile";

const KIND_LABEL: Record<FileKind, string> = { image: "Photo", pdf: "PDF", csv: "CSV" };

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * A sent bill or statement in the Bill log conversation: a photo shows as a
 * thumbnail, a PDF or CSV as a file tile; both carry the name, type, size
 * and whether AlloCat has read it.
 */
export function AttachmentCard({
  name,
  kind,
  size,
  preview,
  status,
}: {
  name: string;
  kind: FileKind | null;
  size: number;
  preview: string | null;
  status: "reading" | "done" | "failed";
}) {
  const label = kind ? KIND_LABEL[kind] : (name.split(".").pop() ?? "File").toUpperCase();
  const ext = kind === "image" ? null : kind ? KIND_LABEL[kind] : label.slice(0, 4);

  return (
    <figure className={`attach-card is-${status}${preview ? " has-preview" : ""}`}>
      {preview ? (
        <span className="attach-thumb">
          {/* eslint-disable-next-line @next/next/no-img-element -- local object URL */}
          <img src={preview} alt="" />
        </span>
      ) : null}
      <figcaption className="attach-info">
        {preview ? null : (
          <span className={`attach-tile ${kind === "csv" ? "tone-green" : kind === "pdf" ? "tone-red" : "tone-gray"}`}>
            <Icon name="solar:document-text-bold" />
            <span className="attach-ext">{ext}</span>
          </span>
        )}
        <span className="attach-text">
          <span className="attach-name">{name}</span>
          <span className="attach-meta">
            {label} · {formatSize(size)}
          </span>
        </span>
      </figcaption>
      <span className="attach-status" role="status">
        {status === "reading" ? (
          <>
            <span className="attach-spinner" aria-hidden="true" />
            Reading
          </>
        ) : status === "done" ? (
          <>
            <Icon name="solar:check-circle-bold" />
            Read
          </>
        ) : (
          <>
            <Icon name="solar:danger-circle-bold" />
            Not read
          </>
        )}
      </span>
    </figure>
  );
}
