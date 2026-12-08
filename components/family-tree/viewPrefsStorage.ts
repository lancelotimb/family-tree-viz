import type { ViewMode } from "./ZoomControls";

const STORAGE_KEY = "family-tree-view-prefs";
const STORAGE_VERSION = 1;

export type StoredViewPrefs = {
  version: typeof STORAGE_VERSION;
  greyDeceased: boolean;
  colorByFamily: boolean;
  centerParents: boolean;
  showNamesOnly2D: boolean;
  showNamesOnly3D: boolean;
  /** Family names that were visible when prefs were saved. */
  visibleFamilyNames: string[];
  /** All family names known at save time — new names become visible by default. */
  knownFamilyNames: string[];
  pathFromId: string;
  pathToId: string;
  /** Person or union id used for lineage focus; empty when none. */
  lineageId: string;
  viewMode: ViewMode;
  timeTravelOpen: boolean;
  timeTravelYear: number;
  settingsSidebarExpanded: boolean;
};

function isViewMode(value: unknown): value is ViewMode {
  return value === "2d" || value === "3d";
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function parseStoredViewPrefs(raw: string): StoredViewPrefs | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const data = parsed as Record<string, unknown>;
    if (data.version !== STORAGE_VERSION) return null;
    if (typeof data.greyDeceased !== "boolean") return null;
    if (typeof data.colorByFamily !== "boolean") return null;
    if (typeof data.centerParents !== "boolean") return null;
    if (typeof data.showNamesOnly2D !== "boolean") return null;
    if (typeof data.showNamesOnly3D !== "boolean") return null;
    if (!isStringArray(data.visibleFamilyNames)) return null;
    if (!isStringArray(data.knownFamilyNames)) return null;
    if (typeof data.pathFromId !== "string") return null;
    if (typeof data.pathToId !== "string") return null;
    if (typeof data.lineageId !== "string") return null;
    if (!isViewMode(data.viewMode)) return null;
    if (typeof data.timeTravelOpen !== "boolean") return null;
    if (typeof data.timeTravelYear !== "number" || !Number.isFinite(data.timeTravelYear)) {
      return null;
    }
    if (typeof data.settingsSidebarExpanded !== "boolean") return null;

    return {
      version: STORAGE_VERSION,
      greyDeceased: data.greyDeceased,
      colorByFamily: data.colorByFamily,
      centerParents: data.centerParents,
      showNamesOnly2D: data.showNamesOnly2D,
      showNamesOnly3D: data.showNamesOnly3D,
      visibleFamilyNames: data.visibleFamilyNames,
      knownFamilyNames: data.knownFamilyNames,
      pathFromId: data.pathFromId,
      pathToId: data.pathToId,
      lineageId: data.lineageId,
      viewMode: data.viewMode,
      timeTravelOpen: data.timeTravelOpen,
      timeTravelYear: Math.round(data.timeTravelYear),
      settingsSidebarExpanded: data.settingsSidebarExpanded,
    };
  } catch {
    return null;
  }
}

export function loadViewPrefs(): StoredViewPrefs | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return parseStoredViewPrefs(raw);
  } catch {
    return null;
  }
}

export function saveViewPrefs(prefs: Omit<StoredViewPrefs, "version">): void {
  if (typeof window === "undefined") return;
  const payload: StoredViewPrefs = { version: STORAGE_VERSION, ...prefs };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota / private browsing errors.
  }
}

/** Restore visible branches: keep prior visibility, show newly appearing names. */
export function restoreVisibleFamilyNames(
  allFamilyNames: string[],
  stored: Pick<StoredViewPrefs, "visibleFamilyNames" | "knownFamilyNames"> | null,
): Set<string> {
  if (!stored) return new Set(allFamilyNames);
  const visible = new Set(stored.visibleFamilyNames);
  const known = new Set(stored.knownFamilyNames);
  const next = new Set<string>();
  for (const name of allFamilyNames) {
    if (visible.has(name) || !known.has(name)) next.add(name);
  }
  return next;
}
