"use server";

import { hasAdminSession } from "@/lib/adminAuth";
import {
  parsePlacesDocument,
  PlacesVersionConflictError,
  readPlacesWithVersion,
  writePlaces,
} from "@/lib/placesStore";
import type { PlacesDocument } from "@/components/family-tree/placeTypes";

export async function savePlacesAction(
  document: PlacesDocument,
  expectedVersion: string,
): Promise<
  | { ok: true; version: string }
  | { ok: false; conflict?: true; version?: string; error: string }
> {
  if (!(await hasAdminSession())) {
    return { ok: false, error: "Non autorisé" };
  }

  try {
    const { version } = await writePlaces(document, { expectedVersion });
    return { ok: true, version };
  } catch (error) {
    if (error instanceof PlacesVersionConflictError) {
      return {
        ok: false,
        conflict: true,
        version: error.serverVersion,
        error: error.message,
      };
    }
    const message = error instanceof Error ? error.message : "Échec de l'enregistrement des lieux";
    return { ok: false, error: message };
  }
}

export async function fetchPlacesForReloadAction(): Promise<
  | { ok: true; document: PlacesDocument; version: string }
  | { ok: false; error: string }
> {
  if (!(await hasAdminSession())) {
    return { ok: false, error: "Non autorisé" };
  }

  try {
    const { document, version } = await readPlacesWithVersion({ bypassBlobCache: true });
    return { ok: true, document, version };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Échec du chargement des lieux";
    return { ok: false, error: message };
  }
}

/** Validate a client-sent document shape before write (defensive). */
export async function parsePlacesPayload(raw: unknown): Promise<PlacesDocument | null> {
  try {
    return parsePlacesDocument(JSON.stringify(raw));
  } catch {
    return null;
  }
}
