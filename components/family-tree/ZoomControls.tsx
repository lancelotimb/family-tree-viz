"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useReactFlow } from "@xyflow/react";
import {
  Calendar,
  Image,
  Landmark,
  LogOut,
  Maximize2,
  Plus,
  Settings,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { MAX_ZOOM, MIN_ZOOM, ZOOM_STEP } from "./layoutConstants";

export type ViewMode = "2d" | "3d";

type ZoomControlsProps = {
  onSettingsClick?: () => void;
  timeTravelOpen?: boolean;
  onTimeTravelOpen?: () => void;
  onTimeTravelClose?: () => void;
  viewMode?: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
  onZoomIn3D?: () => void;
  onZoomOut3D?: () => void;
  /** Reset the 3D camera to its default framing. */
  onResetView?: () => void;
  onAddPerson?: () => void;
  onManageGallery?: () => void;
  onCreatePlace?: () => void;
  addPersonDisabled?: boolean;
  onAdminLogout?: () => void;
};

export function ZoomControls({
  onSettingsClick,
  timeTravelOpen = false,
  onTimeTravelOpen,
  onTimeTravelClose,
  viewMode = "2d",
  onViewModeChange,
  onZoomIn3D,
  onZoomOut3D,
  onResetView,
  onAddPerson,
  onManageGallery,
  onCreatePlace,
  addPersonDisabled = false,
  onAdminLogout,
}: ZoomControlsProps) {
  const { getZoom, zoomTo, fitView } = useReactFlow();
  const [mediaMenuOpen, setMediaMenuOpen] = useState(false);
  const mediaMenuRef = useRef<HTMLDivElement>(null);
  const mediaMenuId = useId();

  useEffect(() => {
    if (!mediaMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (!mediaMenuRef.current?.contains(event.target as Node)) {
        setMediaMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMediaMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mediaMenuOpen]);

  const zoomIn = () => {
    const next = Math.min(getZoom() * ZOOM_STEP, MAX_ZOOM);
    zoomTo(next, { duration: 300 });
  };

  const zoomOut = () => {
    const next = Math.max(getZoom() / ZOOM_STEP, MIN_ZOOM);
    zoomTo(next, { duration: 300 });
  };

  const is3D = viewMode === "3d";
  const hasMediaMenu = Boolean(onManageGallery || onCreatePlace);

  return (
    <div className="pointer-events-auto flex flex-col gap-2">
      {onAddPerson ? (
        <AdminZoomButton
          label="Ajouter une personne"
          icon={<Plus className="h-4 w-4" />}
          onClick={onAddPerson}
          disabled={addPersonDisabled}
        />
      ) : null}
      {hasMediaMenu ? (
        <div className="relative" ref={mediaMenuRef}>
          <AdminZoomButton
            label="Ajouter une image ou un lieu"
            icon={<Image className="h-4 w-4" />}
            onClick={() => setMediaMenuOpen((open) => !open)}
            disabled={addPersonDisabled}
            ariaExpanded={mediaMenuOpen}
            ariaControls={mediaMenuId}
          />
          {mediaMenuOpen ? (
            <div
              id={mediaMenuId}
              role="menu"
              className="absolute right-full top-0 z-50 mr-2 w-52 overflow-hidden rounded-xl border border-[#e8dfd0] bg-[#fffef9] shadow-xl"
            >
              {onManageGallery ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMediaMenuOpen(false);
                    onManageGallery();
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm text-[#3d3428] hover:bg-[#f5efe4]"
                >
                  <Image className="h-4 w-4 text-[#6b7d5a]" aria-hidden />
                  Ajouter une image
                </button>
              ) : null}
              {onCreatePlace ? (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMediaMenuOpen(false);
                    onCreatePlace();
                  }}
                  className="flex w-full items-center gap-2 border-t border-[#e8dfd0] px-3 py-2.5 text-left text-sm text-[#3d3428] hover:bg-[#f5efe4]"
                >
                  <Landmark className="h-4 w-4 text-[#6b7d5a]" aria-hidden />
                  Ajouter un tombeau
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {onAdminLogout ? (
        <AdminZoomButton
          label="Se déconnecter"
          icon={<LogOut className="h-4 w-4" />}
          onClick={onAdminLogout}
        />
      ) : null}
      {onSettingsClick && (
        <ZoomButton
          label="Paramètres"
          icon={<Settings className="h-4 w-4" />}
          onClick={onSettingsClick}
          className="hidden max-md:flex"
        />
      )}

      {onViewModeChange && (
        <ModeToggle
          mode={viewMode}
          onClick={() => onViewModeChange(is3D ? "2d" : "3d")}
        />
      )}

      {is3D ? (
        <>
          <ZoomButton
            label="Zoomer"
            icon={<ZoomIn className="h-4 w-4" />}
            onClick={() => onZoomIn3D?.()}
          />
          <ZoomButton
            label="Dézoomer"
            icon={<ZoomOut className="h-4 w-4" />}
            onClick={() => onZoomOut3D?.()}
          />
          <ZoomButton
            label="Réinitialiser la vue"
            icon={<Maximize2 className="h-4 w-4" />}
            onClick={() => onResetView?.()}
          />
          {timeTravelOpen ? (
            <ZoomButton
              label="Fermer le voyage temporel"
              icon={<X className="h-4 w-4" />}
              onClick={onTimeTravelClose ?? (() => {})}
              className="hidden md:flex"
            />
          ) : onTimeTravelOpen ? (
            <ZoomButton
              label="Voyage temporel"
              icon={<Calendar className="h-4 w-4" />}
              onClick={onTimeTravelOpen}
            />
          ) : null}
        </>
      ) : (
        <>
          <ZoomButton
            label="Zoomer"
            icon={<ZoomIn className="h-4 w-4" />}
            onClick={zoomIn}
          />
          <ZoomButton
            label="Dézoomer"
            icon={<ZoomOut className="h-4 w-4" />}
            onClick={zoomOut}
          />
          <ZoomButton
            label="Ajuster la vue"
            icon={<Maximize2 className="h-4 w-4" />}
            onClick={() =>
              fitView({ duration: 500, padding: 0.15, minZoom: MIN_ZOOM })
            }
          />
          {timeTravelOpen ? (
            <ZoomButton
              label="Fermer le voyage temporel"
              icon={<X className="h-4 w-4" />}
              onClick={onTimeTravelClose ?? (() => {})}
              className="hidden md:flex"
            />
          ) : onTimeTravelOpen ? (
            <ZoomButton
              label="Voyage temporel"
              icon={<Calendar className="h-4 w-4" />}
              onClick={onTimeTravelOpen}
            />
          ) : null}
        </>
      )}
    </div>
  );
}

/**
 * The 2D / 3D switcher. Shows the text label of the mode it will switch to.
 */
function ModeToggle({
  mode,
  onClick,
}: {
  mode: ViewMode;
  onClick: () => void;
}) {
  const is3D = mode === "3d";
  const target = is3D ? "2D" : "3D";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Passer à la vue ${target}`}
      title={`Passer à la vue ${target}`}
      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#e8dfd0] bg-white/80 text-[#3d3428] shadow-lg backdrop-blur-md transition-colors hover:border-[#d4c4a8] hover:bg-[#faf6ef]"
    >
      <span className="text-sm font-bold leading-none tracking-wide">
        {target}
      </span>
    </button>
  );
}

function ZoomButton({
  label,
  icon,
  onClick,
  className = "flex",
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#e8dfd0] bg-white/80 text-[#3d3428] shadow-lg backdrop-blur-md transition-colors hover:border-[#d4c4a8] hover:bg-[#faf6ef] ${className}`}
    >
      {icon}
    </button>
  );
}

function AdminZoomButton({
  label,
  icon,
  onClick,
  disabled = false,
  ariaExpanded,
  ariaControls,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  ariaExpanded?: boolean;
  ariaControls?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-expanded={ariaExpanded}
      aria-controls={ariaControls}
      aria-haspopup={ariaControls ? "menu" : undefined}
      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border border-[#6b7d5a] bg-[#eef4e8]/95 text-[#4a5c3d] shadow-lg backdrop-blur-md transition-colors hover:border-[#5a6d4d] hover:bg-[#e4eddb] disabled:cursor-not-allowed disabled:opacity-60"
    >
      {icon}
    </button>
  );
}
