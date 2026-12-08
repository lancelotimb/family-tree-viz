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
import { fetchGedcomForReloadAction, saveGedcomAction } from "@/app/actions/gedcom";
import { parseGedcomEtag } from "@/lib/gedcomEtag";
import { extractGedcomHead, serializeGedcom } from "./gedcomSerialize";
import {
  getFullGraph,
  initializeGraphFromGedcom,
  replaceGraph,
  unionSearchIndex,
} from "./familyGraph";
import {
  addPersonToGraph,
  addMarriageToGraph,
  addMediaToGraph,
  addOtherSourceInGraph,
  cloneGraph,
  generateActMediaId,
  generateMediaId,
  removeEventActFromGraph,
  removeOtherSourceInGraph,
  setBirthActInGraph,
  setBurialActInGraph,
  setDeathActInGraph,
  setMarriageActInGraph,
  setOtherSourceMediaInGraph,
  type AddMarriageFormData,
  type EventCitationData,
  type MediaFormData,
  type OtherSourceFormData,
  type PersonFormData,
  type RemoveUnionFormData,
  type UnionFormData,
  removeMediaFromGraph,
  removeUnionFromGraph,
  updateBirthCitationInGraph,
  updateDeathCitationInGraph,
  updateMarriageCitationInGraph,
  updateMediaInGraph,
  updateOtherSourceInGraph,
  updatePersonAvatarInGraph,
  updatePersonInGraph,
  updateUnionInGraph,
} from "./graphMutations";
import { GedcomSyncBanner } from "./GedcomSyncBanner";
import { useGedcomVersionPoll } from "./useGedcomVersionPoll";
import { useGraphRevision } from "./useGraphRevision";

type FamilyGraphContextValue = {
  adminMode: boolean;
  graphReady: boolean;
  saving: boolean;
  saveError: string | null;
  saveConflict: boolean;
  remoteUpdateAvailable: boolean;
  reloading: boolean;
  reloadFromServer: () => Promise<void>;
  saveGedcom: () => Promise<boolean>;
  updatePerson: (personId: string, data: PersonFormData) => Promise<boolean>;
  updateAvatar: (personId: string, avatarUrl: string) => Promise<boolean>;
  addPerson: (data: PersonFormData) => Promise<string | null>;
  addMedia: (mediaId: string, data: MediaFormData) => Promise<boolean>;
  updateMedia: (mediaId: string, data: Partial<MediaFormData>) => Promise<boolean>;
  removeMedia: (mediaId: string) => Promise<boolean>;
  setBirthAct: (personId: string, mediaId: string, url: string, legend: string) => Promise<boolean>;
  setDeathAct: (personId: string, mediaId: string, url: string, legend: string) => Promise<boolean>;
  setMarriageAct: (unionId: string, mediaId: string, url: string, legend: string) => Promise<boolean>;
  setBurialAct: (personId: string, mediaId: string, url: string, legend: string) => Promise<boolean>;
  updateBirthCitation: (personId: string, citation: EventCitationData) => Promise<boolean>;
  updateDeathCitation: (personId: string, citation: EventCitationData) => Promise<boolean>;
  updateMarriageCitation: (unionId: string, citation: EventCitationData) => Promise<boolean>;
  addOtherSource: (
    personId: string,
    data: OtherSourceFormData,
    media?: { mediaId: string; url: string; legend?: string },
  ) => Promise<{ ok: boolean; error?: string }>;
  updateOtherSource: (
    personId: string,
    index: number,
    data: OtherSourceFormData,
  ) => Promise<{ ok: boolean; error?: string }>;
  removeOtherSource: (personId: string, index: number) => Promise<boolean>;
  setOtherSourceMedia: (
    personId: string,
    index: number,
    mediaId: string,
    url: string,
    legend: string,
  ) => Promise<boolean>;
  removeEventAct: (mediaId: string) => Promise<boolean>;
  updateUnion: (unionId: string, data: UnionFormData) => Promise<{ ok: boolean; error?: string }>;
  removeUnion: (unionId: string, data: RemoveUnionFormData) => Promise<{ ok: boolean; error?: string }>;
  addMarriage: (data: AddMarriageFormData) => Promise<{ ok: boolean; unionId?: string; error?: string }>;
  generateMediaId: () => string;
  generateActMediaId: () => string;
};

const FamilyGraphContext = createContext<FamilyGraphContextValue | null>(null);

type FamilyGraphProviderProps = {
  children: ReactNode;
  initialGedcom: string;
  initialGedcomVersion: string;
  adminMode?: boolean;
};

export function FamilyGraphProvider({
  children,
  initialGedcom,
  initialGedcomVersion,
  adminMode = false,
}: FamilyGraphProviderProps) {
  const [graphReady, setGraphReady] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveConflict, setSaveConflict] = useState(false);
  const [remoteUpdateAvailable, setRemoteUpdateAvailable] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [gedcomHead, setGedcomHead] = useState(() => extractGedcomHead(initialGedcom));
  const serverVersionRef = useRef(initialGedcomVersion);
  const autoReloadingRef = useRef(false);

  useLayoutEffect(() => {
    initializeGraphFromGedcom(initialGedcom);
    setGedcomHead(extractGedcomHead(initialGedcom));
    serverVersionRef.current = initialGedcomVersion;
    setSaveConflict(false);
    setRemoteUpdateAvailable(false);
    setGraphReady(true);
  }, [initialGedcom, initialGedcomVersion]);

  const applyReloadedGedcom = useCallback((content: string, version: string) => {
    initializeGraphFromGedcom(content);
    setGedcomHead(extractGedcomHead(content));
    serverVersionRef.current = version;
    setSaveConflict(false);
    setRemoteUpdateAvailable(false);
    setSaveError(null);
  }, []);

  const reloadFromServer = useCallback(async () => {
    if (reloading || autoReloadingRef.current) return;
    setReloading(true);
    try {
      if (adminMode) {
        const result = await fetchGedcomForReloadAction();
        if (!result.ok) {
          setSaveError(result.error);
          return;
        }
        applyReloadedGedcom(result.content, result.version);
        return;
      }

      const response = await fetch("/api/gedcom", { cache: "no-store" });
      if (!response.ok) {
        setSaveError("Échec du chargement de l'arbre généalogique.");
        return;
      }
      const content = await response.text();
      const version = parseGedcomEtag(response.headers.get("etag"));
      if (!version) {
        setSaveError("Version GEDCOM introuvable.");
        return;
      }
      applyReloadedGedcom(content, version);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Échec du chargement de l'arbre généalogique.";
      setSaveError(message);
    } finally {
      setReloading(false);
      autoReloadingRef.current = false;
    }
  }, [adminMode, applyReloadedGedcom, reloading]);

  const handleRemoteUpdate = useCallback(
    (_remoteVersion: string) => {
      if (adminMode) {
        setRemoteUpdateAvailable(true);
        return;
      }
      if (autoReloadingRef.current) return;
      autoReloadingRef.current = true;
      void reloadFromServer();
    },
    [adminMode, reloadFromServer],
  );

  useGedcomVersionPoll({
    enabled: graphReady,
    adminMode,
    saving,
    serverVersionRef,
    onRemoteUpdate: handleRemoteUpdate,
  });

  const persistGraph = useCallback(async () => {
    setSaving(true);
    setSaveError(null);
    try {
      const text = serializeGedcom(getFullGraph(), gedcomHead);
      const result = await saveGedcomAction(text, serverVersionRef.current);
      if (!result.ok) {
        if (result.conflict) {
          setSaveConflict(true);
          if (result.version) {
            serverVersionRef.current = result.version;
          }
        }
        throw new Error(result.error);
      }
      serverVersionRef.current = result.version;
      setSaveConflict(false);
      setRemoteUpdateAvailable(false);

      if (adminMode) {
        const reloadResult = await fetchGedcomForReloadAction();
        if (reloadResult.ok) {
          applyReloadedGedcom(reloadResult.content, reloadResult.version);
        }
      }

      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Échec de l'enregistrement du fichier GEDCOM";
      setSaveError(message);
      return false;
    } finally {
      setSaving(false);
    }
  }, [adminMode, applyReloadedGedcom, gedcomHead]);

  const updatePerson = useCallback(
    async (personId: string, data: PersonFormData) => {
      const next = updatePersonInGraph(getFullGraph(), personId, data);
      replaceGraph(next);
      return persistGraph();
    },
    [persistGraph],
  );

  const updateAvatar = useCallback(
    async (personId: string, avatarUrl: string) => {
      const next = updatePersonAvatarInGraph(getFullGraph(), personId, avatarUrl);
      replaceGraph(next);
      return persistGraph();
    },
    [persistGraph],
  );

  const addPerson = useCallback(
    async (data: PersonFormData) => {
      const { graph: next, personId } = addPersonToGraph(cloneGraph(getFullGraph()), data);
      replaceGraph(next);
      const ok = await persistGraph();
      return ok ? personId : null;
    },
    [persistGraph],
  );

  const addMedia = useCallback(
    async (mediaId: string, data: MediaFormData) => {
      const next = addMediaToGraph(getFullGraph(), mediaId, data);
      replaceGraph(next);
      return persistGraph();
    },
    [persistGraph],
  );

  const updateMedia = useCallback(
    async (mediaId: string, data: Partial<MediaFormData>) => {
      const next = updateMediaInGraph(getFullGraph(), mediaId, data);
      replaceGraph(next);
      return persistGraph();
    },
    [persistGraph],
  );

  const removeMedia = useCallback(
    async (mediaId: string) => {
      const next = removeMediaFromGraph(getFullGraph(), mediaId);
      replaceGraph(next);
      return persistGraph();
    },
    [persistGraph],
  );

  const setBirthAct = useCallback(
    async (personId: string, mediaId: string, url: string, legend: string) => {
      const next = setBirthActInGraph(getFullGraph(), personId, mediaId, url, legend);
      replaceGraph(next);
      return persistGraph();
    },
    [persistGraph],
  );

  const setDeathAct = useCallback(
    async (personId: string, mediaId: string, url: string, legend: string) => {
      const next = setDeathActInGraph(getFullGraph(), personId, mediaId, url, legend);
      replaceGraph(next);
      return persistGraph();
    },
    [persistGraph],
  );

  const setMarriageAct = useCallback(
    async (unionId: string, mediaId: string, url: string, legend: string) => {
      const next = setMarriageActInGraph(getFullGraph(), unionId, mediaId, url, legend);
      replaceGraph(next);
      return persistGraph();
    },
    [persistGraph],
  );

  const setBurialAct = useCallback(
    async (personId: string, mediaId: string, url: string, legend: string) => {
      const next = setBurialActInGraph(getFullGraph(), personId, mediaId, url, legend);
      replaceGraph(next);
      return persistGraph();
    },
    [persistGraph],
  );

  const updateBirthCitation = useCallback(
    async (personId: string, citation: EventCitationData) => {
      const next = updateBirthCitationInGraph(getFullGraph(), personId, citation);
      replaceGraph(next);
      return persistGraph();
    },
    [persistGraph],
  );

  const updateDeathCitation = useCallback(
    async (personId: string, citation: EventCitationData) => {
      const next = updateDeathCitationInGraph(getFullGraph(), personId, citation);
      replaceGraph(next);
      return persistGraph();
    },
    [persistGraph],
  );

  const updateMarriageCitation = useCallback(
    async (unionId: string, citation: EventCitationData) => {
      const next = updateMarriageCitationInGraph(getFullGraph(), unionId, citation);
      replaceGraph(next);
      return persistGraph();
    },
    [persistGraph],
  );

  const addOtherSource = useCallback(
    async (
      personId: string,
      data: OtherSourceFormData,
      media?: { mediaId: string; url: string; legend?: string },
    ) => {
      const result = addOtherSourceInGraph(getFullGraph(), personId, data, media);
      if ("error" in result) {
        return { ok: false, error: result.error };
      }
      replaceGraph(result);
      const ok = await persistGraph();
      return ok
        ? { ok: true }
        : { ok: false, error: "Échec de l'enregistrement du fichier GEDCOM." };
    },
    [persistGraph],
  );

  const updateOtherSource = useCallback(
    async (personId: string, index: number, data: OtherSourceFormData) => {
      const result = updateOtherSourceInGraph(getFullGraph(), personId, index, data);
      if ("error" in result) {
        return { ok: false, error: result.error };
      }
      replaceGraph(result);
      const ok = await persistGraph();
      return ok
        ? { ok: true }
        : { ok: false, error: "Échec de l'enregistrement du fichier GEDCOM." };
    },
    [persistGraph],
  );

  const removeOtherSource = useCallback(
    async (personId: string, index: number) => {
      const next = removeOtherSourceInGraph(getFullGraph(), personId, index);
      replaceGraph(next);
      return persistGraph();
    },
    [persistGraph],
  );

  const setOtherSourceMedia = useCallback(
    async (
      personId: string,
      index: number,
      mediaId: string,
      url: string,
      legend: string,
    ) => {
      const next = setOtherSourceMediaInGraph(
        getFullGraph(),
        personId,
        index,
        mediaId,
        url,
        legend,
      );
      replaceGraph(next);
      return persistGraph();
    },
    [persistGraph],
  );

  const removeEventAct = useCallback(
    async (mediaId: string) => {
      const next = removeEventActFromGraph(getFullGraph(), mediaId);
      replaceGraph(next);
      return persistGraph();
    },
    [persistGraph],
  );

  const updateUnion = useCallback(
    async (unionId: string, data: UnionFormData) => {
      const result = updateUnionInGraph(getFullGraph(), unionId, data);
      if ("error" in result) {
        return { ok: false, error: result.error };
      }
      replaceGraph(result);
      const ok = await persistGraph();
      return ok ? { ok: true } : { ok: false, error: "Échec de l'enregistrement du fichier GEDCOM." };
    },
    [persistGraph],
  );

  const removeUnion = useCallback(
    async (unionId: string, data: RemoveUnionFormData) => {
      const result = removeUnionFromGraph(getFullGraph(), unionId, data);
      if ("error" in result) {
        return { ok: false, error: result.error };
      }
      replaceGraph(result);
      const ok = await persistGraph();
      return ok ? { ok: true } : { ok: false, error: "Échec de l'enregistrement du fichier GEDCOM." };
    },
    [persistGraph],
  );

  const addMarriage = useCallback(
    async (data: AddMarriageFormData) => {
      const result = addMarriageToGraph(cloneGraph(getFullGraph()), data);
      if ("error" in result) {
        return { ok: false, error: result.error };
      }
      replaceGraph(result.graph);
      const ok = await persistGraph();
      return ok
        ? { ok: true, unionId: result.unionId }
        : { ok: false, error: "Échec de l'enregistrement du fichier GEDCOM." };
    },
    [persistGraph],
  );

  const nextMediaId = useCallback(() => generateMediaId(getFullGraph()), []);
  const nextActMediaId = useCallback(() => generateActMediaId(getFullGraph()), []);

  const value = useMemo<FamilyGraphContextValue>(
    () => ({
      adminMode,
      graphReady,
      saving,
      saveError,
      saveConflict,
      remoteUpdateAvailable,
      reloading,
      reloadFromServer,
      saveGedcom: persistGraph,
      updatePerson,
      updateAvatar,
      addPerson,
      addMedia,
      updateMedia,
      removeMedia,
      setBirthAct,
      setDeathAct,
      setMarriageAct,
      setBurialAct,
      updateBirthCitation,
      updateDeathCitation,
      updateMarriageCitation,
      addOtherSource,
      updateOtherSource,
      removeOtherSource,
      setOtherSourceMedia,
      removeEventAct,
      updateUnion,
      removeUnion,
      addMarriage,
      generateMediaId: nextMediaId,
      generateActMediaId: nextActMediaId,
    }),
    [
      adminMode,
      graphReady,
      saving,
      saveError,
      saveConflict,
      remoteUpdateAvailable,
      reloading,
      reloadFromServer,
      persistGraph,
      updatePerson,
      updateAvatar,
      addPerson,
      addMedia,
      updateMedia,
      removeMedia,
      setBirthAct,
      setDeathAct,
      setMarriageAct,
      setBurialAct,
      updateBirthCitation,
      updateDeathCitation,
      updateMarriageCitation,
      addOtherSource,
      updateOtherSource,
      removeOtherSource,
      setOtherSourceMedia,
      removeEventAct,
      updateUnion,
      removeUnion,
      addMarriage,
      nextMediaId,
      nextActMediaId,
    ],
  );

  return (
    <FamilyGraphContext.Provider value={value}>
      <GedcomSyncBanner />
      {children}
    </FamilyGraphContext.Provider>
  );
}

export function useFamilyGraphAdmin(): FamilyGraphContextValue {
  const context = useContext(FamilyGraphContext);
  if (!context) {
    return {
      adminMode: false,
      graphReady: false,
      saving: false,
      saveError: null,
      saveConflict: false,
      remoteUpdateAvailable: false,
      reloading: false,
      reloadFromServer: async () => {},
      saveGedcom: async () => false,
      updatePerson: async () => false,
      updateAvatar: async () => false,
      addPerson: async () => null,
      addMedia: async () => false,
      updateMedia: async () => false,
      removeMedia: async () => false,
      setBirthAct: async () => false,
      setDeathAct: async () => false,
      setMarriageAct: async () => false,
      setBurialAct: async () => false,
      updateBirthCitation: async () => false,
      updateDeathCitation: async () => false,
      updateMarriageCitation: async () => false,
      addOtherSource: async () => ({ ok: false }),
      updateOtherSource: async () => ({ ok: false }),
      removeOtherSource: async () => false,
      setOtherSourceMedia: async () => false,
      removeEventAct: async () => false,
      updateUnion: async () => ({ ok: false }),
      removeUnion: async () => ({ ok: false }),
      addMarriage: async () => ({ ok: false }),
      generateMediaId: () => "M_photo_1",
      generateActMediaId: () => "M_act_1",
    };
  }
  return context;
}

export function useUnionOptions() {
  const revision = useGraphRevision();
  return useMemo(
    () =>
      unionSearchIndex.map((union) => ({
        id: union.id,
        label: union.label,
      })),
    [revision],
  );
}
