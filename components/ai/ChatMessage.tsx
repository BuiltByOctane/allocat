"use client";

import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import LoadingQuote from "./LoadingQuote";
import { noEmDash } from "@/lib/text/noEmDash";

const REMARK = [remarkGfm];

/** Tables scroll sideways inside their own box instead of breaking the bubble. */
const MD_COMPONENTS: Components = {
  table: ({ children }) => (
    <div className="md-table">
      <table>{children}</table>
    </div>
  ),
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  ),
};

interface ChatMessageProps {
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
}

/**
 * One iMessage-style message group (allocat-design chat.html): brand bubble on
 * the right for the user, neutral glass bubble on the left for AlloCat. The
 * assistant reply is GitHub-flavoured markdown (tables, lists, strikethrough); while it is still empty a loading quote shows.
 */
export default function ChatMessage({ role, content, isStreaming }: ChatMessageProps) {
  if (role === "user") {
    return (
      <div className="msg-group msg-group--out">
        <div className="bubble">{noEmDash(content)}</div>
      </div>
    );
  }

  if (!content && !isStreaming) return null;

  return (
    <div className="msg-group msg-group--in">
      {content ? (
        <div className="bubble bubble--md">
          <ReactMarkdown remarkPlugins={REMARK} components={MD_COMPONENTS}>
            {noEmDash(content)}
          </ReactMarkdown>
        </div>
      ) : (
        <div className="bubble bubble--loading" role="status">
          <LoadingQuote />
        </div>
      )}
    </div>
  );
}
