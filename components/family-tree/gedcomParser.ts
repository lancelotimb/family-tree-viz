import type {
  FamilyGraph,
  Individual,
  LifeEvent,
  MediaItem,
  MemberGender,
  OtherSource,
  Residence,
  Union,
} from "./types";
import { parseMultilineText, splitPersonNote } from "./gedcomText";

type GedcomNode = {
  level: number;
  xref?: string;
  tag: string;
  value?: string;
  children: GedcomNode[];
};

function tokenizeLine(raw: string): Omit<GedcomNode, "children"> | null {
  const line = raw.replace(/\r$/, "").trimEnd();
  if (!line.trim()) return null;

  const levelMatch = line.match(/^(\d+)\s+(.*)$/);
  if (!levelMatch) return null;

  const level = Number(levelMatch[1]);
  const rest = levelMatch[2];

  if (rest.startsWith("@")) {
    const m = rest.match(/^(@[^@]+@)\s+(\S+)(?:\s(.*))?$/);
    if (!m) return null;
    return { level, xref: stripPointer(m[1]), tag: m[2], value: m[3] };
  }

  const m = rest.match(/^(\S+)(?:\s(.*))?$/);
  if (!m) return null;
  return { level, tag: m[1], value: m[2] };
}

function stripPointer(value: string): string {
  return value.replace(/^@/, "").replace(/@$/, "");
}

/** Build the level-based record tree from raw GEDCOM lines. */
function parseRecords(text: string): GedcomNode[] {
  const roots: GedcomNode[] = [];
  const stack: GedcomNode[] = [];

  for (const rawLine of text.split("\n")) {
    const token = tokenizeLine(rawLine);
    if (!token) continue;

    const node: GedcomNode = { ...token, children: [] };

    while (stack.length > 0 && stack[stack.length - 1].level >= node.level) {
      stack.pop();
    }

    if (stack.length === 0) {
      roots.push(node);
    } else {
      stack[stack.length - 1].children.push(node);
    }
    stack.push(node);
  }

  return roots;
}

const child = (node: GedcomNode, tag: string) =>
  node.children.find((c) => c.tag === tag);

const childrenWith = (node: GedcomNode, tag: string) =>
  node.children.filter((c) => c.tag === tag);

function parseYear(node: GedcomNode | undefined): number | null {
  const date = child(node ?? ({ children: [] } as unknown as GedcomNode), "DATE");
  const value = date?.value ?? node?.value;
  if (!value) return null;
  const matches = value.match(/\d{4}/g);
  return matches ? Number(matches[matches.length - 1]) : null;
}

function pointerId(value: string | undefined): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  if (!trimmed.startsWith("@") || !trimmed.endsWith("@") || trimmed.length < 3) {
    return null;
  }
  return stripPointer(trimmed);
}

type SourceLookup = {
  sources: Record<string, GedcomNode>;
  repos: Record<string, GedcomNode>;
};

/** Resolve GEDCOM event `SOUR` (+ `WWW`) — inline text or `@Sour@` pointer. */
function parseEventSource(
  eventNode: GedcomNode,
  lookup: SourceLookup,
): { source?: string; www?: string } {
  const citation = child(eventNode, "SOUR");
  if (!citation) return {};

  const xref = pointerId(citation.value);
  if (xref) {
    const record = lookup.sources[xref];
    const auth = record?.children.find((c) => c.tag === "AUTH")?.value?.trim() ?? "";
    const titl = record ? parseMultilineText(child(record, "TITL")).trim() : "";
    const abbr = record?.children.find((c) => c.tag === "ABBR")?.value?.trim() ?? "";
    const page = child(citation, "PAGE")?.value?.trim() ?? "";
    const citeNote = parseMultilineText(child(citation, "NOTE")).trim();
    const recordNote = record ? parseMultilineText(child(record, "NOTE")).trim() : "";
    const text = record ? parseMultilineText(child(record, "TEXT")).trim() : "";

    const parts = [
      auth,
      titl || abbr,
      page,
      citeNote || recordNote || text,
    ].filter(Boolean);
    const source = parts.join(", ") || undefined;

    let www =
      child(citation, "WWW")?.value?.trim() ||
      (record ? child(record, "WWW")?.value?.trim() : undefined) ||
      undefined;
    if (!www && record) {
      const repoNode = child(record, "REPO");
      if (repoNode) {
        const repoId = pointerId(repoNode.value);
        const repo = repoId ? lookup.repos[repoId] : undefined;
        www =
          (repo ? child(repo, "WWW")?.value?.trim() : undefined) ||
          child(repoNode, "WWW")?.value?.trim() ||
          undefined;
      }
    }

    return {
      ...(source ? { source } : {}),
      ...(www ? { www } : {}),
    };
  }

  const inline = parseMultilineText(citation).trim();
  const textChild = parseMultilineText(child(citation, "TEXT")).trim();
  const source = inline || textChild || undefined;
  const www = child(citation, "WWW")?.value?.trim() || undefined;
  return {
    ...(source ? { source } : {}),
    ...(www ? { www } : {}),
  };
}

function parseEvent(
  node: GedcomNode | undefined,
  lookup: SourceLookup,
): LifeEvent | null {
  if (!node) return null;
  const date = child(node, "DATE")?.value?.trim();
  const actObje = child(node, "OBJE");
  const actMediaId = actObje?.value ? stripPointer(actObje.value) : undefined;
  const place = child(node, "PLAC")?.value?.trim();
  const address = parseAddressLines(child(node, "ADDR"));
  const placePointer = child(node, "_PLC")?.value?.trim();
  const placeId = placePointer ? stripPointer(placePointer) : undefined;
  const note = parseMultilineText(child(node, "NOTE")).trim();
  const { source, www } = parseEventSource(node, lookup);
  if (!date && !place && !address && !placeId && !note && !actMediaId && !source && !www) {
    return null;
  }
  return {
    date: date || undefined,
    year: parseYear(node),
    place: place || undefined,
    ...(address ? { address } : {}),
    ...(placeId ? { placeId } : {}),
    ...(note ? { note } : {}),
    actMediaId,
    ...(source ? { source } : {}),
    ...(www ? { www } : {}),
  };
}

function parseOtherSources(node: GedcomNode): OtherSource[] {
  return childrenWith(node, "_OSRC")
    .map((sourceNode): OtherSource | null => {
      const description = parseMultilineText(sourceNode).trim();
      const www = child(sourceNode, "WWW")?.value?.trim() || undefined;
      const obje = child(sourceNode, "OBJE");
      const mediaId = obje?.value ? stripPointer(obje.value) : undefined;
      if (!description && !www && !mediaId) return null;
      return {
        ...(description ? { description } : {}),
        ...(www ? { www } : {}),
        ...(mediaId ? { mediaId } : {}),
      };
    })
    .filter((entry): entry is OtherSource => entry !== null);
}

/** Collect street lines from ADDR value + CONT / ADR1–ADR3 children. */
function parseAddressLines(addrNode: GedcomNode | undefined): string {
  if (!addrNode) return "";
  const lines: string[] = [];
  const primary = addrNode.value?.trim();
  if (primary) lines.push(primary);

  for (const childNode of addrNode.children) {
    if (childNode.tag === "CONT") {
      lines.push(childNode.value?.trim() ?? "");
      continue;
    }
    if (childNode.tag === "ADR1" || childNode.tag === "ADR2" || childNode.tag === "ADR3") {
      const part = childNode.value?.trim();
      if (part) lines.push(part);
    }
  }

  return lines.filter(Boolean).join("\n");
}

function parseResidenceFromNode(node: GedcomNode): Residence | null {
  const date = child(node, "DATE")?.value?.trim();
  const place = child(node, "PLAC")?.value?.trim();
  const addrNode = child(node, "ADDR");
  const address = parseAddressLines(addrNode);
  const city =
    (addrNode ? child(addrNode, "CITY")?.value?.trim() : undefined) ||
    child(node, "CITY")?.value?.trim();
  const postalCode =
    (addrNode ? child(addrNode, "POST")?.value?.trim() : undefined) ||
    child(node, "POST")?.value?.trim();
  const country =
    (addrNode ? child(addrNode, "CTRY")?.value?.trim() : undefined) ||
    child(node, "CTRY")?.value?.trim();
  const descriptor = node.value?.trim();

  if (!date && !place && !address && !city && !postalCode && !country && !descriptor) {
    return null;
  }

  return {
    date: date || undefined,
    year: parseYear(node),
    place: place || descriptor || undefined,
    ...(address ? { address } : {}),
    ...(city ? { city } : {}),
    ...(postalCode ? { postalCode } : {}),
    ...(country ? { country } : {}),
  };
}

/** Parse `RESI` events, plus non-standard level-1 `ADDR` under INDI. */
function parseResidences(node: GedcomNode): Residence[] {
  const residences: Residence[] = [];

  for (const resi of childrenWith(node, "RESI")) {
    const residence = parseResidenceFromNode(resi);
    if (residence) residences.push(residence);
  }

  for (const addr of childrenWith(node, "ADDR")) {
    const address = parseAddressLines(addr);
    const city = child(addr, "CITY")?.value?.trim();
    const postalCode = child(addr, "POST")?.value?.trim();
    const country = child(addr, "CTRY")?.value?.trim();
    if (!address && !city && !postalCode && !country) continue;
    residences.push({
      year: null,
      ...(address ? { address } : {}),
      ...(city ? { city } : {}),
      ...(postalCode ? { postalCode } : {}),
      ...(country ? { country } : {}),
    });
  }

  return residences;
}

function fallbackFamilyName(name: string): string {
  const parts = name.split(" ").filter(Boolean);
  return parts[parts.length - 1]?.toUpperCase() ?? "UNKNOWN";
}

/** Split a GEDCOM given-name string into first and middle name parts. */
export function splitGivenName(given: string): {
  firstName: string;
  middleNames: string;
} {
  const normalized = given.replace(/\s+/g, " ").trim();
  if (!normalized) return { firstName: "", middleNames: "" };

  const primary = normalized.split(",")[0]?.trim() ?? normalized;
  const parts = primary.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) {
    return { firstName: primary, middleNames: "" };
  }

  return {
    firstName: parts[0]!,
    middleNames: parts.slice(1).join(" "),
  };
}

/** Given name + surname for tree card labels. */
export function treeCardName(displayName: string, familyName: string): string {
  return `${displayName} ${familyName}`;
}

type NameFields = Pick<Individual, "name" | "familyName" | "middleNames">;

/** First legal given name (before {@link Individual.middleNames}). */
export function legalFirstGivenName(individual: NameFields): string {
  const givenPart = individual.name
    .replace(new RegExp(`\\s+${individual.familyName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"), "")
    .trim();
  const { firstName } = splitGivenName(givenPart);
  return firstName || givenPart.split(/\s+/).filter(Boolean)[0] || "Unknown";
}

/** All legal given names, without the surname. */
export function allGivenNames(individual: NameFields): string {
  const legalFirst = legalFirstGivenName(individual);
  return individual.middleNames.trim()
    ? `${legalFirst} ${individual.middleNames}`.trim()
    : legalFirst;
}

/** Tree-card given name: explicit `_RUFNAME`, or first legal given name. */
export function resolveDisplayName(
  individual: NameFields & Pick<Individual, "usedGivenName">,
): string {
  return individual.usedGivenName.trim() || legalFirstGivenName(individual);
}

function parseName(node: GedcomNode): {
  name: string;
  usedGivenName: string;
  displayName: string;
  middleNames: string;
  familyName: string;
} {
  const nameNode = child(node, "NAME");
  const raw = nameNode?.value ?? "Unknown";
  const name = raw.replace(/\//g, "").replace(/\s+/g, " ").trim();

  let givenPart = raw.split("/")[0]?.trim() ?? "";
  const givn = nameNode ? child(nameNode, "GIVN")?.value?.trim() : undefined;
  if (givn) givenPart = givn;

  const { firstName: legalFirst, middleNames } = splitGivenName(givenPart);
  const usedGivenName = nameNode ? child(nameNode, "_RUFNAME")?.value?.trim() ?? "" : "";
  const familyName = raw.match(/\/([^/]+)\//)?.[1]?.trim().toUpperCase();
  const resolvedFamilyName = familyName || fallbackFamilyName(name);
  const displayName = usedGivenName || legalFirst || name.split(/\s+/).filter(Boolean)[0] || "Unknown";

  return {
    name,
    usedGivenName,
    displayName,
    middleNames,
    familyName: resolvedFamilyName,
  };
}

function parseGender(node: GedcomNode): MemberGender {
  return child(node, "SEX")?.value?.toUpperCase() === "F" ? "female" : "male";
}

function parseIndividual(node: GedcomNode, lookup: SourceLookup): Individual {
  const birthNode = child(node, "BIRT");
  const deathNode = child(node, "DEAT");
  const burialNode = child(node, "BURI");
  const { name, usedGivenName, displayName, middleNames, familyName } = parseName(node);

  return {
    id: node.xref!,
    name,
    usedGivenName,
    displayName,
    middleNames,
    familyName,
    gender: parseGender(node),
    birth: parseEvent(birthNode, lookup) ?? { year: null },
    death: deathNode ? (parseEvent(deathNode, lookup) ?? { year: null }) : null,
    burial: burialNode ? (parseEvent(burialNode, lookup) ?? { year: null }) : null,
    residences: parseResidences(node),
    occupation: childrenWith(node, "OCCU")
      .map((n) => parseMultilineText(n).trim())
      .filter(Boolean)
      .join(", "),
    ...splitPersonNote(
      childrenWith(node, "NOTE")
        .map((n) => parseMultilineText(n))
        .join("\n\n")
        .trim(),
    ),
    otherSources: parseOtherSources(node),
    avatarUrl: child(node, "_AVATAR")?.value ?? "",
    fams: childrenWith(node, "FAMS").map((c) => stripPointer(c.value ?? "")),
    famc: child(node, "FAMC")?.value
      ? stripPointer(child(node, "FAMC")!.value!)
      : null,
    generation: 0,
  };
}

function parseUnion(node: GedcomNode, lookup: SourceLookup): Union {
  const partnerIds = [
    ...childrenWith(node, "HUSB"),
    ...childrenWith(node, "WIFE"),
  ].map((c) => stripPointer(c.value ?? ""));

  return {
    id: node.xref!,
    partnerIds,
    childIds: childrenWith(node, "CHIL").map((c) => stripPointer(c.value ?? "")),
    marriage: parseEvent(child(node, "MARR"), lookup),
    divorce: parseEvent(child(node, "DIV"), lookup),
    generation: 0,
  };
}

function parseMedia(node: GedcomNode): MediaItem {
  const fileNode = child(node, "FILE");
  const mediaKind = child(node, "_MEDIA_KIND")?.value?.trim().toUpperCase();
  const date = child(node, "DATE")?.value?.trim();
  return {
    id: node.xref!,
    url: fileNode?.value?.trim() ?? "",
    legend: parseMultilineText(child(node, "NOTE")),
    ...(date ? { date } : {}),
    taggedPersonIds: childrenWith(node, "_TAG").map((tag) =>
      stripPointer(tag.value ?? ""),
    ),
    kind: mediaKind === "ACTE" ? "act" : "gallery",
  };
}

function migrateLegacyPhotos(
  records: GedcomNode[],
  media: Record<string, MediaItem>,
): void {
  for (const record of records) {
    if (record.tag !== "INDI" || !record.xref) continue;
    const personId = record.xref;
    childrenWith(record, "_PHOTO").forEach((photo, index) => {
      const id = `legacy-${personId}-photo-${index}`;
      if (media[id]) return;
      media[id] = {
        id,
        url: "",
        legend: photo.value ?? "",
        taggedPersonIds: [personId],
        kind: "gallery",
      };
    });
  }
}

function syncMediaTagsFromIndividuals(
  records: GedcomNode[],
  media: Record<string, MediaItem>,
): void {
  for (const record of records) {
    if (record.tag !== "INDI" || !record.xref) continue;
    for (const obje of childrenWith(record, "OBJE")) {
      const mediaId = stripPointer(obje.value ?? "");
      const item = media[mediaId];
      if (!item) continue;
      if (!item.taggedPersonIds.includes(record.xref)) {
        item.taggedPersonIds.push(record.xref);
      }
    }
  }
}

function applyFamilyRoleGenders(
  fam: GedcomNode,
  individuals: Record<string, Individual>,
  indiNodes: Record<string, GedcomNode>,
): void {
  const setGender = (id: string, gender: MemberGender) => {
    const person = individuals[id];
    const node = indiNodes[id];
    if (!person || !node || child(node, "SEX")) return;
    person.gender = gender;
  };

  for (const h of childrenWith(fam, "HUSB")) {
    setGender(stripPointer(h.value ?? ""), "male");
  }
  for (const w of childrenWith(fam, "WIFE")) {
    setGender(stripPointer(w.value ?? ""), "female");
  }
}

/** Back-fill missing FAMC pointers from FAM `CHIL` links (common GEDCOM omission). */
function linkChildrenToBirthFamilies(
  unions: Record<string, Union>,
  individuals: Record<string, Individual>,
): void {
  for (const union of Object.values(unions)) {
    for (const childId of union.childIds) {
      const child = individuals[childId];
      if (child && !child.famc) {
        child.famc = union.id;
      }
    }
  }
}

/** Parse a GEDCOM document into a {@link FamilyGraph} (generations unset). */
export function parseGedcom(text: string): FamilyGraph {
  const individuals: Record<string, Individual> = {};
  const unions: Record<string, Union> = {};
  const media: Record<string, MediaItem> = {};
  const indiNodes: Record<string, GedcomNode> = {};
  const records = parseRecords(text);
  const lookup: SourceLookup = { sources: {}, repos: {} };

  for (const record of records) {
    if (!record.xref) continue;
    if (record.tag === "SOUR") lookup.sources[record.xref] = record;
    else if (record.tag === "REPO") lookup.repos[record.xref] = record;
  }

  for (const record of records) {
    if (!record.xref) continue;
    if (record.tag === "INDI") {
      indiNodes[record.xref] = record;
      individuals[record.xref] = parseIndividual(record, lookup);
    } else if (record.tag === "FAM") {
      unions[record.xref] = parseUnion(record, lookup);
    } else if (record.tag === "OBJE") {
      media[record.xref] = parseMedia(record);
    }
  }

  migrateLegacyPhotos(records, media);
  syncMediaTagsFromIndividuals(records, media);

  for (const record of records) {
    if (record.tag === "FAM" && record.xref) {
      applyFamilyRoleGenders(record, individuals, indiNodes);
    }
  }

  linkChildrenToBirthFamilies(unions, individuals);

  return { individuals, unions, media };
}
