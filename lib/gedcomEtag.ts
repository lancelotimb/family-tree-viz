export function formatGedcomEtag(version: string): string {
  return `"${version}"`;
}

export function parseGedcomEtag(header: string | null): string | null {
  if (!header) return null;
  const trimmed = header.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return trimmed.slice(1, -1);
  }
  return trimmed || null;
}
