"use server";

import { hasAdminSession } from "@/lib/adminAuth";
import { readGedcomWithVersion, writeGedcom } from "@/lib/gedcomStore";
import { GedcomVersionConflictError } from "@/lib/gedcomVersion";

export async function saveGedcomAction(
  text: string,
  expectedVersion: string,
): Promise<
  | { ok: true; version: string }
  | { ok: false; conflict?: true; version?: string; error: string }
> {
  if (!(await hasAdminSession())) {
    return { ok: false, error: "Non autorisé" };
  }

  try {
    const { version } = await writeGedcom(text, { expectedVersion });
    return { ok: true, version };
  } catch (error) {
    if (error instanceof GedcomVersionConflictError) {
      return {
        ok: false,
        conflict: true,
        version: error.serverVersion,
        error: error.message,
      };
    }
    const message = error instanceof Error ? error.message : "Échec de l'enregistrement du GEDCOM";
    return { ok: false, error: message };
  }
}

export async function fetchGedcomForReloadAction(): Promise<
  | { ok: true; content: string; version: string }
  | { ok: false; error: string }
> {
  if (!(await hasAdminSession())) {
    return { ok: false, error: "Non autorisé" };
  }

  try {
    const { content, version } = await readGedcomWithVersion({ bypassBlobCache: true });
    return { ok: true, content, version };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Échec du chargement du GEDCOM";
    return { ok: false, error: message };
  }
}
