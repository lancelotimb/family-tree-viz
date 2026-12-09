"use client";

import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { fetchPlacesForReloadAction, savePlacesAction } from "@/app/actions/places";
import type { Place, PlaceFormData, PlacesDocument } from "./placeTypes";
import {
  getPlacesDocument,
  removePlaceFromRegistry,
  replacePlaces,
  upsertPlaceInRegistry,
} from "./placesRegistry";

type PlacesContextValue = {
  placesReady: boolean;
  placesSaving: boolean;
  placesSaveError: string | null;
  upsertPlace: (placeId: string | null, data: PlaceFormData) => Promise<Place | null>;
  removePlace: (placeId: string) => Promise<boolean>;
  reloadPlaces: () => Promise<void>;
};

const PlacesContext = createContext<PlacesContextValue | null>(null);

type PlacesProviderProps = {
  children: ReactNode;
  initialPlaces: PlacesDocument;
  initialPlacesVersion: string;
  adminMode?: boolean;
};

export function PlacesProvider({
  children,
  initialPlaces,
  initialPlacesVersion,
  adminMode = false,
}: PlacesProviderProps) {
  const [placesReady, setPlacesReady] = useState(false);
  const [placesSaving, setPlacesSaving] = useState(false);
  const [placesSaveError, setPlacesSaveError] = useState<string | null>(null);
  const serverVersionRef = useRef(initialPlacesVersion);

  useLayoutEffect(() => {
    replacePlaces(initialPlaces);
    serverVersionRef.current = initialPlacesVersion;
    setPlacesReady(true);
  }, [initialPlaces, initialPlacesVersion]);

  const persistPlaces = useCallback(async () => {
    if (!adminMode) return false;
    setPlacesSaving(true);
    setPlacesSaveError(null);
    try {
      const result = await savePlacesAction(getPlacesDocument(), serverVersionRef.current);
      if (!result.ok) {
        setPlacesSaveError(result.error);
        if (result.conflict && result.version) {
          serverVersionRef.current = result.version;
        }
        return false;
      }
      serverVersionRef.current = result.version;
      return true;
    } catch (error) {
      setPlacesSaveError(error instanceof Error ? error.message : "Échec de l'enregistrement");
      return false;
    } finally {
      setPlacesSaving(false);
    }
  }, [adminMode]);

  const reloadPlaces = useCallback(async () => {
    try {
      if (adminMode) {
        const result = await fetchPlacesForReloadAction();
        if (!result.ok) {
          setPlacesSaveError(result.error);
          return;
        }
        replacePlaces(result.document);
        serverVersionRef.current = result.version;
        setPlacesSaveError(null);
        return;
      }
      const response = await fetch("/api/places", { cache: "no-store" });
      if (!response.ok) {
        setPlacesSaveError("Impossible de recharger les lieux.");
        return;
      }
      const text = await response.text();
      const document = JSON.parse(text) as PlacesDocument;
      replacePlaces(document);
      const version = response.headers.get("X-Places-Version");
      if (version) serverVersionRef.current = version;
      setPlacesSaveError(null);
    } catch (error) {
      setPlacesSaveError(error instanceof Error ? error.message : "Échec du rechargement");
    }
  }, [adminMode]);

  const upsertPlace = useCallback(
    async (placeId: string | null, data: PlaceFormData) => {
      const previous = getPlacesDocument();
      const place = upsertPlaceInRegistry(placeId, data);
      if (!place) {
        setPlacesSaveError("Le nom du lieu est obligatoire.");
        return null;
      }
      const ok = await persistPlaces();
      if (!ok) {
        replacePlaces(previous);
        return null;
      }
      return place;
    },
    [persistPlaces],
  );

  const removePlace = useCallback(
    async (placeId: string) => {
      const previous = getPlacesDocument();
      if (!removePlaceFromRegistry(placeId)) return false;
      const ok = await persistPlaces();
      if (!ok) {
        replacePlaces(previous);
        return false;
      }
      return true;
    },
    [persistPlaces],
  );

  const value = useMemo(
    () => ({
      placesReady,
      placesSaving,
      placesSaveError,
      upsertPlace,
      removePlace,
      reloadPlaces,
    }),
    [placesReady, placesSaving, placesSaveError, upsertPlace, removePlace, reloadPlaces],
  );

  return <PlacesContext.Provider value={value}>{children}</PlacesContext.Provider>;
}

export function usePlaces(): PlacesContextValue {
  const ctx = useContext(PlacesContext);
  if (!ctx) {
    return {
      placesReady: true,
      placesSaving: false,
      placesSaveError: null,
      upsertPlace: async () => null,
      removePlace: async () => false,
      reloadPlaces: async () => undefined,
    };
  }
  return ctx;
}
