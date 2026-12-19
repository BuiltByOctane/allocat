"use client";

import ReactMarkdown from "react-markdown";
import LoadingQuote from "./LoadingQuote";
import { noEmDash } from "@/lib/text/noEmDash";

interface ChatMessageProps {
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
}

/**
 * One iMessage-style message group (allocat-design chat.html): brand bubble on
 * the right for the user, neutral glass bubble on the left for AlloCat. The
 * assistant reply is markdown; while it is still empty a loading quote shows.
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
          <ReactMarkdown>{noEmDash(content)}</ReactMarkdown>
        </div>
      ) : (
        <div className="bubble bubble--loading" role="status">
          <LoadingQuote />
        </div>
      )}
    </div>
  );
}
