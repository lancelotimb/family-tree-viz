"use client";

import { useSyncExternalStore } from "react";
import { getPlacesRevision, subscribePlaces } from "./placesRegistry";

export function usePlacesRevision(): number {
  return useSyncExternalStore(subscribePlaces, getPlacesRevision, getPlacesRevision);
}
