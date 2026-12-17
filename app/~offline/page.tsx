"use client";

import { useEffect, useState } from "react";
import { BrandMark } from "@/components/brand/Brand";
import { Icon } from "@/components/ui/Icon";

export const dynamic = "force-static";

/* Styles: .offline in app/kit/screens/doc.css (allocat-design/offline.html). */
export default function OfflinePage() {
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    // Back online: reload automatically.
    const onOnline = () => {
      window.location.reload();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  const handleRetry = () => {
    setRetrying(true);
    window.location.reload();
  };

  return (
    <main className="page doc offline">
      <span className="chip chip--danger offline-status" role="status">
        <span className="offline-status-dot" aria-hidden="true" />
        No connection
      </span>

      <div className="offline-body">
        <div className="offline-art" aria-hidden="true">
          <BrandMark className="offline-mark" title="" />
          <span className="offline-badge">
            <Icon name="solar:cloud-cross-linear" />
          </span>
        </div>
        <h1 className="offline-title">You&apos;re offline</h1>
        <p className="offline-text">
          AlloCat works offline once your data is loaded. This page wasn&apos;t cached yet - try opening it again when
          you&apos;re back online, or head to a page you&apos;ve already visited.
        </p>
      </div>

      <div className="btn-stack">
        <button
          type="button"
          className="btn btn--primary"
          onClick={handleRetry}
          disabled={retrying}
          aria-busy={retrying || undefined}
        >
          <Icon name="solar:refresh-linear" />
          <span>{retrying ? "Retrying…" : "Retry"}</span>
        </button>
        <button type="button" className="btn btn--glass" onClick={() => (window.location.href = "/dashboard")}>
          <Icon name="solar:home-2-linear" />
          Go to dashboard
        </button>
      </div>
      <p className="offline-sync">
        <Icon name="solar:cloud-check-linear" />
        <span>Your changes are saved locally and will sync automatically.</span>
      </p>
    </main>
  );
}
