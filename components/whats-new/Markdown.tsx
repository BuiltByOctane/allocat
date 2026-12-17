"use client";

import Link from "next/link";
import ReactMarkdown, { type Components } from "react-markdown";

/** Internal paths use client-side navigation; everything else opens a new tab. */
function isInternal(href: string): boolean {
  return href.startsWith("/") && !href.startsWith("//");
}

/* Styles: `.md` in app/kit/screens/whats-new.css. */
const COMPONENTS: Components = {
  a: ({ href, children }) => {
    const h = href ?? "";
    if (isInternal(h)) return <Link href={h}>{children}</Link>;
    return (
      <a href={h} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
  img: ({ src, alt }) => (
    // eslint-disable-next-line @next/next/no-img-element -- remote changelog images, unknown dimensions
    <img src={typeof src === "string" ? src : undefined} alt={alt ?? ""} loading="lazy" />
  ),
  h1: ({ children }) => <h3>{children}</h3>,
  h2: ({ children }) => <h3>{children}</h3>,
  h3: ({ children }) => <h4>{children}</h4>,
  h4: ({ children }) => <h4>{children}</h4>,
};

/** Renders changelog markdown. Raw HTML is never rendered (no rehype-raw). */
export function Markdown({ source, className = "" }: { source: string; className?: string }) {
  return (
    <div className={`card-text md ${className}`.trim()}>
      <ReactMarkdown components={COMPONENTS}>{source}</ReactMarkdown>
    </div>
  );
}

export default Markdown;
