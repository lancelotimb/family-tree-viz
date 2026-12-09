"use client";

import { getActMedia } from "./familyGraph";
import type { LifeEvent } from "./types";
import { useGraphRevision } from "./useGraphRevision";

export type EventCitation = Pick<LifeEvent, "source" | "www" | "actMediaId">;

export type ActEvidenceLevel = "none" | "partial" | "complete";

type EventActCheckProps = {
  /** Primary life event citation (birth, death, marriage…). */
  event?: EventCitation | null;
  /** Optional fallback event (e.g. stillborn: birth or death). */
  altEvent?: EventCitation | null;
  /** Accessible label when fully documented; defaults to French “Acte documenté”. */
  label?: string;
  /**
   * Accessible label when only some of source / link / image are present.
   * Defaults to `label` with “documenté” → “partiellement documenté”.
   */
  partialLabel?: string;
  className?: string;
  size?: number;
};

const EVIDENCE_RANK: Record<ActEvidenceLevel, number> = {
  none: 0,
  partial: 1,
  complete: 2,
};

/** How many of source / WWW / act image are present for this event. */
export function getActEvidenceLevel(
  event: EventCitation | null | undefined,
): ActEvidenceLevel {
  if (!event) return "none";
  const count =
    Number(Boolean(event.source?.trim())) +
    Number(Boolean(event.www?.trim())) +
    Number(Boolean(getActMedia(event.actMediaId)));
  if (count === 3) return "complete";
  if (count > 0) return "partial";
  return "none";
}

/** True when source text, digitized-register link, and act image are all set. */
export function hasCompleteActEvidence(
  event: EventCitation | null | undefined,
): boolean {
  return getActEvidenceLevel(event) === "complete";
}

/** True when at least one evidence pillar is set, but not all three. */
export function hasPartialActEvidence(
  event: EventCitation | null | undefined,
): boolean {
  return getActEvidenceLevel(event) === "partial";
}

function bestEvidenceLevel(
  event?: EventCitation | null,
  altEvent?: EventCitation | null,
): ActEvidenceLevel {
  const primary = getActEvidenceLevel(event);
  const alt = getActEvidenceLevel(altEvent);
  return EVIDENCE_RANK[primary] >= EVIDENCE_RANK[alt] ? primary : alt;
}

function defaultPartialLabel(completeLabel: string): string {
  if (/partiellement\s+documenté/i.test(completeLabel)) return completeLabel;
  return completeLabel.replace(/documenté$/i, "partiellement documenté");
}

function CompleteActIcon() {
  return (
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2Zm4.707 7.293a1 1 0 0 0-1.414-1.414L10.5 12.672 8.707 10.88a1 1 0 0 0-1.414 1.414l2.5 2.5a1 1 0 0 0 1.414 0l5.5-5.5Z"
    />
  );
}

/** Outline circle with a filled check — incomplete act documentation. */
function PartialActIcon() {
  return (
    <>
      <circle
        cx="12"
        cy="12"
        r="9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        fill="currentColor"
        d="M16.707 9.293a1 1 0 0 0-1.414-1.414L10.5 12.672 8.707 10.88a1 1 0 0 0-1.414 1.414l2.5 2.5a1 1 0 0 0 1.414 0l5.5-5.5Z"
      />
    </>
  );
}

/**
 * Checkmark next to a life-event date when civil-registry evidence exists:
 * filled when source + link + image are all set; outline when only some are.
 * Inherits `currentColor`.
 */
export function EventActCheck({
  event,
  altEvent,
  label = "Acte documenté",
  partialLabel,
  className = "h-3 w-3 shrink-0",
  size,
}: EventActCheckProps) {
  const graphRevision = useGraphRevision();
  void graphRevision;

  const level = bestEvidenceLevel(event, altEvent);
  if (level === "none") return null;

  const ariaLabel =
    level === "complete"
      ? label
      : (partialLabel ?? defaultPartialLabel(label));

  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      style={size ? { width: size, height: size } : undefined}
      fill="currentColor"
      aria-label={ariaLabel}
      role="img"
    >
      {level === "complete" ? <CompleteActIcon /> : <PartialActIcon />}
    </svg>
  );
}
