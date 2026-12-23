"use client";

/**
 * An AI error with a "Try again" link that redoes what failed (the same
 * message, the same file). Without onRetry it is the plain sentence.
 */
export function RetryText({ text, onRetry }: { text: string; onRetry?: () => void }) {
  return (
    <span>
      {text}{" "}
      {onRetry ? (
        <button type="button" className="chat-retry" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </span>
  );
}
