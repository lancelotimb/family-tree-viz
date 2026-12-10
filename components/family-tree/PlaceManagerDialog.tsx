"use client";

import { useMemo, useState } from "react";
import { Landmark, Pencil, Plus, Search, X } from "lucide-react";
import { PlaceEditorDialog } from "./PlaceEditorDialog";
import {
  getAllPlaces,
  getPeopleBuriedAtPlace,
  getPlace,
} from "./placesRegistry";
import {
  getPlacePrimaryPhotoUrl,
  PLACE_KIND_LABELS,
  type Place,
} from "./placeTypes";
import { normalizeSearchText } from "./personUtils";
import { useGraphRevision } from "./useGraphRevision";
import { usePlacesRevision } from "./usePlacesRevision";

function placeMatchesSearch(place: Place, query: string): boolean {
  const trimmed = query.trim();
  if (!trimmed) return true;

  const normalized = normalizeSearchText(trimmed);
  const haystacks = [
    place.name,
    place.cemetery ?? "",
    place.address ?? "",
    place.notes ?? "",
    PLACE_KIND_LABELS[place.kind],
  ];

  if (haystacks.some((text) => normalizeSearchText(text).includes(normalized))) {
    return true;
  }

  return getPeopleBuriedAtPlace(place.id).some((person) =>
    normalizeSearchText(person.name).includes(normalized),
  );
}

type PlaceManagerDialogProps = {
  open: boolean;
  onClose: () => void;
  onOpenPlace?: (placeId: string) => void;
};

export function PlaceManagerDialog({
  open,
  onClose,
  onOpenPlace,
}: PlaceManagerDialogProps) {
  const placesRevision = usePlacesRevision();
  const graphRevision = useGraphRevision();
  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  void placesRevision;
  void graphRevision;

  const places = useMemo(() => getAllPlaces(), [placesRevision]);
  const filteredPlaces = useMemo(
    () => places.filter((place) => placeMatchesSearch(place, searchQuery)),
    [places, searchQuery, graphRevision],
  );

  const editingPlace =
    editingId === "new" ? null : editingId ? getPlace(editingId) : null;
  const editorOpen = editingId !== null && (editingId === "new" || editingPlace !== null);

  const handleClose = () => {
    setEditingId(null);
    setSearchQuery("");
    onClose();
  };

  const handleEditorClose = () => {
    setEditingId(null);
  };

  const handleSaved = (place: Place) => {
    const wasNew = editingId === "new";
    setEditingId(null);
    if (wasNew) {
      onOpenPlace?.(place.id);
      handleClose();
    }
  };

  if (!open) return null;

  return (
    <>
      <div className="fixed inset-0 z-[60] bg-[#3d3428]/30" onClick={handleClose} aria-hidden />
      <div
        role="dialog"
        aria-modal
        aria-labelledby="place-manager-title"
        className="fixed left-1/2 top-1/2 z-[70] flex max-h-[90dvh] w-full max-w-2xl -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[#e8dfd0] bg-[#fffef9] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#e8dfd0] px-6 py-5">
          <div>
            <h2 id="place-manager-title" className="font-serif text-xl text-[#3d3428]">
              Gérer les tombeaux
            </h2>
            <p className="mt-1 text-sm text-[#8b7d6b]">
              Parcourez les lieux d&apos;inhumation déjà créés, puis ouvrez-en un ou
              ajoutez-en un nouveau.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-full p-2 text-[#8b7d6b] transition-colors hover:bg-[#f5efe4] hover:text-[#3d3428]"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => setEditingId("new")}
              className="inline-flex items-center gap-2 rounded-full bg-[#5a7a5a] px-4 py-2 text-sm font-medium text-white hover:bg-[#4a6a4a]"
            >
              <Plus className="h-4 w-4" />
              Ajouter un tombeau
            </button>

            {places.length > 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-[#e8dfd0] bg-white px-3 py-2 shadow-sm sm:min-w-[16rem] sm:flex-1 sm:max-w-xs">
                <Search className="h-3.5 w-3.5 shrink-0 text-[#a8957a]" aria-hidden />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher un tombeau..."
                  className="min-w-0 flex-1 bg-transparent text-sm text-[#3d3428] outline-none placeholder:text-[#a8957a]/70"
                  aria-label="Rechercher un tombeau"
                />
                {searchQuery ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="rounded-full p-0.5 text-[#a8957a] hover:bg-[#f5efe4] hover:text-[#3d3428]"
                    aria-label="Effacer la recherche"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {places.length === 0 ? (
            <p className="text-sm text-[#8b7d6b]">Aucun tombeau pour le moment.</p>
          ) : filteredPlaces.length === 0 ? (
            <p className="text-sm text-[#8b7d6b]">
              Aucun tombeau ne correspond à « {searchQuery.trim()} ».
            </p>
          ) : (
            <ul className="space-y-3">
              {filteredPlaces.map((place) => {
                const photoUrl = getPlacePrimaryPhotoUrl(place);
                const buriedCount = getPeopleBuriedAtPlace(place.id).length;
                return (
                  <li
                    key={place.id}
                    className="flex gap-3 rounded-xl border border-[#e8dfd0] bg-[#faf6ef] p-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onOpenPlace?.(place.id);
                        handleClose();
                      }}
                      className="flex min-w-0 flex-1 gap-3 text-left"
                    >
                      {photoUrl ? (
                        <img
                          src={photoUrl}
                          alt=""
                          className="h-16 w-16 shrink-0 rounded-lg border border-[#e8dfd0] object-cover"
                        />
                      ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-[#e8dfd0] bg-white text-[#c4b49a]">
                          <Landmark className="h-6 w-6" aria-hidden />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-[#3d3428]">
                          {place.name}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-[#8b7d6b]">
                          {place.cemetery?.trim() || PLACE_KIND_LABELS[place.kind]}
                        </p>
                        <p className="mt-1 text-xs text-[#8b7d6b]">
                          {buriedCount} personne{buriedCount === 1 ? "" : "s"} inhumée
                          {buriedCount === 1 ? "" : "s"}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(place.id)}
                      className="shrink-0 self-start rounded-full p-2 text-[#8b7d6b] hover:bg-[#f0e8da] hover:text-[#3d3428]"
                      aria-label={`Modifier ${place.name}`}
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {editorOpen ? (
        <PlaceEditorDialog
          key={editingId === "new" ? "new-place" : editingId}
          open={editorOpen}
          place={editingPlace}
          onClose={handleEditorClose}
          onSaved={handleSaved}
        />
      ) : null}
    </>
  );
}
