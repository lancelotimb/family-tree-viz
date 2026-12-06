"use client";

import { getActMedia } from "./familyGraph";
import { useGraphRevision } from "./useGraphRevision";

type EventActCheckProps = {
  actMediaId?: string | null;
  /** Accessible label; defaults to French “Acte uploadé”. */
  label?: string;
  className?: string;
  size?: number;
};

/**
 * Filled circle with a punched-out check, shown when a civil-registry act
 * image is linked to an event. Inherits `currentColor` from surrounding text.
 */
export function EventActCheck({
  actMediaId,
  label = "Acte uploadé",
  className = "h-3 w-3 shrink-0",
  size,
}: EventActCheckProps) {
  const graphRevision = useGraphRevision();
  void graphRevision;

  if (!getActMedia(actMediaId)) return null;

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
