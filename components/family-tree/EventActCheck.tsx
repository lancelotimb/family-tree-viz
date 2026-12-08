"use client";

import { getActMedia } from "./familyGraph";
import type { LifeEvent } from "./types";
import { useGraphRevision } from "./useGraphRevision";

export type EventCitation = Pick<LifeEvent, "source" | "www" | "actMediaId">;

type EventActCheckProps = {
  /** Primary life event citation (birth, death, marriage…). */
  event?: EventCitation | null;
  /** Optional fallback event (e.g. stillborn: birth or death). */
  altEvent?: EventCitation | null;
  /** Accessible label; defaults to French “Acte documenté”. */
  label?: string;
  className?: string;
  size?: number;
};

/** True when source text, digitized-register link, and act image are all set. */
export function hasCompleteActEvidence(
  event: EventCitation | null | undefined,
): boolean {
  return Boolean(
    event?.source?.trim() &&
      event?.www?.trim() &&
      getActMedia(event.actMediaId),
  );
}

/**
 * Filled circle with a punched-out check, shown when a civil-registry act is
 * fully documented (source + link + image). Inherits `currentColor`.
 */
export function EventActCheck({
  event,
  altEvent,
  label = "Acte documenté",
  className = "h-3 w-3 shrink-0",
  size,
}: EventActCheckProps) {
  const graphRevision = useGraphRevision();
  void graphRevision;

  if (!hasCompleteActEvidence(event) && !hasCompleteActEvidence(altEvent)) {
    return null;
  }

  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      style={size ? { width: size, height: size } : undefined}
      fill="currentColor"
      aria-label={label}
      role="img"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2Zm4.707 7.293a1 1 0 0 0-1.414-1.414L10.5 12.672 8.707 10.88a1 1 0 0 0-1.414 1.414l2.5 2.5a1 1 0 0 0 1.414 0l5.5-5.5Z"
      />
    </svg>
  );
}
