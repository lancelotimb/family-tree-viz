"use client";

import { useEffect, useState } from "react";
import {
  Check,
  ExternalLink,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { EventActButton } from "./EventActButton";
import { getActMedia } from "./familyGraph";
import { ACT_LEGENDS } from "./graphMutations";
import type { OtherSource } from "./types";
import { useGraphRevision } from "./useGraphRevision";

type OtherSourcesSectionProps = {
  personId: string;
  personName: string;
  sources: OtherSource[];
  adminMode: boolean;
  saving: boolean;
  generateActMediaId: () => string;
  onViewImage: (url: string, legend: string, downloadName: string) => void;
  onAdd: (
    data: { description: string; www: string },
    media?: { mediaId: string; url: string; legend?: string },
  ) => Promise<{ ok: boolean; error?: string }>;
  onUpdate: (
    index: number,
    data: { description: string; www: string },
  ) => Promise<{ ok: boolean; error?: string }>;
  onRemove: (index: number) => Promise<boolean>;
  onSetMedia: (
    index: number,
    mediaId: string,
    url: string,
    legend: string,
  ) => Promise<boolean>;
  onUpdateMediaLegend: (mediaId: string, legend: string) => Promise<boolean>;
  onRemoveMedia: (mediaId: string) => Promise<boolean>;
};

function normalizeUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function sourceDownloadName(legend: string, personName: string) {
  const label = legend.trim() || ACT_LEGENDS.otherSource;
  const name = personName.trim();
  return name ? `${label} - ${name}` : label;
}

export function OtherSourcesSection({
  personId,
  personName,
  sources,
  adminMode,
  saving,
  generateActMediaId,
  onViewImage,
  onAdd,
  onUpdate,
  onRemove,
  onSetMedia,
  onUpdateMediaLegend,
  onRemoveMedia,
}: OtherSourcesSectionProps) {
  const graphRevision = useGraphRevision();
  const [adding, setAdding] = useState(false);

  void graphRevision;

  if (sources.length === 0 && !adminMode) return null;

  return (
    <section>
      <div className="mb-3 flex items-center justify-between gap-2">
        <h3 className="font-serif text-lg text-[#3d3428]">Autres sources</h3>
        {adminMode && !adding ? (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-[#e8dfd0] bg-white px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-[#6b5f4f] transition-colors hover:bg-[#faf6ef]"
          >
            <Plus className="h-3 w-3" aria-hidden />
            Ajouter
          </button>
        ) : null}
      </div>

      {sources.length === 0 && !adding ? (
        <p className="text-xs text-[#c4b49a]">Aucune source supplémentaire.</p>
      ) : (
        <ul className="space-y-2">
          {sources.map((source, index) => (
            <li key={`${personId}-osrc-${index}-${source.mediaId ?? "text"}`}>
              <OtherSourceCard
                source={source}
                index={index}
                personName={personName}
                adminMode={adminMode}
                saving={saving}
                generateActMediaId={generateActMediaId}
                onViewImage={onViewImage}
                onUpdate={onUpdate}
                onRemove={onRemove}
                onSetMedia={onSetMedia}
                onUpdateMediaLegend={onUpdateMediaLegend}
                onRemoveMedia={onRemoveMedia}
              />
            </li>
          ))}
        </ul>
      )}

      {adding ? (
        <div className={sources.length > 0 ? "mt-2" : undefined}>
          <OtherSourceEditor
            initialDescription=""
            initialWww=""
            mediaId={undefined}
            adminMode={adminMode}
            saving={saving}
            generateActMediaId={generateActMediaId}
            personName={personName}
            onViewImage={onViewImage}
            onCancel={() => setAdding(false)}
            onSave={async (data) => {
              const result = await onAdd(data);
              if (result.ok) setAdding(false);
              return result;
            }}
            onUploadNew={async (mediaId, url, legend, data) => {
              const result = await onAdd(data, { mediaId, url, legend });
              if (result.ok) setAdding(false);
              return result.ok;
            }}
          />
        </div>
      ) : null}
    </section>
  );
}

function OtherSourceCard({
  source,
  index,
  personName,
  adminMode,
  saving,
  generateActMediaId,
  onViewImage,
  onUpdate,
  onRemove,
  onSetMedia,
  onUpdateMediaLegend,
  onRemoveMedia,
}: {
  source: OtherSource;
  index: number;
  personName: string;
  adminMode: boolean;
  saving: boolean;
  generateActMediaId: () => string;
  onViewImage: (url: string, legend: string, downloadName: string) => void;
  onUpdate: (
    index: number,
    data: { description: string; www: string },
  ) => Promise<{ ok: boolean; error?: string }>;
  onRemove: (index: number) => Promise<boolean>;
  onSetMedia: (
    index: number,
    mediaId: string,
    url: string,
    legend: string,
  ) => Promise<boolean>;
  onUpdateMediaLegend: (mediaId: string, legend: string) => Promise<boolean>;
  onRemoveMedia: (mediaId: string) => Promise<boolean>;
}) {
  if (adminMode) {
    return (
      <OtherSourceEditor
        initialDescription={source.description ?? ""}
        initialWww={source.www ?? ""}
        mediaId={source.mediaId}
        adminMode={adminMode}
        saving={saving}
        generateActMediaId={generateActMediaId}
        personName={personName}
        onViewImage={onViewImage}
        onSave={(data) => onUpdate(index, data)}
        onUploadExisting={(mediaId, url, legend) =>
          onSetMedia(index, mediaId, url, legend)
        }
        onUpdateMediaLegend={
          source.mediaId
            ? (legend) => onUpdateMediaLegend(source.mediaId!, legend)
            : undefined
        }
        onRemoveMedia={
          source.mediaId ? () => onRemoveMedia(source.mediaId!) : undefined
        }
        onDelete={() => onRemove(index)}
      />
    );
  }

  const description = source.description?.trim() || null;
  const www = source.www?.trim() || null;
  const href = www ? normalizeUrl(www) : null;
  const media = getActMedia(source.mediaId);
  const imageUrl = media?.url?.trim() || null;
  const imageLegend = media?.legend?.trim() || ACT_LEGENDS.otherSource;

  return (
    <div className="rounded-lg border border-[#e8dfd0] bg-white px-3 py-2.5">
      {description ? (
        <p className="whitespace-pre-wrap text-sm leading-snug text-[#3d3428]">
          {description}
        </p>
      ) : null}
      {href ? (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex max-w-full items-start gap-1 break-all text-sm leading-snug text-[#5c6b8b] underline-offset-2 hover:underline ${description ? "mt-1.5" : ""}`}
        >
          <ExternalLink className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{www}</span>
        </a>
      ) : null}
      {imageUrl ? (
        <button
          type="button"
          onClick={() =>
            onViewImage(
              imageUrl,
              imageLegend,
              sourceDownloadName(imageLegend, personName),
            )
          }
          className={`block w-full overflow-hidden rounded-md border border-[#e8dfd0] bg-[#faf6ef] transition-opacity hover:opacity-90 ${description || href ? "mt-2.5" : ""}`}
          aria-label="Agrandir l'image de la source"
        >
          <img
            src={imageUrl}
            alt={imageLegend}
            className="max-h-40 w-full object-cover"
          />
        </button>
      ) : null}
    </div>
  );
}

function OtherSourceEditor({
  initialDescription,
  initialWww,
  mediaId,
  adminMode,
  saving,
  generateActMediaId,
  personName,
  onViewImage,
  onSave,
  onUploadExisting,
  onUploadNew,
  onUpdateMediaLegend,
  onRemoveMedia,
  onDelete,
  onCancel,
}: {
  initialDescription: string;
  initialWww: string;
  mediaId?: string;
  adminMode: boolean;
  saving: boolean;
  generateActMediaId: () => string;
  personName: string;
  onViewImage: (url: string, legend: string, downloadName: string) => void;
  onSave: (data: {
    description: string;
    www: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  onUploadExisting?: (
    mediaId: string,
    url: string,
    legend: string,
  ) => Promise<boolean>;
  onUploadNew?: (
    mediaId: string,
    url: string,
    legend: string,
    data: { description: string; www: string },
  ) => Promise<boolean>;
  onUpdateMediaLegend?: (legend: string) => Promise<boolean>;
  onRemoveMedia?: () => Promise<boolean>;
  onDelete?: () => Promise<boolean>;
  onCancel?: () => void;
}) {
  const graphRevision = useGraphRevision();
  const [description, setDescription] = useState(initialDescription);
  const [www, setWww] = useState(initialWww);
  const [error, setError] = useState<string | null>(null);

  void graphRevision;

  const dirty =
    description.trim() !== initialDescription.trim() ||
    www.trim() !== initialWww.trim();
  const isNew = Boolean(onCancel);
  const canSave =
    Boolean(description.trim()) || Boolean(www.trim()) || Boolean(mediaId);

  useEffect(() => {
    setDescription(initialDescription);
    setWww(initialWww);
    setError(null);
  }, [graphRevision, initialDescription, initialWww]);

  const handleSave = async () => {
    setError(null);
    if (!canSave) {
      setError("Renseignez au moins une description, un lien ou une image.");
      return;
    }
    const result = await onSave({ description, www });
    if (!result.ok) {
      setError(result.error ?? "Impossible d'enregistrer la source.");
    }
  };

  const handleReset = () => {
    setDescription(initialDescription);
    setWww(initialWww);
    setError(null);
  };

  const handleDelete = async () => {
    if (!onDelete) return;
    if (!window.confirm("Supprimer cette source ?")) return;
    setError(null);
    const ok = await onDelete();
    if (!ok) setError("Impossible de supprimer la source.");
  };

  return (
    <div className="space-y-2 rounded-lg border border-[#e8dfd0] bg-[#fffef9] px-3 py-2.5">
      <div className="flex flex-col gap-0.5">
        <span className="text-[10px] font-medium uppercase tracking-wider text-[#a8957a]">
          Description
        </span>
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          rows={2}
          disabled={saving}
          placeholder="ex. Nécrologie, Faire-part, Archives municipales…"
          className="min-w-0 resize-none rounded-md border border-[#e8dfd0] bg-white px-2 py-1 text-[10px] text-[#3d3428] placeholder:text-[#c9b896] focus:border-[#c9b896] focus:outline-none disabled:opacity-60"
        />
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-[10px] font-medium uppercase tracking-wider text-[#a8957a]">
          Lien
        </span>
        <input
          type="url"
          value={www}
          onChange={(event) => setWww(event.target.value)}
          disabled={saving}
          placeholder="https://…"
          className="min-w-0 rounded-md border border-[#e8dfd0] bg-white px-2 py-1 text-[10px] text-[#3d3428] placeholder:text-[#c9b896] focus:border-[#c9b896] focus:outline-none disabled:opacity-60"
        />
      </div>

      <EventActButton
        actMediaId={mediaId}
        viewLabel="Voir l'image"
        addLabel="Ajouter une image"
        defaultLegend={ACT_LEGENDS.otherSource}
        adminMode={adminMode}
        saving={saving}
        generateActMediaId={generateActMediaId}
        onView={(url, legend) =>
          onViewImage(url, legend, sourceDownloadName(legend, personName))
        }
        onUpload={async (nextMediaId, url, legend) => {
          if (onUploadExisting) {
            return onUploadExisting(nextMediaId, url, legend);
          }
          if (onUploadNew) {
            return onUploadNew(nextMediaId, url, legend, { description, www });
          }
          return false;
        }}
        onLegendChange={onUpdateMediaLegend}
        onRemove={onRemoveMedia ?? (async () => false)}
      />

      <div className="flex flex-wrap items-center gap-1">
        {dirty || isNew ? (
          <>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving || !canSave || (!dirty && !isNew)}
              className="inline-flex items-center gap-1 rounded-md border border-[#c9b896] bg-[#faf6ef] px-2 py-1 text-[10px] font-medium text-[#5c5244] transition-colors hover:border-[#b8a68a] hover:bg-white disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
              ) : (
                <Check className="h-3 w-3" aria-hidden />
              )}
              Enregistrer
            </button>
            <button
              type="button"
              onClick={() => {
                if (isNew) {
                  onCancel?.();
                  return;
                }
                handleReset();
              }}
              disabled={saving}
              className="inline-flex items-center rounded-md border border-[#e8dfd0] px-2 py-1 text-[#6b5f4f] transition-colors hover:bg-[#faf6ef] disabled:opacity-60"
              aria-label="Annuler les modifications"
            >
              <RotateCcw className="h-3 w-3" aria-hidden />
            </button>
          </>
        ) : null}
        {onDelete ? (
          <button
            type="button"
            onClick={() => void handleDelete()}
            disabled={saving}
            className="inline-flex items-center gap-1 rounded-md border border-[#e8dfd0] px-2 py-1 text-[10px] font-medium text-[#8b4a4a] transition-colors hover:bg-[#faf0f0] disabled:opacity-60"
          >
            <Trash2 className="h-3 w-3" aria-hidden />
            Supprimer
          </button>
        ) : null}
      </div>
      {error ? <p className="text-[10px] text-red-700">{error}</p> : null}
    </div>
  );
}
