"use client";

import { useId, useState } from "react";
import { ArrowUp, ImagePlus, Loader2, Star, Trash2, X } from "lucide-react";
import { PersonTagPicker } from "./PersonTagPicker";
import { usePlaces } from "./PlacesContext";
import { placeToFormData } from "./placesRegistry";
import { PLACE_KIND_LABELS, type Place, type PlaceFormData, type PlaceKind } from "./placeTypes";
import { uploadMediaFile } from "@/lib/uploadMediaClient";

const inputClass =
  "mt-1 w-full rounded-lg border border-[#e8dfd0] bg-white px-3 py-2 text-sm text-[#3d3428] placeholder:text-[#c4b49a] focus:border-[#a8957a] focus:outline-none focus:ring-1 focus:ring-[#a8957a]";

type PlaceEditorDialogProps = {
  open: boolean;
  /** `null` = create; otherwise edit this place. */
  place: Place | null;
  onClose: () => void;
  onSaved?: (place: Place) => void;
};

function emptyForm(): PlaceFormData {
  return {
    kind: "tombeau",
    name: "",
    cemetery: "",
    address: "",
    notes: "",
    photoUrls: [],
    buriedPersonIds: [],
  };
}

export function PlaceEditorDialog({ open, place, onClose, onSaved }: PlaceEditorDialogProps) {
  const titleId = useId();
  const { upsertPlace, removePlace, placesSaving, placesSaveError } = usePlaces();
  const isNew = place === null;
  const [placeId] = useState(() => place?.id ?? `P${Date.now()}`);
  const [form, setForm] = useState<PlaceFormData>(() =>
    place ? placeToFormData(place) : emptyForm(),
  );
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const updateField = <K extends keyof PlaceFormData>(key: K, value: PlaceFormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const uploadedUrl = await uploadMediaFile(file, "place", {
        mediaId: placeId,
        filename: file.name,
      });
      setForm((prev) => ({
        ...prev,
        photoUrls: [...prev.photoUrls, uploadedUrl],
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'envoi");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const removePhotoAt = (index: number) => {
    setForm((prev) => ({
      ...prev,
      photoUrls: prev.photoUrls.filter((_, i) => i !== index),
    }));
  };

  const makePhotoPrimary = (index: number) => {
    if (index <= 0) return;
    setForm((prev) => {
      const next = [...prev.photoUrls];
      const [selected] = next.splice(index, 1);
      if (!selected) return prev;
      next.unshift(selected);
      return { ...prev, photoUrls: next };
    });
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      setError("Le nom du tombeau est obligatoire.");
      return;
    }
    setError(null);
    const saved = await upsertPlace(isNew ? placeId : place.id, form);
    if (!saved) {
      setError(placesSaveError ?? "Impossible d'enregistrer le lieu.");
      return;
    }
    onSaved?.(saved);
    onClose();
  };

  const handleDelete = async () => {
    if (isNew || !place) return;
    if (!window.confirm(`Supprimer « ${place.name} » ?`)) return;
    const ok = await removePlace(place.id);
    if (ok) onClose();
    else setError(placesSaveError ?? "Impossible de supprimer le lieu.");
  };

  return (
    <>
      <div className="fixed inset-0 z-[80] bg-[#3d3428]/30" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal
        aria-labelledby={titleId}
        className="fixed left-1/2 top-1/2 z-[90] flex max-h-[90dvh] w-full max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-[#e8dfd0] bg-[#fffef9] shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#e8dfd0] px-6 py-5">
          <div>
            <h2 id={titleId} className="font-serif text-xl text-[#3d3428]">
              {isNew ? "Nouveau tombeau" : "Modifier le tombeau"}
            </h2>
            <p className="mt-1 text-sm text-[#8b7d6b]">
              Lieu d&apos;inhumation réutilisable (hors GEDCOM pour l&apos;instant).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[#8b7d6b] transition-colors hover:bg-[#f5efe4] hover:text-[#3d3428]"
            aria-label="Fermer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <label className="block text-sm text-[#5c5244]">
            Type
            <select
              value={form.kind}
              onChange={(e) => updateField("kind", e.target.value as PlaceKind)}
              className={inputClass}
            >
              {(Object.keys(PLACE_KIND_LABELS) as PlaceKind[]).map((kind) => (
                <option key={kind} value={kind}>
                  {PLACE_KIND_LABELS[kind]}
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm text-[#5c5244]">
            Nom
            <input
              type="text"
              value={form.name}
              onChange={(e) => updateField("name", e.target.value)}
              placeholder="ex. Tombeau familial Girard"
              className={inputClass}
            />
          </label>

          <label className="block text-sm text-[#5c5244]">
            Cimetière
            <input
              type="text"
              value={form.cemetery}
              onChange={(e) => updateField("cemetery", e.target.value)}
              placeholder="ex. Cimetière Saint-Pierre, Marseille"
              className={inputClass}
            />
          </label>

          <label className="block text-sm text-[#5c5244]">
            Emplacement exact
            <textarea
              value={form.address}
              onChange={(e) => updateField("address", e.target.value)}
              placeholder="ex. Midi Carré 11, 2e Rangée, Numéro 11"
              rows={2}
              className={inputClass}
            />
          </label>

          <label className="block text-sm text-[#5c5244]">
            Notes
            <textarea
              value={form.notes}
              onChange={(e) => updateField("notes", e.target.value)}
              placeholder="Description du tombeau, historique…"
              rows={4}
              className={inputClass}
            />
          </label>

          <div>
            <p className="text-sm text-[#5c5244]">Photos</p>
            <p className="mt-0.5 text-xs text-[#a8957a]">
              La première photo est la principale (vignette et ouverture).
            </p>
            {form.photoUrls.length > 0 ? (
              <ul className="mt-2 space-y-2">
                {form.photoUrls.map((url, index) => (
                  <li
                    key={`${url}-${index}`}
                    className="overflow-hidden rounded-xl border border-[#e8dfd0] bg-white"
                  >
                    <img src={url} alt="" className="max-h-40 w-full object-cover" />
                    <div className="flex items-center justify-between gap-2 px-3 py-2">
                      <span className="inline-flex items-center gap-1 text-xs text-[#8b7d6b]">
                        {index === 0 ? (
                          <>
                            <Star className="h-3.5 w-3.5 fill-[#a8957a] text-[#a8957a]" aria-hidden />
                            Principale
                          </>
                        ) : (
                          `Photo ${index + 1}`
                        )}
                      </span>
                      <div className="flex items-center gap-1">
                        {index > 0 ? (
                          <button
                            type="button"
                            onClick={() => makePhotoPrimary(index)}
                            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-[#5c5244] hover:bg-[#f5efe4]"
                            title="Définir comme principale"
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden />
                            Principale
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => removePhotoAt(index)}
                          className="rounded-full px-2 py-1 text-xs text-[#8b7d6b] underline hover:text-[#3d3428]"
                        >
                          Retirer
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="mt-2 flex h-28 items-center justify-center rounded-xl border border-dashed border-[#e8dfd0] bg-[#faf6ef]">
                <ImagePlus className="h-8 w-8 text-[#a8957a]" />
              </div>
            )}
            <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#e8dfd0] bg-white px-3 py-1.5 text-sm text-[#5c5244] hover:bg-[#f5efe4]">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
              Ajouter une photo
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleFileChange(e)}
                disabled={uploading || placesSaving}
              />
            </label>
          </div>

          <div>
            <p className="mb-2 text-sm text-[#5c5244]">Personnes inhumées</p>
            <PersonTagPicker
              taggedPersonIds={form.buriedPersonIds}
              onChange={(ids) => updateField("buriedPersonIds", ids)}
              searchLabel="Ajouter une personne inhumée"
              searchPlaceholder="Rechercher une personne…"
              emptyLabel="Personne n'est encore liée à ce tombeau."
            />
          </div>

          {error ? <p className="text-sm text-red-700">{error}</p> : null}
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-[#e8dfd0] px-6 py-4">
          {!isNew ? (
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={placesSaving}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-red-700 hover:bg-red-50 disabled:opacity-50"
            >
              <Trash2 className="h-4 w-4" />
              Supprimer
            </button>
          ) : (
            <span />
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-sm text-[#8b7d6b] hover:bg-[#f5efe4]"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={placesSaving || uploading}
              className="inline-flex items-center gap-2 rounded-full bg-[#5a7a5a] px-4 py-2 text-sm font-medium text-white hover:bg-[#4a6a4a] disabled:opacity-50"
            >
              {placesSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Enregistrer
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
