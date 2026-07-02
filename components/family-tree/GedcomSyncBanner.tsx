"use client";

import { useFamilyGraphAdmin } from "./FamilyGraphContext";

export function GedcomSyncBanner() {
  const { adminMode, remoteUpdateAvailable, saveConflict, reloading, reloadFromServer } =
    useFamilyGraphAdmin();

  if (!adminMode || (!remoteUpdateAvailable && !saveConflict)) {
    return null;
  }

  const message = saveConflict
    ? "Vos modifications n'ont pas pu être enregistrées : l'arbre a été modifié ailleurs."
    : "L'arbre généalogique a été mis à jour ailleurs.";

  return (
    <div className="pointer-events-auto fixed inset-x-0 top-0 z-50 flex items-center justify-center gap-3 bg-amber-100 px-4 py-2 text-sm text-amber-950 shadow-sm">
      <p>{message}</p>
      <button
        type="button"
        onClick={() => void reloadFromServer()}
        disabled={reloading}
        className="rounded border border-amber-700 bg-white px-3 py-1 font-medium hover:bg-amber-50 disabled:opacity-60"
      >
        {reloading ? "Rechargement..." : "Recharger"}
      </button>
    </div>
  );
}
