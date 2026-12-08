/**
 * Treat people born more than this many years ago as deceased when no death year
 * is recorded. People with no birth year are also treated as deceased.
 */
export const DECEASED_AGE_THRESHOLD_YEARS = 110;

export function isDeceased(
  birthYear: number | null,
  deathYear: number | null,
  referenceYear = new Date().getFullYear(),
): boolean {
  if (deathYear !== null) return true;
  if (birthYear === null) return true;
  return referenceYear - birthYear > DECEASED_AGE_THRESHOLD_YEARS;
}

export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function tokenizeSearchText(text: string): string[] {
  return normalizeSearchText(text).trim().split(/\s+/).filter(Boolean);
}

/** Match when every query word appears in at least one name part (case- and accent-insensitive). */
export function matchesPersonNameSearch(name: string, query: string): boolean {
  const queryTokens = tokenizeSearchText(query);
  if (queryTokens.length === 0) return true;

  const nameTokens = tokenizeSearchText(name);
  return queryTokens.every((queryToken) =>
    nameTokens.some((nameToken) => nameToken.includes(queryToken)),
  );
}

/** Whether someone was already deceased before the given year (for time travel). */
export function isDeceasedAsOfYear(
  birthYear: number | null,
  deathYear: number | null,
  year: number,
): boolean {
  if (deathYear !== null) return deathYear < year;
  if (birthYear === null) return true;
  return year - birthYear > DECEASED_AGE_THRESHOLD_YEARS;
}
