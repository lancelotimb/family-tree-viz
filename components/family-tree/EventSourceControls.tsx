"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, ExternalLink, Loader2, RotateCcw } from "lucide-react";
import { useGraphRevision } from "./useGraphRevision";

type EventSourceControlsProps = {
  source?: string;
  www?: string;
  adminMode: boolean;
  saving?: boolean;
  onSave: (source: string, www: string) => Promise<boolean>;
};

function normalizeUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/** Filled circle with a punched-out “i”, matching {@link EventActCheck}. */
function InfoCircleIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="currentColor"
      aria-hidden
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 2C6.477 2 2 6.477 2 12s4.477 10 10 10 10-4.477 10-10S17.523 2 12 2Zm0 5a1.25 1.25 0 1 1 0 2.5A1.25 1.25 0 0 1 12 7Zm-1 3.75a1 1 0 0 1 1-1h.01a1 1 0 0 1 1 1V16a1 1 0 1 1-2 0v-5.25Z"
      />
    </svg>
  );
}

export function EventSourceInfoButton({
  source,
  www,
}: {
  source?: string;
  www?: string;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const sourceText = source?.trim() ?? "";
  const wwwText = www?.trim() ?? "";
  const hasCitation = Boolean(sourceText || wwwText);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!hasCitation) return null;

  const href = wwwText ? normalizeUrl(wwwText) : null;

  return (
    <div ref={rootRef} className="relative inline-flex shrink-0 self-center">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex text-[#a8957a] transition-colors hover:text-[#5c5244]"
        aria-label="Voir la source de l'acte"
        aria-expanded={open}
        aria-controls={panelId}
      >
        <InfoCircleIcon className="h-3 w-3" />
      </button>
      {open ? (
        <div
          id={panelId}
          role="dialog"
          aria-label="Source de l'acte"
          className="absolute right-0 z-20 mt-1 w-56 rounded-lg border border-[#e8dfd0] bg-white p-2.5 shadow-md"
        >
          {sourceText ? (
            <div className="mb-2 last:mb-0">
              <p className="text-[9px] font-medium uppercase tracking-wider text-[#a8957a]">
                Source
              </p>
              <p className="mt-0.5 whitespace-pre-wrap text-[11px] leading-snug text-[#3d3428]">
                {sourceText}
              </p>
            </div>
          ) : null}
          {href ? (
            <div>
              <p className="text-[9px] font-medium uppercase tracking-wider text-[#a8957a]">
                Lien
              </p>
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-0.5 inline-flex max-w-full items-start gap-1 break-all text-[11px] leading-snug text-[#5c6b8b] underline-offset-2 hover:underline"
              >
                <ExternalLink className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
                <span>{wwwText}</span>
              </a>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function EventSourceControls({
  source,
  www,
  adminMode,
  saving = false,
  onSave,
}: EventSourceControlsProps) {
  const graphRevision = useGraphRevision();
  const [sourceValue, setSourceValue] = useState(source ?? "");
  const [wwwValue, setWwwValue] = useState(www ?? "");
  const [error, setError] = useState<string | null>(null);

  void graphRevision;

  const baselineSource = source?.trim() ?? "";
  const baselineWww = www?.trim() ?? "";
  const dirty =
    sourceValue.trim() !== baselineSource || wwwValue.trim() !== baselineWww;

  useEffect(() => {
    setSourceValue(source ?? "");
    setWwwValue(www ?? "");
    setError(null);
  }, [graphRevision, source, www]);

  if (!adminMode) return null;

  const handleSave = async () => {
    setError(null);
    const ok = await onSave(sourceValue, wwwValue);
    if (!ok) {
      setError("Impossible d'enregistrer la source.");
      setSourceValue(baselineSource);
      setWwwValue(baselineWww);
    }
  };

  const handleReset = () => {
    setSourceValue(baselineSource);
    setWwwValue(baselineWww);
    setError(null);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-col gap-0.5">
        <span className="text-[10px] font-medium uppercase tracking-wider text-[#a8957a]">
          Source
        </span>
        <textarea
          value={sourceValue}
          onChange={(event) => setSourceValue(event.target.value)}
          rows={2}
          disabled={saving}
          placeholder="ex. AD 33, BMS Langon 1740–1755, vue 42"
          className="min-w-0 resize-none rounded-md border border-[#e8dfd0] bg-white px-2 py-1 text-[10px] text-[#3d3428] placeholder:text-[#c9b896] focus:border-[#c9b896] focus:outline-none disabled:opacity-60"
        />
      </div>
      <div className="flex flex-col gap-0.5">
        <span className="text-[10px] font-medium uppercase tracking-wider text-[#a8957a]">
          Lien
        </span>
        <input
          type="url"
          value={wwwValue}
          onChange={(event) => setWwwValue(event.target.value)}
          disabled={saving}
          placeholder="https://archives…"
          className="min-w-0 rounded-md border border-[#e8dfd0] bg-white px-2 py-1 text-[10px] text-[#3d3428] placeholder:text-[#c9b896] focus:border-[#c9b896] focus:outline-none disabled:opacity-60"
        />
      </div>
      {dirty ? (
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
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
            onClick={handleReset}
            disabled={saving}
            className="inline-flex items-center rounded-md border border-[#e8dfd0] px-2 py-1 text-[#6b5f4f] transition-colors hover:bg-[#faf6ef] disabled:opacity-60"
            aria-label="Annuler les modifications"
          >
            <RotateCcw className="h-3 w-3" aria-hidden />
          </button>
        </div>
      ) : null}
      {error ? <p className="text-[10px] text-red-700">{error}</p> : null}
    </div>
  );
}
