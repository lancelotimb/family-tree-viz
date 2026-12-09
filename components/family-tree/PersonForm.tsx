"use client";

import { useEffect, useId, useState } from "react";
import { ChevronDown, Loader2, Plus, Trash2 } from "lucide-react";
import { EventActButton } from "./EventActButton";
import { FullscreenImageViewer } from "./FullscreenImageViewer";
import type { PersonFormData, ResidenceFormData } from "./graphMutations";
import { ACT_LEGENDS, emptyResidenceForm, individualToFormData } from "./graphMutations";
import type { Individual } from "./types";
import { useFamilyGraphAdmin, useUnionOptions } from "./FamilyGraphContext";
import { useGraphRevision } from "./useGraphRevision";

function hasBurialFormData(data: PersonFormData, hasBurialImage = false): boolean {
  return Boolean(
    data.burialDate.trim() ||
      data.burialPlace.trim() ||
      data.burialAddress.trim() ||
      data.burialNote.trim() ||
      data.burialSource.trim() ||
      data.burialWww.trim() ||
      hasBurialImage,
  );
}

type PersonFormProps = {
  initial: PersonFormData;
  onSubmit: (data: PersonFormData) => Promise<boolean>;
  onCancel: () => void;
  submitLabel: string;
  showBirthFamily?: boolean;
  /** When set, burial source image can be managed in this form. */
  personId?: string;
  personName?: string;
  burialActMediaId?: string;
};

const emptyForm: PersonFormData = {
  givenNames: "",
  usedGivenName: "",
  familyName: "",
  gender: "male",
  birthYear: "",
  birthPlace: "",
  deathYear: "",
  deathPlace: "",
  burialDate: "",
  burialPlace: "",
  burialAddress: "",
  burialNote: "",
  burialSource: "",
  burialWww: "",
  residences: [],
  occupation: "",
  biography: "",
  researchNotes: "",
  famc: null,
};

export function createEmptyPersonForm(): PersonFormData {
  return { ...emptyForm };
}

export function personToForm(person: Individual): PersonFormData {
  return individualToFormData(person);
}

function PersonForm({
  initial,
  onSubmit,
  onCancel,
  submitLabel,
  showBirthFamily = false,
  personId,
  personName = "",
  burialActMediaId,
}: PersonFormProps) {
  const unionOptions = useUnionOptions();
  const graphRevision = useGraphRevision();
  const {
    setBurialAct,
    removeEventAct,
    updateMedia,
    generateActMediaId,
    saving: graphSaving,
  } = useFamilyGraphAdmin();
  const burialPanelId = useId();
  const [form, setForm] = useState<PersonFormData>(initial);
  const [burialOpen, setBurialOpen] = useState(() =>
    hasBurialFormData(initial, Boolean(burialActMediaId)),
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fullscreenImage, setFullscreenImage] = useState<{
    url: string;
    legend: string;
    downloadName: string;
  } | null>(null);

  void graphRevision;

  useEffect(() => {
    setForm(initial);
    setBurialOpen(hasBurialFormData(initial, Boolean(burialActMediaId)));
    setError(null);
  }, [initial, burialActMediaId]);

  const updateField = <K extends keyof PersonFormData>(key: K, value: PersonFormData[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const updateResidence = <K extends keyof ResidenceFormData>(
    index: number,
    key: K,
    value: ResidenceFormData[K],
  ) => {
    setForm((current) => ({
      ...current,
      residences: current.residences.map((residence, i) =>
        i === index ? { ...residence, [key]: value } : residence,
      ),
    }));
  };

  const addResidence = () => {
    setForm((current) => ({
      ...current,
      residences: [...current.residences, emptyResidenceForm()],
    }));
  };

  const removeResidence = (index: number) => {
    setForm((current) => ({
      ...current,
      residences: current.residences.filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.givenNames.trim() || !form.familyName.trim()) {
      setError("Les prénoms et le nom de famille sont obligatoires.");
      return;
    }
    setSaving(true);
    setError(null);
    const ok = await onSubmit(form);
    setSaving(false);
    if (!ok) {
      setError("Impossible d'enregistrer les changements dans le fichier GEDCOM.");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Prénoms">
          <input
            value={form.givenNames}
            onChange={(e) => updateField("givenNames", e.target.value)}
            className={inputClass}
            placeholder="ex. Marie Pierre Hippolyte"
            required
          />
        </Field>
        <Field label="Nom de famille">
          <input
            value={form.familyName}
            onChange={(e) => updateField("familyName", e.target.value)}
            className={inputClass}
            required
          />
        </Field>
      </div>

      <Field label="Prénom d'usage">
        <input
          value={form.usedGivenName}
          onChange={(e) => updateField("usedGivenName", e.target.value)}
          className={inputClass}
          placeholder="Laisser vide pour utiliser le premier prénom"
        />
      </Field>

      <Field label="Genre">
        <select
          value={form.gender}
          onChange={(e) => updateField("gender", e.target.value as PersonFormData["gender"])}
          className={inputClass}
        >
          <option value="male">Homme</option>
          <option value="female">Femme</option>
        </select>
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Date de naissance">
          <input
            value={form.birthYear}
            onChange={(e) => updateField("birthYear", e.target.value)}
            className={inputClass}
            placeholder="ex. 1924"
          />
        </Field>
        <Field label="Date de décès">
          <input
            value={form.deathYear}
            onChange={(e) => updateField("deathYear", e.target.value)}
            className={inputClass}
            placeholder="Laisser vide si la personne est vivante"
          />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field label="Lieu de naissance">
          <input
            value={form.birthPlace}
            onChange={(e) => updateField("birthPlace", e.target.value)}
            className={inputClass}
          />
        </Field>
        <Field label="Lieu de décès">
          <input
            value={form.deathPlace}
            onChange={(e) => updateField("deathPlace", e.target.value)}
            className={inputClass}
          />
        </Field>
      </div>

      <div className="rounded-lg border border-[#e8dfd0] bg-[#fffef9] p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-medium uppercase tracking-wider text-[#a8957a]">
            Inhumation / cimetière (BURI)
          </p>
          <button
            type="button"
            onClick={() => setBurialOpen((open) => !open)}
            className="inline-flex rounded-md p-1 text-[#a8957a] transition-colors hover:bg-[#f0e8da] hover:text-[#6b5f4f]"
            aria-expanded={burialOpen}
            aria-controls={burialPanelId}
            aria-label={
              burialOpen
                ? "Replier la section inhumation"
                : "Déplier la section inhumation"
            }
          >
            <ChevronDown
              className={`h-4 w-4 transition-transform ${burialOpen ? "rotate-180" : ""}`}
              aria-hidden
            />
          </button>
        </div>
        {burialOpen ? (
          <div id={burialPanelId} className="mt-3 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date d'inhumation">
                <input
                  value={form.burialDate}
                  onChange={(e) => updateField("burialDate", e.target.value)}
                  className={inputClass}
                  placeholder="ex. 15 JUN 1968"
                />
              </Field>
              <Field label="Lieu / cimetière (PLAC)">
                <input
                  value={form.burialPlace}
                  onChange={(e) => updateField("burialPlace", e.target.value)}
                  className={inputClass}
                  placeholder="ex. Cimetière de Loyasse, Lyon, France"
                />
              </Field>
            </div>
            <Field label="Emplacement précis (ADDR)">
              <textarea
                value={form.burialAddress}
                onChange={(e) => updateField("burialAddress", e.target.value)}
                className={`${inputClass} min-h-16 resize-y`}
                placeholder="ex. Carré 12, allée B, tombe 45"
              />
            </Field>
            <Field label="Note (NOTE)">
              <textarea
                value={form.burialNote}
                onChange={(e) => updateField("burialNote", e.target.value)}
                className={`${inputClass} min-h-16 resize-y`}
                placeholder="ex. Concession perpétuelle n°1234"
              />
            </Field>
            <Field label="Source (SOUR)">
              <textarea
                value={form.burialSource}
                onChange={(e) => updateField("burialSource", e.target.value)}
                className={`${inputClass} min-h-16 resize-y`}
                placeholder="ex. Registre d'inhumation, cimetière de Loyasse"
              />
            </Field>
            <Field label="Lien (WWW)">
              <input
                type="url"
                value={form.burialWww}
                onChange={(e) => updateField("burialWww", e.target.value)}
                className={inputClass}
                placeholder="https://…"
              />
            </Field>
            {personId ? (
              <div>
                <span className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-[#a8957a]">
                  Image source
                </span>
                <EventActButton
                  actMediaId={burialActMediaId}
                  viewLabel="Voir la source"
                  addLabel="Ajouter une image"
                  defaultLegend={ACT_LEGENDS.burial}
                  adminMode
                  saving={saving || graphSaving}
                  generateActMediaId={generateActMediaId}
                  onView={(url, legend) => {
                    const label = legend.trim() || ACT_LEGENDS.burial;
                    setFullscreenImage({
                      url,
                      legend,
                      downloadName: personName.trim()
                        ? `${label} - ${personName.trim()}`
                        : label,
                    });
                  }}
                  onUpload={(mediaId, url, legend) =>
                    setBurialAct(personId, mediaId, url, legend)
                  }
                  onLegendChange={
                    burialActMediaId
                      ? (legend) => updateMedia(burialActMediaId, { legend })
                      : undefined
                  }
                  onRemove={() =>
                    burialActMediaId
                      ? removeEventAct(burialActMediaId)
                      : Promise.resolve(false)
                  }
                />
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {showBirthFamily ? (
        <Field label="Famille de naissance (facultatif)">
          <select
            value={form.famc ?? ""}
            onChange={(e) => updateField("famc", e.target.value || null)}
            className={inputClass}
          >
            <option value="">Aucune</option>
            {unionOptions.map((union) => (
              <option key={union.id} value={union.id}>
                {union.label}
              </option>
            ))}
          </select>
        </Field>
      ) : null}

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[10px] font-medium uppercase tracking-wider text-[#a8957a]">
            Adresses / résidences
          </p>
          <button
            type="button"
            onClick={addResidence}
            className="inline-flex items-center gap-1 rounded-lg border border-[#e8dfd0] bg-white px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-[#6b5f4f] transition-colors hover:bg-[#faf6ef]"
          >
            <Plus className="h-3 w-3" aria-hidden />
            Ajouter
          </button>
        </div>

        {form.residences.length === 0 ? (
          <p className="text-xs text-[#c4b49a]">Aucune adresse enregistrée.</p>
        ) : (
          form.residences.map((residence, index) => (
            <div
              key={index}
              className="space-y-3 rounded-lg border border-[#e8dfd0] bg-[#fffef9] p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-[#6b5f4f]">
                  Résidence {index + 1}
                </p>
                <button
                  type="button"
                  onClick={() => removeResidence(index)}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-[#8b5a4a] transition-colors hover:bg-[#f8ece8]"
                  aria-label={`Supprimer la résidence ${index + 1}`}
                >
                  <Trash2 className="h-3 w-3" aria-hidden />
                  Supprimer
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Field label="Période / date">
                  <input
                    value={residence.date}
                    onChange={(e) => updateResidence(index, "date", e.target.value)}
                    className={inputClass}
                    placeholder="ex. 1840 ou FROM 1840 TO 1865"
                  />
                </Field>
                <Field label="Lieu (PLAC)">
                  <input
                    value={residence.place}
                    onChange={(e) => updateResidence(index, "place", e.target.value)}
                    className={inputClass}
                    placeholder="ex. Lyon, Rhône, France"
                  />
                </Field>
              </div>

              <Field label="Adresse précise">
                <textarea
                  value={residence.address}
                  onChange={(e) => updateResidence(index, "address", e.target.value)}
                  className={`${inputClass} min-h-16 resize-y`}
                  placeholder="ex. 12 rue de la République"
                />
              </Field>

              <div className="grid grid-cols-3 gap-3">
                <Field label="Ville">
                  <input
                    value={residence.city}
                    onChange={(e) => updateResidence(index, "city", e.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Code postal">
                  <input
                    value={residence.postalCode}
                    onChange={(e) => updateResidence(index, "postalCode", e.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Pays">
                  <input
                    value={residence.country}
                    onChange={(e) => updateResidence(index, "country", e.target.value)}
                    className={inputClass}
                  />
                </Field>
              </div>
            </div>
          ))
        )}
      </div>

      <Field label="Profession">
        <input
          value={form.occupation}
          onChange={(e) => updateField("occupation", e.target.value)}
          className={inputClass}
          placeholder="ex. Cultivateur, Prêtre…"
        />
      </Field>

      <Field label="Biographie">
        <textarea
          value={form.biography}
          onChange={(e) => updateField("biography", e.target.value)}
          className={`${inputClass} min-h-24 resize-y`}
        />
      </Field>

      <Field label="Notes de recherche">
        <textarea
          value={form.researchNotes}
          onChange={(e) => updateField("researchNotes", e.target.value)}
          className={`${inputClass} min-h-24 resize-y`}
          placeholder="Pistes, actes à retrouver, incohérences… destinées à qui continue les recherches"
        />
      </Field>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      <div className="flex gap-2">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-[#6b7d5a] bg-[#eef4e8] px-4 py-2 text-sm font-medium text-[#4a5c3d] transition-colors hover:bg-[#e4eddb] disabled:opacity-60"
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {submitLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="rounded-lg border border-[#e8dfd0] bg-white px-4 py-2 text-sm font-medium text-[#3d3428] transition-colors hover:bg-[#faf6ef] disabled:opacity-60"
        >
          Annuler
        </button>
      </div>

      {fullscreenImage ? (
        <FullscreenImageViewer
          url={fullscreenImage.url}
          legend={fullscreenImage.legend}
          downloadName={fullscreenImage.downloadName}
          onClose={() => setFullscreenImage(null)}
        />
      ) : null}
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-[#a8957a]">
        {label}
      </span>
      {children}
    </label>
  );
}

const inputClass =
  "w-full rounded-lg border border-[#e8dfd0] bg-white px-3 py-2 text-sm text-[#3d3428] outline-none transition-colors focus:border-[#c9b896] focus:ring-2 focus:ring-[#d4b896]/30";

type EditPersonFormProps = {
  person: Individual;
  onSubmit: (data: PersonFormData) => Promise<boolean>;
  onCancel: () => void;
};

export function EditPersonForm({ person, onSubmit, onCancel }: EditPersonFormProps) {
  return (
    <PersonForm
      initial={personToForm(person)}
      onSubmit={onSubmit}
      onCancel={onCancel}
      submitLabel="Enregistrer les changements"
      showBirthFamily
      personId={person.id}
      personName={person.name}
      burialActMediaId={person.burial?.actMediaId}
    />
  );
}

type AddPersonFormProps = {
  onSubmit: (data: PersonFormData) => Promise<boolean>;
  onCancel: () => void;
};

export function AddPersonForm({ onSubmit, onCancel }: AddPersonFormProps) {
  return (
    <PersonForm
      initial={createEmptyPersonForm()}
      onSubmit={onSubmit}
      onCancel={onCancel}
      submitLabel="Ajouter la personne"
      showBirthFamily
    />
  );
}
