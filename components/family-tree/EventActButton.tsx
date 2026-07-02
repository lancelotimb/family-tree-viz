"use client";

import { useRef, useState } from "react";
import { FileText, Loader2, Trash2, Upload } from "lucide-react";
import { getActMedia } from "./familyGraph";
import { useGraphRevision } from "./useGraphRevision";
import { uploadMediaFile } from "@/lib/uploadMediaClient";

type EventActButtonProps = {
  actMediaId?: string;
  viewLabel: string;
  addLabel: string;
  adminMode: boolean;
  saving?: boolean;
  generateActMediaId: () => string;
  onView: (url: string, legend: string) => void;
  onUpload: (mediaId: string, url: string) => Promise<boolean>;
  onRemove: () => Promise<boolean>;
};

export function EventActButton({
  actMediaId,
  viewLabel,
  addLabel,
  adminMode,
  saving = false,
  generateActMediaId,
  onView,
  onUpload,
  onRemove,
}: EventActButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const graphRevision = useGraphRevision();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  void graphRevision;

  const media = getActMedia(actMediaId);
  const hasAct = Boolean(media?.url?.trim());
  const busy = uploading || saving;

  if (!hasAct && !adminMode) return null;

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const mediaId = actMediaId ?? generateActMediaId();
      const url = await uploadMediaFile(file, "act", { mediaId, filename: file.name });
      const ok = await onUpload(mediaId, url);
      if (!ok) setError("Impossible d'enregistrer l'acte.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Échec de l'envoi");
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  };

  const handleRemove = async () => {
    if (!actMediaId || !window.confirm("Supprimer cet acte ?")) return;
    setError(null);
    const ok = await onRemove();
    if (!ok) setError("Impossible de supprimer l'acte.");
  };

  return (
    <div className="flex flex-col gap-1">
      {hasAct ? (
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => onView(media!.url, media!.legend)}
            disabled={busy}
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-[#e8dfd0] bg-[#faf6ef] px-2 py-1 text-[10px] font-medium text-[#5c5244] transition-colors hover:border-[#d4c4a8] hover:bg-white disabled:opacity-60"
          >
            <FileText className="h-3 w-3 shrink-0 text-[#a8957a]" aria-hidden />
            {viewLabel}
          </button>
          {adminMode ? (
            <>
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                disabled={busy}
                className="inline-flex items-center gap-1 rounded-md border border-[#e8dfd0] px-2 py-1 text-[10px] font-medium text-[#6b5f4f] transition-colors hover:bg-[#faf6ef] disabled:opacity-60"
                aria-label={`Remplacer : ${viewLabel}`}
              >
                {uploading ? (
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
                ) : (
                  <Upload className="h-3 w-3" aria-hidden />
                )}
              </button>
              <button
                type="button"
                onClick={handleRemove}
                disabled={busy}
                className="inline-flex items-center gap-1 rounded-md border border-[#e8dfd0] px-2 py-1 text-[10px] font-medium text-[#8b4a4a] transition-colors hover:bg-[#faf0f0] disabled:opacity-60"
                aria-label={`Supprimer : ${viewLabel}`}
              >
                <Trash2 className="h-3 w-3" aria-hidden />
              </button>
            </>
          ) : null}
        </div>
      ) : adminMode ? (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="inline-flex w-full items-center justify-center gap-1 rounded-md border border-dashed border-[#c9b896] px-2 py-1 text-[10px] font-medium text-[#6b5f4f] transition-colors hover:bg-[#faf6ef] disabled:opacity-60"
        >
          {uploading ? (
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden />
          ) : (
            <Upload className="h-3 w-3" aria-hidden />
          )}
          {addLabel}
        </button>
      ) : null}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="sr-only"
        onChange={handleFileChange}
      />
      {error ? <p className="text-[10px] text-red-700">{error}</p> : null}
    </div>
  );
}
