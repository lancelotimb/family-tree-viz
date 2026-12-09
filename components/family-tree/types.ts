import type { BranchColor } from "./branchPalette";

export type MemberGender = "male" | "female";

/** A dated, optionally-placed life event (GEDCOM BIRT / DEAT / BURI / MARR …). */
export type LifeEvent = {
  /** Raw GEDCOM DATE value when present (e.g. `05/08/1743`). */
  date?: string;
  /** Parsed four-digit year, or null when the GEDCOM date is absent/unparseable. */
  year: number | null;
  place?: string;
  /** Precise location lines (GEDCOM `ADDR` under the event — e.g. plot / grave). */
  address?: string;
  /**
   * Shared place id (custom GEDCOM `_PLC` under the event), e.g. a family tomb.
   * Places themselves live in `places.json`, not as GEDCOM `_LOC` records.
   */
  placeId?: string;
  /** Free-form note under the event (GEDCOM `NOTE`). */
  note?: string;
  /** Linked image (`OBJE` under the event): civil-registry act, or burial photo. */
  actMediaId?: string;
  /** Source citation text (GEDCOM `SOUR` under the event, inline or resolved). */
  source?: string;
  /** Digitized-register URL (GEDCOM `WWW` under the event `SOUR`). */
  www?: string;
};

/**
 * Extra citation attached to a person (custom GEDCOM `_OSRC`).
 * Description, link, and image are all optional — at least one must be set.
 */
export type OtherSource = {
  /** Free-form description / citation text. */
  description?: string;
  /** External URL (GEDCOM `WWW` under `_OSRC`). */
  www?: string;
  /** Optional linked image (`OBJE` under `_OSRC`). */
  mediaId?: string;
};

/**
 * Known residence / postal address for an individual (GEDCOM `RESI` + `ADDR`).
 * Multiple entries are allowed — one per residence period.
 */
export type Residence = {
  /** Raw GEDCOM DATE value when present. */
  date?: string;
  /** Parsed four-digit year, or null when the GEDCOM date is absent/unparseable. */
  year: number | null;
  /** Genealogical place name (GEDCOM `PLAC`). */
  place?: string;
  /** Street / free-form address lines (GEDCOM `ADDR` + `CONT` / `ADR1`…). */
  address?: string;
  /** GEDCOM `CITY`. */
  city?: string;
  /** GEDCOM `POST`. */
  postalCode?: string;
  /** GEDCOM `CTRY`. */
  country?: string;
};

/**
 * GEDCOM `INDI` record. People reference the unions they belong to instead of
 * carrying a single `spouseId`, which is what lets us model remarriages and
 * half-siblings.
 */
export type Individual = {
  id: string;
  /** Full display name (all given names + surname). */
  name: string;
  /** Explicit daily-use given name from GEDCOM `_RUFNAME`; empty when not recorded. */
  usedGivenName: string;
  /** Given name shown on tree cards (`usedGivenName`, or first legal given name). */
  displayName: string;
  /** Remaining legal given names after the first, space-joined. */
  middleNames: string;
  familyName: string;
  gender: MemberGender;
  birth: LifeEvent;
  death: LifeEvent | null;
  /** Burial / interment (GEDCOM `BURI`). */
  burial: LifeEvent | null;
  /** Known residences / precise addresses (GEDCOM `RESI`). */
  residences: Residence[];
  /** Occupation / métier (GEDCOM `OCCU`). */
  occupation: string;
  /**
   * Narrative biography part of the person-level GEDCOM `NOTE`
   * (before `-- NOTES DE RECHERCHE --` when present).
   */
  biography: string;
  /**
   * Research leads for people continuing the genealogy work.
   * Stored after `-- NOTES DE RECHERCHE --` in the same person-level `NOTE`.
   */
  researchNotes: string;
  /** Extra citations beyond vital events (custom GEDCOM `_OSRC`). */
  otherSources: OtherSource[];
  avatarUrl: string;
  /** Unions where this person is a partner (GEDCOM `FAMS`). */
  fams: string[];
  /** Union this person was born into (GEDCOM `FAMC`). */
  famc: string | null;
  /** Derived layer index used for layout. */
  generation: number;
};

/**
 * GEDCOM `FAM` record — the "marriage / union node". It owns the relationship
 * between two partners and their shared children.
 */
export type Union = {
  id: string;
  /** GEDCOM `HUSB` + `WIFE`; one entry for single-parent unions. */
  partnerIds: string[];
  /** GEDCOM `CHIL`, sorted by birth year. */
  childIds: string[];
  marriage: LifeEvent | null;
  divorce: LifeEvent | null;
  /** Derived layer index (matches the partners' generation). */
  generation: number;
};

/** GEDCOM `OBJE` record — gallery image or event-linked civil act. */
export type MediaItem = {
  id: string;
  url: string;
  legend: string;
  /** Raw GEDCOM `DATE` when present (e.g. `05/08/1743` or `1923`). */
  date?: string;
  taggedPersonIds: string[];
  /** `gallery` for archive photos; `act` for birth/death/marriage certificates. */
  kind: "gallery" | "act";
};

export type FamilyGraph = {
  individuals: Record<string, Individual>;
  unions: Record<string, Union>;
  media: Record<string, MediaItem>;
};

export type PersonNodeData = {
  kind: "person";
  /** Full given name(s) for search, tooltips, and profile UI. */
  name: string;
  /** Given name for tree card labels (with {@link PersonNodeData.familyName}). */
  displayName: string;
  familyName: string;
  branchColor: BranchColor;
  birthYear: number | null;
  deathYear: number | null;
  gender: MemberGender;
  generation: number;
  avatarUrl?: string;
  selected?: boolean;
  greyed?: boolean;
  pathHighlighted?: boolean;
  focusHighlighted?: boolean;
  hovered?: boolean;
  hoverRelated?: boolean;
  colorByFamily?: boolean;
  showNamesOnly?: boolean;
};

export type UnionNodeData = {
  kind: "union";
  familyName: string;
  branchColor: BranchColor;
  marriageYear: number | null;
  divorced: boolean;
  singleParent: boolean;
  pathHighlighted?: boolean;
  focusHighlighted?: boolean;
  hovered?: boolean;
  hoverRelated?: boolean;
  colorByFamily?: boolean;
  showNamesOnly?: boolean;
};

export type FamilyNodeData = PersonNodeData | UnionNodeData;
