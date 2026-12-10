import { getIndividual, getFullGraph } from "./familyGraph";
import type { Individual } from "./types";
import type { Place, PlaceFormData, PlacesDocument } from "./placeTypes";

let places: Record<string, Place> = {};
let revision = 0;
const listeners = new Set<() => void>();

function bumpRevision() {
  revision += 1;
  for (const listener of listeners) listener();
}

export function subscribePlaces(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getPlacesRevision(): number {
  return revision;
}

export function getPlaces(): Record<string, Place> {
  return places;
}

export function getPlace(id: string): Place | null {
  return places[id] ?? null;
}

export function getAllPlaces(): Place[] {
  return Object.values(places).sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

/**
 * Place linked from this person's burial (`BURI._PLC`), with fallback to the
 * place-side buriedPersonIds list.
 */
export function getPlaceForPersonBurial(personId: string): Place | null {
  const person = getIndividual(personId);
  const linkedId = person?.burial?.placeId?.trim();
  if (linkedId && places[linkedId]) return places[linkedId];
  return getAllPlaces().find((place) => place.buriedPersonIds.includes(personId)) ?? null;
}

/** @deprecated Prefer {@link getPlaceForPersonBurial} — kept for callers expecting an array. */
export function getPlacesForPerson(personId: string): Place[] {
  const place = getPlaceForPersonBurial(personId);
  return place ? [place] : [];
}

/** People whose burial points at this place (GEDCOM `_PLC`), else buriedPersonIds. */
export function getPeopleBuriedAtPlace(placeId: string): Individual[] {
  const fromBurials = Object.values(getFullGraph().individuals).filter(
    (person) => person.burial?.placeId?.trim() === placeId,
  );
  if (fromBurials.length > 0) {
    return fromBurials.sort((a, b) => {
      const yearA = a.death?.year ?? a.birth.year ?? 9999;
      const yearB = b.death?.year ?? b.birth.year ?? 9999;
      return yearA - yearB;
    });
  }
  const place = places[placeId];
  if (!place) return [];
  return place.buriedPersonIds
    .map((id) => getIndividual(id))
    .filter((person): person is Individual => person !== null)
    .sort((a, b) => {
      const yearA = a.death?.year ?? a.birth.year ?? 9999;
      const yearB = b.death?.year ?? b.birth.year ?? 9999;
      return yearA - yearB;
    });
}

export function replacePlaces(document: PlacesDocument): void {
  places = { ...document.places };
  bumpRevision();
}

export function getPlacesDocument(): PlacesDocument {
  return { places: { ...places } };
}

function nextPlaceId(): string {
  let n = Object.keys(places).length + 1;
  while (places[`P${n}`]) n += 1;
  return `P${n}`;
}

function normalizeForm(data: PlaceFormData): Omit<Place, "id"> {
  const photoUrls = normalizePhotoUrls(data.photoUrls);
  return {
    kind: data.kind,
    name: data.name.trim(),
    ...(data.cemetery.trim() ? { cemetery: data.cemetery.trim() } : {}),
    ...(data.address.trim() ? { address: data.address.trim() } : {}),
    ...(data.notes.trim() ? { notes: data.notes.trim() } : {}),
    ...(photoUrls.length > 0 ? { photoUrls } : {}),
    buriedPersonIds: [...new Set(data.buriedPersonIds.filter(Boolean))],
  };
}

function normalizePhotoUrls(urls: string[]): string[] {
  return [...new Set(urls.map((url) => url.trim()).filter(Boolean))];
}

export function upsertPlaceInRegistry(
  placeId: string | null,
  data: PlaceFormData,
): Place | null {
  const name = data.name.trim();
  if (!name) return null;
  const id = placeId?.trim() || nextPlaceId();
  const place: Place = { id, ...normalizeForm(data) };
  places = { ...places, [id]: place };
  bumpRevision();
  return place;
}

export function removePlaceFromRegistry(placeId: string): boolean {
  if (!places[placeId]) return false;
  const next = { ...places };
  delete next[placeId];
  places = next;
  bumpRevision();
  return true;
}

export function placeToFormData(place: Place): PlaceFormData {
  // Prefer people linked via GEDCOM `BURI._PLC`, then merge place-side ids so
  // the editor matches the tomb panel (which resolves occupants the same way).
  const buriedPersonIds = [
    ...new Set([
      ...getPeopleBuriedAtPlace(place.id).map((person) => person.id),
      ...place.buriedPersonIds,
    ]),
  ];
  return {
    kind: place.kind,
    name: place.name,
    cemetery: place.cemetery ?? "",
    address: place.address ?? "",
    notes: place.notes ?? "",
    photoUrls: [...(place.photoUrls ?? [])],
    buriedPersonIds,
  };
}
