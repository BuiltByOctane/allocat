"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { Empty, NavBar, Page, PageHead } from "@/components/kit";
import { Markdown } from "@/components/whats-new/Markdown";
import { TagPill } from "@/components/whats-new/TagPill";
import { useWhatsNew } from "@/lib/hooks/useWhatsNew";
import { markSeen } from "@/lib/whats-new/local";
import type { WhatsNewEntry } from "@/lib/whats-new/types";

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function EntryCard({ entry, highlight }: { entry: WhatsNewEntry; highlight: boolean }) {
  const titleId = `wn-title-${entry.id}`;
  return (
    <article
      id={`whats-new-${entry.id}`}
      className={`card wn-entry${highlight ? " is-highlighted" : ""}`}
      aria-labelledby={titleId}
    >
      <div className="wn-meta">
        {entry.tags.map((t) => (
          <TagPill key={t} tag={t} />
        ))}
        <time className="wn-date" dateTime={entry.published_at}>
          {formatDate(entry.published_at)}
        </time>
      </div>
      <h2 className="section-title wn-title" id={titleId}>
        {entry.title}
      </h2>
      {entry.image_url && (
        // eslint-disable-next-line @next/next/no-img-element -- remote changelog image, unknown dimensions
        <img className="wn-image" src={entry.image_url} alt="" loading="lazy" />
      )}
      <Markdown source={entry.body_md} />
    </article>
  );
}

export default function WhatsNewPage() {
  const { data, isLoading, isError, refetch, isFetching } = useWhatsNew();
  const entries = data ?? [];
  const latestAt = entries[0]?.published_at;
  const target = useSearchParams().get("e") ?? undefined;
  const scrolled = useRef(false);

  // Opening the page clears the unseen dot/card — but only once real entries exist.
  useEffect(() => {
    if (latestAt) markSeen(latestAt);
  }, [latestAt]);

  // A push tap lands on `?e=<id>`: bring that entry into view once it is rendered.
  const hasTarget = !!target && entries.some((e) => e.id === target);
  useEffect(() => {
    if (!hasTarget || scrolled.current) return;
    scrolled.current = true;
    document.getElementById(`whats-new-${target}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [hasTarget, target]);

  return (
    <Page className="whats-new">
      <NavBar backHref="/profile" />
      <PageHead title="What’s new" subtitle="Recent updates to AlloCat" />

      <section className="section">
        {isLoading && entries.length === 0 && (
          <div className="skel-stack" aria-busy="true" aria-label="Loading">
            <span className="skel" style={{ height: 180, borderRadius: 24 }} />
            <span className="skel" style={{ height: 140, borderRadius: 24 }} />
            <span className="skel" style={{ height: 140, borderRadius: 24 }} />
          </div>
        )}

        {!isLoading && entries.length === 0 && isError && (
          <div className="wn-error">
            <Empty
              icon="solar:cloud-cross-bold"
              title="Couldn’t load updates"
              text="Check your connection and try again."
              action={{ label: isFetching ? "Trying…" : "Try again", onClick: () => void refetch() }}
            />
          </div>
        )}

        {!isLoading && entries.length === 0 && !isError && (
          <div className="wn-empty">
            <Empty icon="solar:stars-bold" title="Nothing new yet." />
          </div>
        )}

        {entries.length > 0 && (
          <div className="wn-list">
            {entries.map((e) => (
              <EntryCard key={e.id} entry={e} highlight={e.id === target} />
            ))}
          </div>
        )}
      </section>
    </Page>
  );
}
