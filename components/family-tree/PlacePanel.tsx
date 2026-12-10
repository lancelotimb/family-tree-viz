"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Landmark, MapPin, Pencil, Users, X } from "lucide-react";
import { FullscreenImageViewer } from "./FullscreenImageViewer";
import { ProfileAvatar } from "./ProfileAvatar";
import { PlaceEditorDialog } from "./PlaceEditorDialog";
import { useFamilyGraphAdmin } from "./FamilyGraphContext";
import { useGraphRevision } from "./useGraphRevision";
import {
  formatLifeEventDate,
  formatLifeSpanYears,
  formatPersonAge,
} from "./lifeEventDisplay";
import { getPeopleBuriedAtPlace, getPlace } from "./placesRegistry";
import { usePlacesRevision } from "./usePlacesRevision";
import {
  getPlacePhotoUrls,
  getPlacePrimaryPhotoUrl,
  PLACE_KIND_LABELS,
  type Place,
} from "./placeTypes";
import type { Individual } from "./types";

const PLACE_CAROUSEL_MAX_HEIGHT_CLASS = "max-h-56";

function buriedPersonMeta(person: Individual) {
  const years = formatLifeSpanYears(person.birth, person.death);
  const ageAtDeath = person.death ? formatPersonAge(person.birth, person.death) : null;
  const lifeSpan = ageAtDeath ? `${years} · ${ageAtDeath}` : years;
  const burialDate = formatLifeEventDate(person.burial);
  const burialLabel = burialDate
    ? `${person.gender === "female" ? "Inhumée" : "Inhumé"} le ${burialDate}`
    : null;
  return { lifeSpan, burialLabel };
}

function placePhotoDownloadName(placeName: string, index: number, total: number) {
  if (total <= 1) return placeName;
  return `${placeName} ${index + 1}`;
}

function PlacePhotoCarousel({
  placeName,
  photoUrls,
  index,
  onIndexChange,
  onOpenFullscreen,
}: {
  placeName: string;
  photoUrls: string[];
  index: number;
  onIndexChange: (index: number) => void;
  onOpenFullscreen: (index: number) => void;
}) {
  if (photoUrls.length === 0) return null;

  const safeIndex = Math.min(Math.max(index, 0), photoUrls.length - 1);
  const currentUrl = photoUrls[safeIndex]!;
  const hasMultiple = photoUrls.length > 1;

  const goTo = (direction: -1 | 1) => {
    const next = (safeIndex + direction + photoUrls.length) % photoUrls.length;
    onIndexChange(next);
  };

  return (
    <section className="mb-8">
      <div className="relative overflow-hidden rounded-xl border border-[#e8dfd0] bg-[#faf6ef]">
        <button
          type="button"
          onClick={() => onOpenFullscreen(safeIndex)}
          className="block w-full cursor-zoom-in text-left"
          aria-label={`Voir la photo ${safeIndex + 1} de ${placeName} en plein écran`}
        >
          <img
            src={currentUrl}
            alt=""
            className={`mx-auto block h-auto w-full ${PLACE_CAROUSEL_MAX_HEIGHT_CLASS} object-contain`}
          />
        </button>

        {hasMultiple ? (
          <>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                goTo(-1);
              }}
              className="absolute left-2 top-1/2 z-10 -translate-y-1/2 rounded-full border border-[#e8dfd0] bg-white/90 p-1.5 text-[#5c5244] shadow-sm transition-colors hover:bg-white hover:text-[#3d3428]"
              aria-label="Photo précédente"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                goTo(1);
              }}
              className="absolute right-2 top-1/2 z-10 -translate-y-1/2 rounded-full border border-[#e8dfd0] bg-white/90 p-1.5 text-[#5c5244] shadow-sm transition-colors hover:bg-white hover:text-[#3d3428]"
              aria-label="Photo suivante"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            <div className="absolute inset-x-0 bottom-2 z-10 flex items-center justify-center gap-1.5">
              {photoUrls.map((_, dotIndex) => (
                <button
                  key={dotIndex}
                  type="button"
                  onClick={(event) => {
                    event.stopPropagation();
                    onIndexChange(dotIndex);
                  }}
                  className={`h-1.5 rounded-full transition-all ${
                    dotIndex === safeIndex
                      ? "w-4 bg-[#5c5244]"
                      : "w-1.5 bg-[#5c5244]/35 hover:bg-[#5c5244]/55"
                  }`}
                  aria-label={`Aller à la photo ${dotIndex + 1}`}
                  aria-current={dotIndex === safeIndex ? "true" : undefined}
                />
              ))}
            </div>
          </>
        ) : null}
      </div>
      {hasMultiple ? (
        <p className="mt-2 text-center text-[10px] text-[#a8957a]">
          {safeIndex + 1} / {photoUrls.length}
        </p>
      ) : null}
    </section>
  );
}

type PlacePanelProps = {
  placeId: string | null;
  open: boolean;
  onClose: () => void;
  onSelectPerson: (id: string) => void;
};

export function PlacePanel({ placeId, open, onClose, onSelectPerson }: PlacePanelProps) {
  const placesRevision = usePlacesRevision();
  const graphRevision = useGraphRevision();
  const { adminMode } = useFamilyGraphAdmin();
  const [editing, setEditing] = useState(false);
  const [carouselIndex, setCarouselIndex] = useState(0);
  const [fullscreenImage, setFullscreenImage] = useState<{
    url: string;
    legend: string;
    downloadName: string;
    galleryIndex: number;
  } | null>(null);

  void placesRevision;
  void graphRevision;

  const place = placeId ? getPlace(placeId) : null;
  const photoUrls = useMemo(
    () => (place ? getPlacePhotoUrls(place) : []),
    [place, placesRevision],
  );

  useEffect(() => {
    setCarouselIndex(0);
  }, [placeId]);

  useEffect(() => {
    if (photoUrls.length === 0) {
      setCarouselIndex(0);
      return;
    }
    setCarouselIndex((current) => Math.min(current, photoUrls.length - 1));
  }, [photoUrls.length]);

  const buriedPeople = useMemo(() => {
    if (!place) return [];
    return getPeopleBuriedAtPlace(place.id);
  }, [place, placesRevision, graphRevision]);

  const handleClose = () => {
    setEditing(false);
    setFullscreenImage(null);
    onClose();
  };

  const openPhotoAt = useCallback(
    (index: number) => {
      const url = photoUrls[index];
      if (!url || !place) return;
      setCarouselIndex(index);
      setFullscreenImage({
        url,
        legend: place.name,
        downloadName: placePhotoDownloadName(place.name, index, photoUrls.length),
        galleryIndex: index,
      });
    },
    [photoUrls, place],
  );

  const navigateGallery = useCallback(
    (direction: -1 | 1) => {
      if (!place || !fullscreenImage || photoUrls.length <= 1) return;
      const nextIndex =
        (fullscreenImage.galleryIndex + direction + photoUrls.length) % photoUrls.length;
      const url = photoUrls[nextIndex];
      if (!url) return;
      setCarouselIndex(nextIndex);
      setFullscreenImage({
        url,
        legend: place.name,
        downloadName: placePhotoDownloadName(place.name, nextIndex, photoUrls.length),
        galleryIndex: nextIndex,
      });
    },
    [fullscreenImage, photoUrls, place],
  );

  const galleryNavigationEnabled =
    fullscreenImage != null && photoUrls.length > 1;

  return (
    <>
      <div
        className={`fixed inset-0 z-40 bg-[#3d3428]/20 transition-opacity duration-300 ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
        onClick={handleClose}
        aria-hidden={!open}
      />
      <aside
        className={`fixed right-0 top-0 z-50 flex h-full w-full max-w-xl flex-col border-l border-[#e8dfd0] bg-[#fffef9] shadow-2xl transition-transform duration-300 ease-out ${
          open && place ? "translate-x-0" : "translate-x-full"
        }`}
        aria-hidden={!open || !place}
      >
        {place ? (
          <>
            <header className="relative shrink-0 border-b border-[#e8dfd0] px-6 pb-5 pt-6">
              <button
                type="button"
                onClick={handleClose}
                className="absolute right-4 top-4 rounded-full p-2 text-[#8b7d6b] transition-colors hover:bg-[#f5efe4] hover:text-[#3d3428]"
                aria-label="Fermer le lieu"
              >
                <X className="h-5 w-5" />
              </button>

              {adminMode ? (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="absolute right-14 top-4 rounded-full p-2 text-[#8b7d6b] transition-colors hover:bg-[#f5efe4] hover:text-[#3d3428]"
                  aria-label="Modifier le tombeau"
                >
                  <Pencil className="h-5 w-5" />
                </button>
              ) : null}

              <div className="flex items-start gap-3 pr-20">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#e8dfd0] bg-[#faf6ef] text-[#a8957a]">
                  <Landmark className="h-6 w-6" aria-hidden />
                </div>
                <div className="min-w-0">
                  <p className="text-[10px] font-medium uppercase tracking-wider text-[#a8957a]">
                    {PLACE_KIND_LABELS[place.kind]}
                  </p>
                  <h2 className="font-serif text-2xl text-[#3d3428]">{place.name}</h2>
                </div>
              </div>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
              {photoUrls.length > 0 ? (
                <PlacePhotoCarousel
                  placeName={place.name}
                  photoUrls={photoUrls}
                  index={carouselIndex}
                  onIndexChange={setCarouselIndex}
                  onOpenFullscreen={openPhotoAt}
                />
              ) : null}

              <section className="mb-8">
                <h3 className="mb-3 font-serif text-lg text-[#3d3428]">Emplacement</h3>
                <div className="rounded-lg border border-[#e8dfd0] bg-white px-3 py-2.5">
                  <div className="flex items-start gap-1.5">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#a8957a]" aria-hidden />
                    <div className="min-w-0 space-y-0.5 text-sm leading-snug text-[#5c5244]">
                      {place.cemetery ? <p>{place.cemetery}</p> : null}
                      {place.address ? (
                        <p
                          className={`whitespace-pre-line ${
                            place.cemetery ? "text-xs text-[#8b7d6b]" : ""
                          }`}
                        >
                          {place.address}
                        </p>
                      ) : null}
                      {!place.cemetery && !place.address ? (
                        <p className="text-[#c4b49a]">Emplacement non précisé</p>
                      ) : null}
                    </div>
                  </div>
                </div>
              </section>

              {place.notes?.trim() ? (
                <section className="mb-8">
                  <h3 className="mb-3 font-serif text-lg text-[#3d3428]">Notes</h3>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-[#5c5244]">
                    {place.notes}
                  </p>
                </section>
              ) : null}

              <section>
                <h3 className="mb-3 flex items-baseline gap-2 font-serif text-lg text-[#3d3428]">
                  <Users className="h-4 w-4 shrink-0 self-center text-[#a8957a]" aria-hidden />
                  Personnes inhumées
                  <span className="text-sm font-sans font-normal text-[#8b7d6b]">
                    ({buriedPeople.length})
                  </span>
                </h3>
                {buriedPeople.length === 0 ? (
                  <p className="text-sm text-[#8b7d6b]">
                    Personne n&apos;est encore liée à ce tombeau.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {buriedPeople.map((person) => {
                      const { lifeSpan, burialLabel } = buriedPersonMeta(person);
                      return (
                        <li key={person.id}>
                          <button
                            type="button"
                            onClick={() => onSelectPerson(person.id)}
                            className="flex w-full items-center gap-3 rounded-lg border border-[#e8dfd0] bg-white px-3 py-2.5 text-left transition-colors hover:border-[#d4c4a8] hover:bg-[#faf6ef]"
                          >
                            <ProfileAvatar
                              gender={person.gender}
                              src={person.avatarUrl || undefined}
                              className="h-9 w-9 shrink-0 rounded-full text-[#a8957a]"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-[#3d3428]">
                                {person.name}
                              </p>
                              <p className="text-xs text-[#8b7d6b]">{lifeSpan}</p>
                              {burialLabel ? (
                                <p className="text-xs text-[#a8957a]">{burialLabel}</p>
                              ) : null}
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          </>
        ) : null}
      </aside>

      {place && editing ? (
        <PlaceEditorDialog
          key={place.id}
          open={editing}
          place={place}
          onClose={() => setEditing(false)}
        />
      ) : null}

      {fullscreenImage ? (
        <FullscreenImageViewer
          url={fullscreenImage.url}
          legend={fullscreenImage.legend}
          downloadName={fullscreenImage.downloadName}
          onClose={() => setFullscreenImage(null)}
          onPrevious={galleryNavigationEnabled ? () => navigateGallery(-1) : undefined}
          onNext={galleryNavigationEnabled ? () => navigateGallery(1) : undefined}
        />
      ) : null}
    </>
  );
}

/** Compact clickable tomb link shown inside a burial card. */
export function PlaceBurialCard({
  place,
  onOpen,
  peopleCount,
}: {
  place: Place;
  onOpen: () => void;
  peopleCount?: number;
}) {
  const count = peopleCount ?? getPeopleBuriedAtPlace(place.id).length;
  const primaryPhotoUrl = getPlacePrimaryPhotoUrl(place);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-lg border border-[#e8dfd0] bg-[#faf6ef] px-2.5 py-2 text-left transition-colors hover:border-[#d4c4a8] hover:bg-[#f0e8da]"
    >
      {primaryPhotoUrl ? (
        <img
          src={primaryPhotoUrl}
          alt=""
          className="h-12 w-12 shrink-0 rounded-md border border-[#e8dfd0] object-cover"
        />
      ) : (
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md border border-[#e8dfd0] bg-white text-[#a8957a]">
          <Landmark className="h-5 w-5" aria-hidden />
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-medium uppercase tracking-wider text-[#a8957a]">
          {PLACE_KIND_LABELS[place.kind]}
        </p>
        <p className="truncate text-sm font-medium text-[#3d3428]">{place.name}</p>
        <p className="mt-0.5 text-[10px] text-[#a8957a]">
          {count} personne{count === 1 ? "" : "s"} · Voir le tombeau
        </p>
      </div>
    </button>
  );
}
