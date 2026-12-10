/**
 * Shared places (tombs, later houses / addresses…) stored outside GEDCOM.
 * Extensible via {@link PlaceKind}.
 */
export type PlaceKind = "tombeau";

export const PLACE_KIND_LABELS: Record<PlaceKind, string> = {
  tombeau: "Tombeau",
};

/** A reusable burial place (family vault / tomb) linked to several people. */
export type Place = {
  id: string;
  kind: PlaceKind;
  /** Display name, e.g. "Tombeau familial Girard". */
  name: string;
  /** Cemetery or main site (e.g. "Cimetière Saint-Pierre, Marseille"). */
  cemetery?: string;
  /** Exact plot / vault location. */
  address?: string;
  /** Free-form description of the place. */
  notes?: string;
  /**
   * Photo URLs (Blob media, not GEDCOM OBJE).
   * The first entry is the primary photo (thumbnails / hero).
   */
  photoUrls?: string[];
  /**
   * People listed on this place (editor / fallback).
   * Prefer GEDCOM `BURI._PLC` → placeId on each person as the burial link;
   * the profile UI and tomb panel resolve occupants from that pointer first.
   */
  buriedPersonIds: string[];
};

export type PlacesDocument = {
  places: Record<string, Place>;
};

export type PlaceFormData = {
  kind: PlaceKind;
  name: string;
  cemetery: string;
  address: string;
  notes: string;
  photoUrls: string[];
  buriedPersonIds: string[];
};

/** Ordered photo URLs for a place (empty when none). */
export function getPlacePhotoUrls(place: Place): string[] {
  return (place.photoUrls ?? []).filter((url) => Boolean(url.trim()));
}

/** Primary (first) photo URL, if any. */
export function getPlacePrimaryPhotoUrl(place: Place): string | undefined {
  return getPlacePhotoUrls(place)[0];
}
