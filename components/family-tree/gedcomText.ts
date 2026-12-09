export type GedcomTextNode = {
  tag: string;
  value?: string;
  children: GedcomTextNode[];
};

/** Parse GEDCOM NOTE/TITL value with CONC/CONT continuations into a single string. */
export function parseMultilineText(node: GedcomTextNode | undefined): string {
  if (!node) return "";
  let text = node.value ?? "";
  for (const child of node.children) {
    if (child.tag === "CONC") text += child.value ?? "";
    if (child.tag === "CONT") text += `\n${child.value ?? ""}`;
  }
  return text;
}

/** Emit a GEDCOM text tag with CONT lines for each additional line break. */
export function writeMultilineText(
  lines: string[],
  level: number,
  tag: string,
  text: string,
): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  const parts = trimmed.split("\n");
  const first = parts[0] ?? "";
  lines.push(`${level} ${tag} ${first}`);
  for (let i = 1; i < parts.length; i++) {
    lines.push(`${level + 1} CONT ${parts[i]}`);
  }
}

/**
 * Marker stored inside a person-level GEDCOM `NOTE` to separate biography from
 * research notes aimed at people continuing the genealogy work.
 */
export const RESEARCH_NOTES_MARKER = "-- NOTES DE RECHERCHE --";

export type PersonNoteParts = {
  biography: string;
  researchNotes: string;
};

/** Split a person-level NOTE into biography + research notes. */
export function splitPersonNote(text: string): PersonNoteParts {
  const trimmed = text.trim();
  if (!trimmed) return { biography: "", researchNotes: "" };

  const markerIndex = trimmed.indexOf(RESEARCH_NOTES_MARKER);
  if (markerIndex === -1) {
    return { biography: trimmed, researchNotes: "" };
  }

  return {
    biography: trimmed.slice(0, markerIndex).trim(),
    researchNotes: trimmed.slice(markerIndex + RESEARCH_NOTES_MARKER.length).trim(),
  };
}

/** Join biography + research notes into a single person-level NOTE value. */
export function joinPersonNote(biography: string, researchNotes: string): string {
  const bio = biography.trim();
  const notes = researchNotes.trim();
  if (!notes) return bio;
  if (!bio) return `${RESEARCH_NOTES_MARKER}\n\n${notes}`;
  return `${bio}\n\n${RESEARCH_NOTES_MARKER}\n\n${notes}`;
}
