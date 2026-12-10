import type { LifeEvent } from "./types";

const MONTHS_FR = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
] as const;

/** Format a raw GEDCOM DATE value for display (French). */
export function formatGedcomDate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return trimmed;

  const fromTo = trimmed.match(/^FROM\s+(.+?)\s+TO\s+(.+)$/i);
  if (fromTo) {
    return `${formatGedcomDate(fromTo[1]!)} → ${formatGedcomDate(fromTo[2]!)}`;
  }

  const fromOnly = trimmed.match(/^FROM\s+(.+)$/i);
  if (fromOnly) return `${formatGedcomDate(fromOnly[1]!)} → …`;

  const toOnly = trimmed.match(/^TO\s+(.+)$/i);
  if (toOnly) return `… → ${formatGedcomDate(toOnly[1]!)}`;

  const betAnd = trimmed.match(/^BET\s+(.+?)\s+AND\s+(.+)$/i);
  if (betAnd) {
    return `${formatGedcomDate(betAnd[1]!)} → ${formatGedcomDate(betAnd[2]!)}`;
  }

  const bef = trimmed.match(/^BEF\s+(.+)$/i);
  if (bef) return `avant ${formatGedcomDate(bef[1]!)}`;

  const aft = trimmed.match(/^AFT\s+(.+)$/i);
  if (aft) return `après ${formatGedcomDate(aft[1]!)}`;

  const abt = trimmed.match(/^ABT\s+(.+)$/i);
  if (abt) return `vers ${formatGedcomDate(abt[1]!)}`;

  const est = trimmed.match(/^EST\s+(.+)$/i);
  if (est) return `estim. ${formatGedcomDate(est[1]!)}`;

  const cal = trimmed.match(/^CAL\s+(.+)$/i);
  if (cal) return `calc. ${formatGedcomDate(cal[1]!)}`;

  const dmy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    const day = Number(dmy[1]);
    const monthIndex = Number(dmy[2]) - 1;
    const year = dmy[3]!;
    if (monthIndex >= 0 && monthIndex < 12) {
      return `${day} ${MONTHS_FR[monthIndex]} ${year}`;
    }
  }

  const my = trimmed.match(/^(\d{1,2})\/(\d{4})$/);
  if (my) {
    const monthIndex = Number(my[1]) - 1;
    const year = my[2]!;
    if (monthIndex >= 0 && monthIndex < 12) {
      return `${MONTHS_FR[monthIndex]} ${year}`;
    }
  }

  if (/^\d{4}$/.test(trimmed)) return trimmed;

  return trimmed;
}

/** Display label for a life event date, or null when unknown. */
export function formatLifeEventDate(event: LifeEvent | null | undefined): string | null {
  if (!event) return null;
  if (event.date?.trim()) return formatGedcomDate(event.date);
  if (event.year !== null) return String(event.year);
  return null;
}

type DateParts = {
  year: number;
  month?: number;
  day?: number;
};

/** Single-date GEDCOM qualifiers stripped before extracting calendar parts. */
const DATE_QUALIFIER_PREFIX = /^(ABT|BEF|AFT|EST|CAL)\s+/i;

/**
 * Parse a raw GEDCOM-style date string into year/month/day parts when possible.
 * Qualifiers (`BEF`, `AFT`, `ABT`, …) are ignored for the numeric parts; the
 * bound / approximate year is still returned so ages and sorting keep working.
 * For `BET … AND …` / `FROM … TO …`, the last year in the string is used
 * (same convention as {@link parseYear} in the GEDCOM parser).
 */
export function parseGedcomDateParts(raw: string | null | undefined): DateParts | null {
  if (!raw?.trim()) return null;

  const trimmed = raw.trim().replace(DATE_QUALIFIER_PREFIX, "");
  const dmy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmy) {
    return {
      day: Number(dmy[1]),
      month: Number(dmy[2]),
      year: Number(dmy[3]),
    };
  }
  const my = trimmed.match(/^(\d{1,2})\/(\d{4})$/);
  if (my) {
    return { month: Number(my[1]), year: Number(my[2]) };
  }
  const yearOnly = trimmed.match(/^(\d{4})$/);
  if (yearOnly) return { year: Number(yearOnly[1]) };

  const looseYear = trimmed.match(/\d{4}/g);
  if (looseYear) return { year: Number(looseYear[looseYear.length - 1]) };

  return null;
}

/**
 * Compact year label for cards / subtitles, keeping GEDCOM qualifiers in French
 * when the raw `DATE` is present (e.g. `BEF 2000` → `avant 2000`).
 */
function formatCompactYearLabel(
  year: number | null | undefined,
  event?: LifeEvent | null,
): string {
  const raw = event?.date?.trim();
  if (raw) {
    const bef = raw.match(/^BEF\s+(.+)$/i);
    if (bef) {
      const inner = parseGedcomDateParts(bef[1]!);
      if (inner) return `avant ${inner.year}`;
    }
    const aft = raw.match(/^AFT\s+(.+)$/i);
    if (aft) {
      const inner = parseGedcomDateParts(aft[1]!);
      if (inner) return `après ${inner.year}`;
    }
    const abt = raw.match(/^ABT\s+(.+)$/i);
    if (abt) {
      const inner = parseGedcomDateParts(abt[1]!);
      if (inner) return `vers ${inner.year}`;
    }
    const est = raw.match(/^EST\s+(.+)$/i);
    if (est) {
      const inner = parseGedcomDateParts(est[1]!);
      if (inner) return `estim. ${inner.year}`;
    }
    const cal = raw.match(/^CAL\s+(.+)$/i);
    if (cal) {
      const inner = parseGedcomDateParts(cal[1]!);
      if (inner) return `calc. ${inner.year}`;
    }
    const betAnd = raw.match(/^BET\s+(.+?)\s+AND\s+(.+)$/i);
    if (betAnd) {
      const a = parseGedcomDateParts(betAnd[1]!);
      const b = parseGedcomDateParts(betAnd[2]!);
      if (a && b) return `${a.year}–${b.year}`;
    }
  }
  if (year != null) return String(year);
  return "?";
}

function parseLifeEventDateParts(event: LifeEvent | null | undefined): DateParts | null {
  if (!event) return null;

  if (event.date?.trim()) {
    const parts = parseGedcomDateParts(event.date);
    if (parts) return parts;
  }

  if (event.year !== null) return { year: event.year };
  return null;
}

/** True when `a` is clearly earlier than `b` (year-only compares years). */
function isClearlyBefore(a: DateParts, b: DateParts): boolean {
  if (hasFullDate(a) && hasFullDate(b)) {
    if (a.year !== b.year) return a.year < b.year;
    if (a.month !== b.month) return a.month! < b.month!;
    return a.day! < b.day!;
  }
  return a.year < b.year;
}

function hasFullDate(parts: DateParts): boolean {
  return parts.day !== undefined && parts.month !== undefined;
}

function ageBetween(birth: DateParts, end: DateParts | Date): number {
  if (end instanceof Date) {
    if (!hasFullDate(birth)) return end.getFullYear() - birth.year;

    let age = end.getFullYear() - birth.year;
    const endMonth = end.getMonth() + 1;
    const endDay = end.getDate();
    if (
      endMonth < birth.month! ||
      (endMonth === birth.month && endDay < birth.day!)
    ) {
      age -= 1;
    }
    return Math.max(0, age);
  }

  if (hasFullDate(birth) && hasFullDate(end)) {
    let age = end.year - birth.year;
    if (
      end.month! < birth.month! ||
      (end.month === birth.month && end.day! < birth.day!)
    ) {
      age -= 1;
    }
    return Math.max(0, age);
  }

  return end.year - birth.year;
}

/**
 * Living ages above this are almost certainly missing a death date — hide them
 * rather than show an implausible current age in the profile.
 */
export const MAX_PLAUSIBLE_LIVING_AGE_YEARS = 120;

/** Age in full years at death, or current age when still living. */
export function computePersonAge(
  birth: LifeEvent,
  death: LifeEvent | null | undefined,
  referenceDate: Date = new Date(),
): number | null {
  const birthParts = parseLifeEventDateParts(birth);
  if (!birthParts) return null;

  if (death && (death.year !== null || death.date?.trim())) {
    const deathParts = parseLifeEventDateParts(death);
    if (!deathParts) return null;
    return ageBetween(birthParts, deathParts);
  }

  const age = ageBetween(birthParts, referenceDate);
  if (age > MAX_PLAUSIBLE_LIVING_AGE_YEARS) return null;
  return age;
}

export function formatPersonAge(
  birth: LifeEvent,
  death: LifeEvent | null | undefined,
  referenceDate: Date = new Date(),
): string | null {
  if (isSameExactLifeDate(birth, death)) return "mort-né";
  const age = computePersonAge(birth, death, referenceDate);
  if (age === null) return null;
  return age === 1 ? "1 an" : `${age} ans`;
}

/**
 * Age in full years at a historical date (e.g. photo date).
 * Returns null when birth/date are unknown, the person was not yet born,
 * or they were already deceased by that date.
 */
export function computeAgeAtDate(
  birth: LifeEvent,
  atDateRaw: string,
  death?: LifeEvent | null,
): number | null {
  const birthParts = parseLifeEventDateParts(birth);
  const atParts = parseGedcomDateParts(atDateRaw);
  if (!birthParts || !atParts) return null;

  if (death) {
    const deathParts = parseLifeEventDateParts(death);
    if (deathParts && isClearlyBefore(deathParts, atParts)) return null;
  }

  if (isClearlyBefore(atParts, birthParts)) return null;

  return ageBetween(birthParts, atParts);
}

export function formatAgeAtDate(
  birth: LifeEvent,
  atDateRaw: string,
  death?: LifeEvent | null,
): string | null {
  const age = computeAgeAtDate(birth, atDateRaw, death);
  if (age === null) return null;
  return age === 1 ? "1 an" : `${age} ans`;
}

/**
 * True when birth and death share the same exact calendar day
 * (day + month + year). Year-only or month/year matches do not count.
 */
export function isSameExactLifeDate(
  birth: LifeEvent | null | undefined,
  death: LifeEvent | null | undefined,
): boolean {
  const a = parseLifeEventDateParts(birth);
  const b = parseLifeEventDateParts(death);
  if (!a || !b || !hasFullDate(a) || !hasFullDate(b)) return false;
  return a.year === b.year && a.month === b.month && a.day === b.day;
}

/** Compact birth–death years for tree cards (collapses identical exact dates). */
export function formatCardLifeSpanYears(
  birthYear: number | null | undefined,
  deathYear: number | null | undefined,
  birth?: LifeEvent | null,
  death?: LifeEvent | null,
): string {
  const birthLabel = formatCompactYearLabel(birthYear, birth);
  const hasDeath = deathYear != null || Boolean(death?.date?.trim());
  if (!hasDeath) return `${birthLabel} –`;
  if (isSameExactLifeDate(birth, death)) {
    return formatCompactYearLabel(deathYear ?? birthYear, death ?? birth);
  }
  return `${birthLabel} – ${formatCompactYearLabel(deathYear, death)}`;
}

/** Birth–death year range for compact subtitles. */
export function formatLifeSpanYears(
  birth: LifeEvent,
  death: LifeEvent | null | undefined,
): string {
  const birthLabel = formatCompactYearLabel(birth.year, birth);
  const deathYear = death?.year ?? null;
  if (deathYear !== null || death?.date?.trim()) {
    if (isSameExactLifeDate(birth, death)) {
      return formatCompactYearLabel(deathYear ?? birth.year, death);
    }
    return `${birthLabel} – ${formatCompactYearLabel(deathYear, death)}`;
  }
  return `n. ${birthLabel}`;
}

/** Birth–death years with age at death or current age. */
export function formatLifeSpanYearsWithAge(
  birth: LifeEvent,
  death: LifeEvent | null | undefined,
  referenceDate: Date = new Date(),
): string {
  const years = formatLifeSpanYears(birth, death);
  const age = formatPersonAge(birth, death, referenceDate);
  if (!age) return years;
  return `${years} · ${age}`;
}

/** Birth–death range with full dates when available. */
export function formatLifeSpan(
  birth: LifeEvent,
  death: LifeEvent | null | undefined,
): string {
  const birthLabel = formatLifeEventDate(birth);
  const deathLabel = formatLifeEventDate(death);

  if (birthLabel && deathLabel) {
    if (isSameExactLifeDate(birth, death)) return birthLabel;
    return `${birthLabel} – ${deathLabel}`;
  }
  if (birthLabel) return `n. ${birthLabel}`;
  if (deathLabel) return `† ${deathLabel}`;
  return "Dates inconnues";
}

/** Union marriage line, e.g. "Marié(e) le 5 novembre 1923". */
export function formatMarriageLabel(marriage: LifeEvent | null | undefined): string | null {
  const date = formatLifeEventDate(marriage);
  if (!date) return null;
  return `Marié(e) le ${date}`;
}

export type LifeEventDetail = {
  label: string;
  date: string | null;
  place: string | null;
};

/** Structured birth/death rows for the profile panel. */
export function getLifeEventDetails(
  birth: LifeEvent,
  death: LifeEvent | null | undefined,
): LifeEventDetail[] {
  const rows: LifeEventDetail[] = [
    {
      label: "Naissance",
      date: formatLifeEventDate(birth),
      place: birth.place?.trim() || null,
    },
  ];

  if (death && (formatLifeEventDate(death) || death.place?.trim())) {
    rows.push({
      label: "Décès",
      date: formatLifeEventDate(death),
      place: death.place?.trim() || null,
    });
  }

  return rows.filter((row) => row.date || row.place);
}
