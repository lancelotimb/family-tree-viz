"use client";

import { useMemo, useState } from "react";
import { Landmark, MapPin, Pencil, Users, X } from "lucide-react";
import { FullscreenImageViewer } from "./FullscreenImageViewer";
import { ProfileAvatar } from "./ProfileAvatar";
import { PlaceEditorDialog } from "./PlaceEditorDialog";
import { useFamilyGraphAdmin } from "./FamilyGraphContext";
import { useGraphRevision } from "./useGraphRevision";
import { getPeopleBuriedAtPlace, getPlace } from "./placesRegistry";
import { usePlacesRevision } from "./usePlacesRevision";
import { PLACE_KIND_LABELS, type Place } from "./placeTypes";

function personYears(birthYear: number | null, deathYear: number | null) {
  const birth = birthYear ?? "?";
  return deathYear ? `${birth} – ${deathYear}` : `n. ${birth}`;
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
  const [fullscreen, setFullscreen] = useState(false);

  void placesRevision;
  void graphRevision;

  const place = placeId ? getPlace(placeId) : null;

  const buriedPeople = useMemo(() => {
    if (!place) return [];
    return getPeopleBuriedAtPlace(place.id);
  }, [place, placesRevision, graphRevision]);

  const handleClose = () => {
    setEditing(false);
    setFullscreen(false);
    onClose();
  };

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
              {place.photoUrl ? (
                <button
                  type="button"
                  onClick={() => setFullscreen(true)}
                  className="mb-6 block w-full cursor-zoom-in overflow-hidden rounded-xl border border-[#e8dfd0] text-left"
                  aria-label="Voir la photo en plein écran"
                >
                  <img src={place.photoUrl} alt="" className="block h-auto w-full" />
                </button>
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
                <h3 className="mb-3 flex items-center gap-2 font-serif text-lg text-[#3d3428]">
                  <Users className="h-4 w-4 text-[#a8957a]" aria-hidden />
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
                    {buriedPeople.map((person) => (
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
                            <p className="text-xs text-[#8b7d6b]">
                              {personYears(person.birth.year, person.death?.year ?? null)}
                            </p>
                          </div>
                        </button>
                      </li>
                    ))}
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

      {place?.photoUrl && fullscreen ? (
        <FullscreenImageViewer
          url={place.photoUrl}
          legend={place.name}
          downloadName={place.name}
          onClose={() => setFullscreen(false)}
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
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-3 rounded-lg border border-[#e8dfd0] bg-[#faf6ef] px-2.5 py-2 text-left transition-colors hover:border-[#d4c4a8] hover:bg-[#f0e8da]"
    >
      {place.photoUrl ? (
        <img
          src={place.photoUrl}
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
