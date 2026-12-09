import type {
  FamilyGraph,
  Individual,
  LifeEvent,
  MediaItem,
  OtherSource,
  Residence,
  Union,
} from "./types";
import { allGivenNames } from "./gedcomParser";
import { joinPersonNote, writeMultilineText } from "./gedcomText";

const DEFAULT_HEAD = `0 HEAD
1 SOUR family-tree-viz
1 GEDC
2 VERS 5.5.1
2 FORM LINEAGE-LINKED
1 CHAR UTF-8`;

/** Preserve the HEAD block from an existing GEDCOM file when re-serializing. */
export function extractGedcomHead(text: string): string {
  const match = text.match(/^0 @.+ (INDI|FAM|OBJE)/m);
  if (!match || match.index === undefined) return DEFAULT_HEAD;
  const head = text.slice(0, match.index).trimEnd();
  return head || DEFAULT_HEAD;
}

function pointer(id: string): string {
  return `@${id}@`;
}

function formatGedcomName(individual: Individual): string {
  return `${allGivenNames(individual)} /${individual.familyName}/`;
}

/** Emit inline `SOUR` (+ optional `WWW`) under a life event for interop. */
function writeEventSource(
  lines: string[],
  level: number,
  source?: string,
  www?: string,
) {
  const sourceText = source?.trim() ?? "";
  const wwwText = www?.trim() ?? "";
  if (!sourceText && !wwwText) return;

  if (sourceText) {
    writeMultilineText(lines, level, "SOUR", sourceText);
  } else {
    lines.push(`${level} SOUR`);
  }
  if (wwwText) lines.push(`${level + 1} WWW ${wwwText}`);
}

function writeLifeEvent(lines: string[], level: number, tag: string, event: LifeEvent | null) {
  if (!event) return;
  const dateValue =
    event.date?.trim() || (event.year !== null ? String(event.year) : "");
  const hasPlace = Boolean(event.place?.trim());
  const address = event.address?.trim() ?? "";
  const placeId = event.placeId?.trim() ?? "";
  const note = event.note?.trim() ?? "";
  const actMediaId = event.actMediaId?.trim();
  const hasSource = Boolean(event.source?.trim() || event.www?.trim());
  if (!dateValue && !hasPlace && !address && !placeId && !note && !actMediaId && !hasSource) {
    return;
  }

  lines.push(`${level} ${tag}`);
  if (dateValue) lines.push(`${level + 1} DATE ${dateValue}`);
  if (hasPlace) lines.push(`${level + 1} PLAC ${event.place!.trim()}`);
  if (address) writeMultilineText(lines, level + 1, "ADDR", address);
  if (placeId) lines.push(`${level + 1} _PLC ${pointer(placeId)}`);
  writeEventSource(lines, level + 1, event.source, event.www);
  if (note) writeMultilineText(lines, level + 1, "NOTE", note);
  if (actMediaId) lines.push(`${level + 1} OBJE ${pointer(actMediaId)}`);
}

function writeOtherSource(lines: string[], level: number, source: OtherSource) {
  const description = source.description?.trim() ?? "";
  const www = source.www?.trim() ?? "";
  const mediaId = source.mediaId?.trim() ?? "";
  if (!description && !www && !mediaId) return;

  if (description) {
    writeMultilineText(lines, level, "_OSRC", description);
  } else {
    lines.push(`${level} _OSRC`);
  }
  if (www) lines.push(`${level + 1} WWW ${www}`);
  if (mediaId) lines.push(`${level + 1} OBJE ${pointer(mediaId)}`);
}

function writeResidence(lines: string[], level: number, residence: Residence) {
  const dateValue =
    residence.date?.trim() || (residence.year !== null ? String(residence.year) : "");
  const place = residence.place?.trim() ?? "";
  const address = residence.address?.trim() ?? "";
  const city = residence.city?.trim() ?? "";
  const postalCode = residence.postalCode?.trim() ?? "";
  const country = residence.country?.trim() ?? "";
  if (!dateValue && !place && !address && !city && !postalCode && !country) return;

  lines.push(`${level} RESI`);
  if (dateValue) lines.push(`${level + 1} DATE ${dateValue}`);
  if (place) lines.push(`${level + 1} PLAC ${place}`);

  if (address || city || postalCode || country) {
    if (address) {
      writeMultilineText(lines, level + 1, "ADDR", address);
    } else {
      lines.push(`${level + 1} ADDR`);
    }
    if (city) lines.push(`${level + 2} CITY ${city}`);
    if (postalCode) lines.push(`${level + 2} POST ${postalCode}`);
    if (country) lines.push(`${level + 2} CTRY ${country}`);
  }
}

function writeIndividual(
  lines: string[],
  individual: Individual,
  media: Record<string, MediaItem>,
) {
  lines.push(`0 ${pointer(individual.id)} INDI`);
  lines.push(`1 NAME ${formatGedcomName(individual)}`);
  const given = allGivenNames(individual);
  lines.push(`2 GIVN ${given}`);
  if (individual.usedGivenName.trim()) {
    lines.push(`2 _RUFNAME ${individual.usedGivenName.trim()}`);
  }
  lines.push(`2 SURN ${individual.familyName}`);
  lines.push(`1 SEX ${individual.gender === "female" ? "F" : "M"}`);
  writeLifeEvent(lines, 1, "BIRT", individual.birth);
  writeLifeEvent(lines, 1, "DEAT", individual.death);
  writeLifeEvent(lines, 1, "BURI", individual.burial);
  for (const residence of individual.residences) {
    writeResidence(lines, 1, residence);
  }
  writeMultilineText(lines, 1, "OCCU", individual.occupation);
  writeMultilineText(
    lines,
    1,
    "NOTE",
    joinPersonNote(individual.biography, individual.researchNotes),
  );
  if (individual.avatarUrl.trim()) {
    lines.push(`1 _AVATAR ${individual.avatarUrl.trim()}`);
  }
  for (const otherSource of individual.otherSources ?? []) {
    writeOtherSource(lines, 1, otherSource);
  }
  for (const item of Object.values(media)) {
    if (item.kind === "act") continue;
    if (item.taggedPersonIds.includes(individual.id)) {
      lines.push(`1 OBJE ${pointer(item.id)}`);
    }
  }
  for (const famsId of individual.fams) {
    lines.push(`1 FAMS ${pointer(famsId)}`);
  }
  if (individual.famc) {
    lines.push(`1 FAMC ${pointer(individual.famc)}`);
  }
}

function writeUnion(lines: string[], union: Union, individuals: Record<string, Individual>) {
  lines.push(`0 ${pointer(union.id)} FAM`);

  for (const partnerId of union.partnerIds) {
    const partner = individuals[partnerId];
    const role = partner?.gender === "female" ? "WIFE" : "HUSB";
    lines.push(`1 ${role} ${pointer(partnerId)}`);
  }

  for (const childId of union.childIds) {
    lines.push(`1 CHIL ${pointer(childId)}`);
  }

  writeLifeEvent(lines, 1, "MARR", union.marriage);
  writeLifeEvent(lines, 1, "DIV", union.divorce);
}

function imageFormatFromUrl(url: string): string {
  const ext = url.split("?")[0]?.split(".").pop()?.toLowerCase();
  if (ext === "png") return "png";
  if (ext === "gif") return "gif";
  if (ext === "jpg" || ext === "jpeg") return "jpeg";
  return "webp";
}

function writeMedia(lines: string[], item: MediaItem) {
  if (!item.url.trim()) return;
  lines.push(`0 ${pointer(item.id)} OBJE`);
  lines.push(`1 FILE ${item.url.trim()}`);
  lines.push(`2 FORM ${imageFormatFromUrl(item.url)}`);
  writeMultilineText(lines, 1, "NOTE", item.legend);
  if (item.date?.trim()) {
    lines.push(`1 DATE ${item.date.trim()}`);
  }
  if (item.kind === "act") {
    lines.push(`1 _MEDIA_KIND ACTE`);
  }
  for (const personId of item.taggedPersonIds) {
    lines.push(`1 _TAG ${pointer(personId)}`);
  }
}

/** Serialize a {@link FamilyGraph} back to GEDCOM 5.5.1 text. */
export function serializeGedcom(graph: FamilyGraph, head = DEFAULT_HEAD): string {
  const lines: string[] = [head];

  const sortedIndividuals = Object.values(graph.individuals).sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  for (const individual of sortedIndividuals) {
    writeIndividual(lines, individual, graph.media);
  }

  const sortedUnions = Object.values(graph.unions).sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  for (const union of sortedUnions) {
    writeUnion(lines, union, graph.individuals);
  }

  const sortedMedia = Object.values(graph.media).sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  for (const item of sortedMedia) {
    writeMedia(lines, item);
  }

  lines.push("0 TRLR");
  return `${lines.join("\n")}\n`;
}
