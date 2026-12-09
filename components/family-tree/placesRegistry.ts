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

/** Places that list this person among the buried. */
export function getPlacesForPerson(personId: string): Place[] {
  return getAllPlaces().filter((place) => place.buriedPersonIds.includes(personId));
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
  return {
    kind: data.kind,
    name: data.name.trim(),
    ...(data.cemetery.trim() ? { cemetery: data.cemetery.trim() } : {}),
    ...(data.address.trim() ? { address: data.address.trim() } : {}),
    ...(data.notes.trim() ? { notes: data.notes.trim() } : {}),
    ...(data.photoUrl.trim() ? { photoUrl: data.photoUrl.trim() } : {}),
    buriedPersonIds: [...new Set(data.buriedPersonIds.filter(Boolean))],
  };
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
  return {
    kind: place.kind,
    name: place.name,
    cemetery: place.cemetery ?? "",
    address: place.address ?? "",
    notes: place.notes ?? "",
    photoUrl: place.photoUrl ?? "",
    buriedPersonIds: [...place.buriedPersonIds],
  };
}
