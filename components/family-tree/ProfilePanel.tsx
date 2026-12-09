"use client";

import { useCallback, useState, type ReactNode } from "react";
import { Heart, MapPin, Pencil, Plus, Users, X, type LucideIcon } from "lucide-react";
import { AvatarCropDialog } from "./AvatarCropDialog";
import { FullscreenImageViewer } from "./FullscreenImageViewer";
import { EventActButton } from "./EventActButton";
import { EventSourceControls, EventSourceInfoButton } from "./EventSourceControls";
import { ACT_LEGENDS } from "./graphMutations";
import { OtherSourcesSection } from "./OtherSourcesSection";
import { ProfileAvatar } from "./ProfileAvatar";
import type { Individual, LifeEvent, MediaItem, MemberGender, Residence } from "./types";
import {
  getActMedia,
  getChildren,
  getIndividual,
  getParents,
  getPersonGallery,
  getPersonUnions,
  getUnionPartners,
} from "./familyGraph";
import { allGivenNames } from "./gedcomParser";
import { useFamilyGraphAdmin } from "./FamilyGraphContext";
import { EditPersonForm } from "./PersonForm";
import { useGraphRevision } from "./useGraphRevision";
import {
  formatAgeAtDate,
  formatGedcomDate,
  formatLifeSpanYearsWithAge,
  formatLifeEventDate,
  formatMarriageLabel,
  isSameExactLifeDate,
} from "./lifeEventDisplay";
import { PlaceBurialCard } from "./PlacePanel";
import {
  getPeopleBuriedAtPlace,
  getPlace,
  getPlaceForPersonBurial,
} from "./placesRegistry";
import { usePlacesRevision } from "./usePlacesRevision";

type ProfilePanelProps = {
  memberId: string | null;
  open: boolean;
  onClose: () => void;
  onSelectPerson: (id: string) => void;
  onOpenPlace?: (placeId: string) => void;
  focusPersonId: string;
  onFocusLineage: (id: string) => void;
  onEditUnion?: (unionId: string) => void;
  onAddMarriage?: (personId: string) => void;
};

function formatRelationYears(birthYear: number | null, deathYear: number | null) {
  const birth = birthYear ?? "?";
  return deathYear ? `${birth} – ${deathYear}` : `n. ${birth}`;
}

/** Raw marriage date string for age-at-event calculations. */
function lifeEventDateRaw(event: LifeEvent | null | undefined): string | null {
  if (!event) return null;
  if (event.date?.trim()) return event.date.trim();
  if (event.year !== null) return String(event.year);
  return null;
}

function getGalleryTaggedPeople(item: MediaItem): Individual[] {
  return item.taggedPersonIds
    .map((personId) => getIndividual(personId))
    .filter((person): person is Individual => person !== null);
}

function joinDownloadParts(parts: Array<string | null | undefined>) {
  return parts
    .map((part) => part?.trim())
    .filter((part): part is string => Boolean(part))
    .join(" - ");
}

/** Descriptive download stem for civil-registry acts. */
function actDownloadName(actLabel: string, names: string[]) {
  const uniqueNames = [
    ...new Set(names.map((name) => name.trim()).filter(Boolean)),
  ];
  if (uniqueNames.length === 0) return actLabel;
  return `${actLabel} - ${uniqueNames.join(" et ")}`;
}

/** Descriptive download stem for gallery photos (legend, tags, date, profile). */
function galleryDownloadName(item: MediaItem, profileName: string) {
  const legend = item.legend.trim().split("\n")[0] || "";
  const date = item.date?.trim() || "";
  const taggedNames = getGalleryTaggedPeople(item).map((person) => person.name);
  const descriptive = legend
    ? joinDownloadParts([legend, date])
    : taggedNames.length > 0
      ? joinDownloadParts([`Photo - ${taggedNames.join(" et ")}`, date])
      : joinDownloadParts([`Photo - ${profileName}`, date]);
  // Media id keeps filenames unique when several photos share the same caption.
  return joinDownloadParts([descriptive, item.id]);
}

function GalleryMediaCaption({
  item,
  onSelectPerson,
}: {
  item: MediaItem;
  onSelectPerson: (id: string) => void;
}) {
  const photoDate = item.date?.trim() || "";
  const taggedPeople = getGalleryTaggedPeople(item);
  const hasCaption =
    Boolean(photoDate) || Boolean(item.legend.trim()) || taggedPeople.length > 0;
  if (!hasCaption) return null;

  return (
    <figcaption className="space-y-1.5 px-2 py-2 text-[10px] leading-snug text-[#6b5f4f]">
      {photoDate ? (
        <p className="font-medium text-[#8b7d6b]">{formatGedcomDate(photoDate)}</p>
      ) : null}
      {item.legend.trim() ? (
        <p className="whitespace-pre-line">{item.legend}</p>
      ) : null}
      {taggedPeople.length > 0 ? (
        <ul className="space-y-0.5 border-t border-[#e8dfd0] pt-1.5">
          {taggedPeople.map((person) => {
            const ageLabel = photoDate
              ? formatAgeAtDate(person.birth, photoDate, person.death)
              : null;
            return (
              <li key={person.id}>
                <button
                  type="button"
                  onClick={() => onSelectPerson(person.id)}
                  className="text-left text-[#6b5f4f] transition-colors hover:text-[#3d3428] hover:underline"
                >
                  {person.name}
                  {ageLabel ? (
                    <span className="text-[#8b7d6b]"> · {ageLabel}</span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </figcaption>
  );
}

export function ProfilePanel({
  memberId,
  open,
  onClose,
  onSelectPerson,
  onOpenPlace,
  focusPersonId,
  onFocusLineage,
  onEditUnion,
  onAddMarriage,
}: ProfilePanelProps) {
  const graphRevision = useGraphRevision();
  const placesRevision = usePlacesRevision();
  const {
    adminMode,
    updatePerson,
    updateAvatar,
    saving,
    saveError,
    setBirthAct,
    setDeathAct,
    setMarriageAct,
    updateBirthCitation,
    updateDeathCitation,
    updateMarriageCitation,
    addOtherSource,
    updateOtherSource,
    removeOtherSource,
    setOtherSourceMedia,
    removeEventAct,
    updateMedia,
    generateActMediaId,
  } = useFamilyGraphAdmin();
  const [editing, setEditing] = useState(false);
  const [avatarCropOpen, setAvatarCropOpen] = useState(false);
  const [fullscreenImage, setFullscreenImage] = useState<{
    url: string;
    legend: string;
    downloadName: string;
    galleryIndex?: number;
  } | null>(null);
  const profile = getIndividual(memberId);
  const parents = profile ? getParents(profile.id) : [];
  const personUnions = profile ? getPersonUnions(profile.id) : [];
  const children = profile ? getChildren(profile.id) : [];
  const gallery = profile ? getPersonGallery(profile.id) : [];
  const linkedBurialPlace = profile ? getPlaceForPersonBurial(profile.id) : null;
  const stillborn = profile
    ? isSameExactLifeDate(profile.birth, profile.death)
    : false;
  const viewableGallery = gallery.filter((item) => item.url);
  const hasBurialSection = hasBurialDetails(profile?.burial) || Boolean(linkedBurialPlace);

  void graphRevision;
  void placesRevision;

  const handleClose = () => {
    setEditing(false);
    setAvatarCropOpen(false);
    setFullscreenImage(null);
    onClose();
  };

  const navigateGallery = useCallback(
    (direction: -1 | 1) => {
      setFullscreenImage((current) => {
        if (current?.galleryIndex == null || viewableGallery.length <= 1) return current;

        const nextIndex =
          (current.galleryIndex + direction + viewableGallery.length) % viewableGallery.length;
        const item = viewableGallery[nextIndex];
        const profileName = profile?.name ?? "archive";
        return {
          url: item.url,
          legend: item.legend,
          downloadName: galleryDownloadName(item, profileName),
          galleryIndex: nextIndex,
        };
      });
    },
    [profile?.name, viewableGallery],
  );

  const galleryNavigationEnabled =
    fullscreenImage?.galleryIndex != null && viewableGallery.length > 1;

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
          open && profile ? "translate-x-0" : "translate-x-full"
        }`}
        aria-hidden={!open || !profile}
      >
        {profile && (
          <>
            {editing ? (
              <>
                <header className="relative shrink-0 border-b border-[#e8dfd0] px-6 pb-4 pt-6">
                  <button
                    type="button"
                    onClick={handleClose}
                    className="absolute right-4 top-4 rounded-full p-2 text-[#8b7d6b] transition-colors hover:bg-[#f5efe4] hover:text-[#3d3428]"
                    aria-label="Fermer le profil"
                  >
                    <X className="h-5 w-5" />
                  </button>
                  <h2 className="pr-10 font-serif text-xl text-[#3d3428]">
                    Modifier la personne
                  </h2>
                </header>
                <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                  <EditPersonForm
                    person={profile}
                    onCancel={() => setEditing(false)}
                    onSubmit={async (data) => {
                      const ok = await updatePerson(profile.id, data);
                      if (ok) setEditing(false);
                      return ok;
                    }}
                  />
                  {saveError ? (
                    <p className="mt-3 text-sm text-red-700">{saveError}</p>
                  ) : null}
                </div>
              </>
            ) : (
              <>
            <header className="relative shrink-0 border-b border-[#e8dfd0] px-6 pb-5 pt-6">
              <button
                type="button"
                onClick={handleClose}
                className="absolute right-4 top-4 rounded-full p-2 text-[#8b7d6b] transition-colors hover:bg-[#f5efe4] hover:text-[#3d3428]"
                aria-label="Fermer le profil"
              >
                <X className="h-5 w-5" />
              </button>

              {adminMode ? (
                <button
                  type="button"
                  onClick={() => setAvatarCropOpen(true)}
                  className="group relative mx-auto flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-2 border-[#e8dfd0] bg-gradient-to-b from-[#faf6ef] to-[#f0e8da]"
                  aria-label="Changer l'avatar"
                >
                  <ProfileAvatar
                    gender={profile.gender}
                    src={profile.avatarUrl || undefined}
                    alt={profile.name}
                    className="h-full w-full text-[#a8957a]"
                    strokeWidth={1.25}
                  />
                  <span className="absolute inset-0 flex items-center justify-center bg-[#3d3428]/0 text-xs font-medium text-white opacity-0 transition group-hover:bg-[#3d3428]/45 group-hover:opacity-100">
                    Changer
                  </span>
                </button>
              ) : (
                <div className="mx-auto flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-2 border-[#e8dfd0] bg-gradient-to-b from-[#faf6ef] to-[#f0e8da]">
                  <ProfileAvatar
                    gender={profile.gender}
                    src={profile.avatarUrl || undefined}
                    alt={profile.name}
                    className="h-full w-full text-[#a8957a]"
                    strokeWidth={1.25}
                  />
                </div>
              )}
              <h2 className="mt-4 text-center font-serif text-2xl font-medium text-[#3d3428]">
                <span>{allGivenNames(profile)}</span>{" "}
                <span className="uppercase tracking-wide">{profile.familyName}</span>
              </h2>
              {profile.usedGivenName.trim() ? (
                <p className="mt-1 text-center text-sm text-[#8b7d6b]">
                  Prénom d&apos;usage&nbsp;: {profile.usedGivenName}
                </p>
              ) : null}
              <p className="mt-1 text-center text-sm text-[#8b7d6b]">
                {formatLifeSpanYearsWithAge(profile.birth, profile.death)}
              </p>
              <div
                className={`mt-3 grid items-stretch gap-2 ${
                  stillborn ? "grid-cols-1" : "grid-cols-2"
                }`}
              >
                {!stillborn ? (
                  <div className="flex flex-col gap-1.5">
                    <LifeEventBox label="Naissance" event={profile.birth} />
                    <EventSourceControls
                      source={profile.birth.source}
                      www={profile.birth.www}
                      adminMode={adminMode}
                      saving={saving}
                      onSave={(source, www) =>
                        updateBirthCitation(profile.id, { source, www })
                      }
                    />
                    <EventActButton
                      actMediaId={profile.birth.actMediaId}
                      viewLabel="Voir l'acte de naissance"
                      addLabel="Ajouter l'acte de naissance"
                      defaultLegend={ACT_LEGENDS.birth}
                      adminMode={adminMode}
                      saving={saving}
                      generateActMediaId={generateActMediaId}
                      onView={(url, legend) =>
                        setFullscreenImage({
                          url,
                          legend,
                          downloadName: actDownloadName(
                            legend.trim() || ACT_LEGENDS.birth,
                            [profile.name],
                          ),
                        })
                      }
                      onUpload={(mediaId, url, legend) =>
                        setBirthAct(profile.id, mediaId, url, legend)
                      }
                      onLegendChange={
                        profile.birth.actMediaId
                          ? (legend) =>
                              updateMedia(profile.birth.actMediaId!, { legend })
                          : undefined
                      }
                      onRemove={() =>
                        profile.birth.actMediaId
                          ? removeEventAct(profile.birth.actMediaId)
                          : Promise.resolve(false)
                      }
                    />
                  </div>
                ) : null}
                <div className="flex flex-col gap-1.5">
                  <LifeEventBox label="Décès" event={profile.death} />
                  <EventSourceControls
                    source={profile.death?.source}
                    www={profile.death?.www}
                    adminMode={adminMode}
                    saving={saving}
                    onSave={(source, www) =>
                      updateDeathCitation(profile.id, { source, www })
                    }
                  />
                  <EventActButton
                    actMediaId={profile.death?.actMediaId}
                    viewLabel="Voir l'acte de décès"
                    addLabel="Ajouter l'acte de décès"
                    defaultLegend={ACT_LEGENDS.death}
                    adminMode={adminMode}
                    saving={saving}
                    generateActMediaId={generateActMediaId}
                    onView={(url, legend) =>
                      setFullscreenImage({
                        url,
                        legend,
                        downloadName: actDownloadName(
                          legend.trim() || ACT_LEGENDS.death,
                          [profile.name],
                        ),
                      })
                    }
                    onUpload={(mediaId, url, legend) =>
                      setDeathAct(profile.id, mediaId, url, legend)
                    }
                    onLegendChange={
                      profile.death?.actMediaId
                        ? (legend) =>
                            updateMedia(profile.death!.actMediaId!, { legend })
                        : undefined
                    }
                    onRemove={() =>
                      profile.death?.actMediaId
                        ? removeEventAct(profile.death.actMediaId)
                        : Promise.resolve(false)
                    }
                  />
                </div>
              </div>
              <div className="mt-4 flex justify-center gap-2">
                <ProfileActionButton
                  icon={Users}
                  label={
                    focusPersonId === profile.id ? "Lignée ciblée" : "Cibler la lignée"
                  }
                  active={focusPersonId === profile.id}
                  onClick={() => onFocusLineage(profile.id)}
                />
                {adminMode ? (
                  <ProfileActionButton
                    icon={Pencil}
                    label={saving ? "Enregistrement..." : "Modifier"}
                    active={false}
                    onClick={() => setEditing(true)}
                    disabled={saving}
                  />
                ) : null}
              </div>
            </header>

              <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                {profile.occupation.trim() ? (
                  <section className="mb-8">
                    <h3 className="mb-3 font-serif text-lg text-[#3d3428]">Profession</h3>
                    <p className="text-sm leading-relaxed text-[#5c5244]">
                      {profile.occupation}
                    </p>
                  </section>
                ) : null}

                {profile.biography.trim() ? (
                  <section className="mb-8">
                    <h3 className="mb-3 font-serif text-lg text-[#3d3428]">Biographie</h3>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-[#5c5244]">
                      {profile.biography}
                    </p>
                  </section>
                ) : null}

                {profile.researchNotes.trim() ? (
                  <section className="mb-8">
                    <h3 className="mb-3 font-serif text-lg text-[#3d3428]">
                      Notes de recherche
                    </h3>
                    <p className="whitespace-pre-line text-sm leading-relaxed text-[#5c5244]">
                      {profile.researchNotes}
                    </p>
                  </section>
                ) : null}

                <section className="mb-8">
                  <h3 className="mb-3 font-serif text-lg text-[#3d3428]">Relations</h3>
                  {parents.length > 0 && (
                    <div className="mb-4">
                      <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#8b7d6b]">
                        <Users className="h-3.5 w-3.5" />
                        Parents
                      </p>
                      <div className="flex flex-col gap-2">
                        {parents.map((parent) => (
                          <RelationshipCard
                            key={parent.id}
                            id={parent.id}
                            name={parent.name}
                            gender={parent.gender}
                            avatarUrl={parent.avatarUrl}
                            years={formatRelationYears(
                              parent.birth.year,
                              parent.death?.year ?? null,
                            )}
                            onSelect={onSelectPerson}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                  {personUnions.length > 0 && (
                    <div className="mb-4">
                      <p className="mb-2 flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#8b7d6b]">
                        <Heart className="h-3.5 w-3.5" />
                        {personUnions.length > 1 ? "Unions" : "Marié(e) avec"}
                      </p>
                      <div className="flex flex-col gap-2">
                        {personUnions.map((union) => {
                          const partners = getUnionPartners(profile.id, union.id);
                          const marriageDateRaw = lifeEventDateRaw(union.marriage);
                          const marriageLabel = formatMarriageLabel(union.marriage);
                          const profileAgeAtMarriage = marriageDateRaw
                            ? formatAgeAtDate(
                                profile.birth,
                                marriageDateRaw,
                                profile.death,
                              )
                            : null;
                          const marriageLabelWithAge =
                            marriageLabel && profileAgeAtMarriage
                              ? `${marriageLabel} (${profileAgeAtMarriage})`
                              : marriageLabel;
                          const marriagePlace = union.marriage?.place?.trim();
                          const marriageHasCitation = Boolean(
                            union.marriage?.source?.trim() || union.marriage?.www?.trim(),
                          );
                          const meta = [
                            marriageLabelWithAge,
                            marriagePlace ?? null,
                            union.divorce ? "Divorcé(e)" : null,
                            union.childIds.length === 1
                              ? "1 enfant"
                              : `${union.childIds.length} enfants`,
                          ]
                            .filter(Boolean)
                            .join(" · ");

                          return (
                            <div
                              key={union.id}
                              className="rounded-lg border border-[#e8dfd0] bg-white p-2"
                            >
                              {partners.length > 0 ? (
                                <div className="flex flex-col gap-2">
                                  {partners.map((partner) => {
                                    const partnerYears = formatRelationYears(
                                      partner.birth.year,
                                      partner.death?.year ?? null,
                                    );
                                    const partnerAgeAtMarriage = marriageDateRaw
                                      ? formatAgeAtDate(
                                          partner.birth,
                                          marriageDateRaw,
                                          partner.death,
                                        )
                                      : null;
                                    const yearsWithMarriageAge = partnerAgeAtMarriage
                                      ? `${partnerYears} (${partnerAgeAtMarriage} à la date du mariage)`
                                      : partnerYears;
                                    return (
                                      <RelationshipCard
                                        key={partner.id}
                                        id={partner.id}
                                        name={partner.name}
                                        gender={partner.gender}
                                        avatarUrl={partner.avatarUrl}
                                        years={yearsWithMarriageAge}
                                        onSelect={onSelectPerson}
                                      />
                                    );
                                  })}
                                </div>
                              ) : null}
                              {meta ||
                              union.marriage?.actMediaId ||
                              marriageHasCitation ||
                              adminMode ? (
                                <div
                                  className={`flex flex-col gap-2 ${
                                    partners.length > 0
                                      ? "mt-2 border-t border-[#f0e8da] pt-2"
                                      : "px-1 py-1"
                                  }`}
                                >
                                  {meta || marriageHasCitation || (adminMode && onEditUnion) ? (
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex min-w-0 items-center gap-1.5">
                                        {meta ? (
                                          <p className="text-[10px] leading-none text-[#8b7d6b]">
                                            {meta}
                                          </p>
                                        ) : (
                                          <span />
                                        )}
                                        <EventSourceInfoButton
                                          source={union.marriage?.source}
                                          www={union.marriage?.www}
                                        />
                                      </div>
                                      {adminMode && onEditUnion ? (
                                        <button
                                          type="button"
                                          onClick={() => onEditUnion(union.id)}
                                          className="shrink-0 rounded-lg border border-[#e8dfd0] px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-[#6b5f4f] transition-colors hover:bg-[#faf6ef]"
                                        >
                                          Modifier
                                        </button>
                                      ) : null}
                                    </div>
                                  ) : null}
                                  <EventSourceControls
                                    source={union.marriage?.source}
                                    www={union.marriage?.www}
                                    adminMode={adminMode}
                                    saving={saving}
                                    onSave={(source, www) =>
                                      updateMarriageCitation(union.id, { source, www })
                                    }
                                  />
                                  <EventActButton
                                    actMediaId={union.marriage?.actMediaId}
                                    viewLabel="Voir l'acte de mariage"
                                    addLabel="Ajouter l'acte de mariage"
                                    defaultLegend={ACT_LEGENDS.marriage}
                                    adminMode={adminMode}
                                    saving={saving}
                                    generateActMediaId={generateActMediaId}
                                    onView={(url, legend) =>
                                      setFullscreenImage({
                                        url,
                                        legend,
                                        downloadName: actDownloadName(
                                          legend.trim() || ACT_LEGENDS.marriage,
                                          [profile.name, ...partners.map((partner) => partner.name)],
                                        ),
                                      })
                                    }
                                    onUpload={(mediaId, url, legend) =>
                                      setMarriageAct(union.id, mediaId, url, legend)
                                    }
                                    onLegendChange={
                                      union.marriage?.actMediaId
                                        ? (legend) => updateMedia(union.marriage!.actMediaId!, { legend })
                                        : undefined
                                    }
                                    onRemove={() =>
                                      union.marriage?.actMediaId
                                        ? removeEventAct(union.marriage.actMediaId)
                                        : Promise.resolve(false)
                                    }
                                  />
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {adminMode && onAddMarriage ? (
                    <button
                      type="button"
                      onClick={() => onAddMarriage(profile.id)}
                      className="mb-4 inline-flex items-center gap-2 rounded-lg border border-dashed border-[#c9b896] px-3 py-2 text-sm font-medium text-[#6b5f4f] transition-colors hover:bg-[#faf6ef]"
                    >
                      <Plus className="h-4 w-4" />
                      Ajouter un mariage
                    </button>
                  ) : null}
                  {children.length > 0 && (
                    <div>
                      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-[#8b7d6b]">
                        Enfants
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {children.map((child) => (
                          <RelationshipCard
                            key={child.id}
                            id={child.id}
                            name={child.name}
                            gender={child.gender}
                            avatarUrl={child.avatarUrl}
                            years={formatRelationYears(
                              child.birth.year,
                              child.death?.year ?? null,
                            )}
                            compact
                            onSelect={onSelectPerson}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                <section
                  className={
                    profile.residences.length > 0 ||
                    hasBurialSection ||
                    adminMode
                      ? "mb-8"
                      : undefined
                  }
                >
                  {gallery.length > 0 ? (
                    <>
                      <h3 className="mb-3 font-serif text-lg text-[#3d3428]">
                        Galerie d&apos;archives
                      </h3>
                      <div className="flex flex-col gap-3">
                        {gallery.map((item) => (
                          <figure
                            key={item.id}
                            className="w-full shrink-0 overflow-hidden rounded-lg border border-[#e8dfd0] bg-[#faf6ef]"
                          >
                            {item.url ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setFullscreenImage({
                                    url: item.url,
                                    legend: item.legend,
                                    downloadName: galleryDownloadName(item, profile.name),
                                    galleryIndex: viewableGallery.findIndex(
                                      (viewableItem) => viewableItem.id === item.id,
                                    ),
                                  })
                                }
                                className="block w-full cursor-zoom-in text-left"
                                aria-label={`Ouvrir l'image d'archive de ${profile.name} en plein écran`}
                              >
                                <img
                                  src={item.url}
                                  alt=""
                                  className="block h-auto w-full"
                                />
                              </button>
                            ) : (
                              <div className="flex aspect-[4/3] w-full items-center justify-center bg-gradient-to-br from-[#f0e8da] to-[#e8dfd0]">
                                <ProfileAvatar
                                  gender={profile.gender}
                                  className="h-8 w-8 text-[#c4b49a]/60"
                                  strokeWidth={1}
                                />
                              </div>
                            )}
                            <GalleryMediaCaption
                              item={item}
                              onSelectPerson={onSelectPerson}
                            />
                          </figure>
                        ))}
                      </div>
                    </>
                  ) : null}
                </section>

                {profile.residences.length > 0 ? (
                  <section
                    className={
                      hasBurialSection ||
                      profile.otherSources.length > 0 ||
                      adminMode
                        ? "mb-8"
                        : undefined
                    }
                  >
                    <h3 className="mb-3 font-serif text-lg text-[#3d3428]">
                      Adresses
                    </h3>
                    <ul className="space-y-2">
                      {profile.residences.map((residence, index) => (
                        <li key={index}>
                          <ResidenceCard residence={residence} />
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}

                {hasBurialSection ? (
                  <section
                    className={
                      profile.otherSources.length > 0 || adminMode
                        ? "mb-8"
                        : undefined
                    }
                  >
                    <h3 className="mb-3 font-serif text-lg text-[#3d3428]">
                      Inhumation
                    </h3>
                    <div className="space-y-2">
                      {hasBurialDetails(profile.burial) || linkedBurialPlace ? (
                        <BurialCard
                          burial={profile.burial}
                          linkedPlace={
                            linkedBurialPlace && onOpenPlace
                              ? {
                                  place: linkedBurialPlace,
                                  peopleCount: getPeopleBuriedAtPlace(
                                    linkedBurialPlace.id,
                                  ).length,
                                  onOpen: () => onOpenPlace(linkedBurialPlace.id),
                                }
                              : null
                          }
                        >
                          <BurialSourceViewButton
                            personName={profile.name}
                            actMediaId={profile.burial?.actMediaId}
                            onView={(url, legend, downloadName) =>
                              setFullscreenImage({ url, legend, downloadName })
                            }
                          />
                        </BurialCard>
                      ) : null}
                    </div>
                  </section>
                ) : null}

                <OtherSourcesSection
                  personId={profile.id}
                  personName={profile.name}
                  sources={profile.otherSources}
                  adminMode={adminMode}
                  saving={saving}
                  generateActMediaId={generateActMediaId}
                  onViewImage={(url, legend, downloadName) =>
                    setFullscreenImage({ url, legend, downloadName })
                  }
                  onAdd={(data, media) => addOtherSource(profile.id, data, media)}
                  onUpdate={(index, data) =>
                    updateOtherSource(profile.id, index, data)
                  }
                  onRemove={(index) => removeOtherSource(profile.id, index)}
                  onSetMedia={(index, mediaId, url, legend) =>
                    setOtherSourceMedia(profile.id, index, mediaId, url, legend)
                  }
                  onUpdateMediaLegend={(mediaId, legend) =>
                    updateMedia(mediaId, { legend })
                  }
                  onRemoveMedia={(mediaId) => removeEventAct(mediaId)}
                />
              </div>
              </>
            )}
          </>
        )}
      </aside>

      {profile && adminMode ? (
        <AvatarCropDialog
          open={avatarCropOpen}
          personId={profile.id}
          onClose={() => setAvatarCropOpen(false)}
          onUploaded={(url) => updateAvatar(profile.id, url)}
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

function LifeEventBox({ label, event }: { label: string; event: LifeEvent | null }) {
  const date = event ? formatLifeEventDate(event) : null;
  const place = event?.place?.trim() || null;
  const hasContent = Boolean(date || place);

  return (
    <div className="flex h-full min-h-[4.5rem] flex-col rounded-lg border border-[#e8dfd0] bg-white px-2.5 py-2">
      <div className="flex items-center justify-between gap-1">
        <p className="text-[10px] font-medium uppercase tracking-wider text-[#a8957a]">
          {label}
        </p>
        <EventSourceInfoButton source={event?.source} www={event?.www} />
      </div>
      {hasContent ? (
        <>
          {date ? (
            <p className="mt-1 text-sm leading-snug text-[#3d3428]">{date}</p>
          ) : null}
          {place ? (
            <p className="mt-1 flex items-start gap-1 text-xs leading-snug text-[#6b5f4f]">
              <MapPin className="mt-0.5 h-3 w-3 shrink-0 text-[#a8957a]" aria-hidden />
              <span>{place}</span>
            </p>
          ) : null}
        </>
      ) : (
        <p className="mt-1 text-sm text-[#c4b49a]">—</p>
      )}
    </div>
  );
}

function hasBurialDetails(burial: LifeEvent | null | undefined): boolean {
  if (!burial) return false;
  return Boolean(
    formatLifeEventDate(burial) ||
      burial.place?.trim() ||
      burial.address?.trim() ||
      burial.placeId?.trim() ||
      burial.note?.trim() ||
      burial.source?.trim() ||
      burial.www?.trim() ||
      getActMedia(burial.actMediaId),
  );
}

function BurialSourceViewButton({
  personName,
  actMediaId,
  onView,
}: {
  personName: string;
  actMediaId?: string;
  onView: (url: string, legend: string, downloadName: string) => void;
}) {
  return (
    <EventActButton
      actMediaId={actMediaId}
      viewLabel="Voir la source"
      addLabel="Ajouter une image"
      defaultLegend={ACT_LEGENDS.burial}
      adminMode={false}
      generateActMediaId={() => ""}
      onView={(url, legend) =>
        onView(
          url,
          legend,
          actDownloadName(legend.trim() || ACT_LEGENDS.burial, [personName]),
        )
      }
      onUpload={async () => false}
      onRemove={async () => false}
    />
  );
}

function BurialCard({
  burial,
  linkedPlace,
  children,
}: {
  burial: LifeEvent | null;
  linkedPlace?: {
    place: NonNullable<ReturnType<typeof getPlace>>;
    peopleCount: number;
    onOpen: () => void;
  } | null;
  children?: ReactNode;
}) {
  const date = burial ? formatLifeEventDate(burial) : null;
  const place = burial?.place?.trim() || null;
  const address = burial?.address?.trim() || null;
  const note = burial?.note?.trim() || null;
  const hasLocation = Boolean(place || address);
  const showTextLocation = hasLocation && !linkedPlace;

  return (
    <div className="rounded-lg border border-[#e8dfd0] bg-white px-3 py-2.5">
      <div className="flex items-center justify-between gap-1">
        <p className="text-[10px] font-medium uppercase tracking-wider text-[#a8957a]">
          {date ?? "Inhumation"}
        </p>
        <EventSourceInfoButton source={burial?.source} www={burial?.www} />
      </div>
      {linkedPlace ? (
        <div className="mt-2">
          <PlaceBurialCard
            place={linkedPlace.place}
            peopleCount={linkedPlace.peopleCount}
            onOpen={linkedPlace.onOpen}
          />
        </div>
      ) : null}
      {showTextLocation ? (
        <div className="mt-1.5 flex items-start gap-1.5">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#a8957a]" aria-hidden />
          <div className="min-w-0 space-y-0.5 text-sm leading-snug text-[#5c5244]">
            {place ? <p>{place}</p> : null}
            {address ? (
              <p className={`whitespace-pre-line ${place ? "text-xs text-[#8b7d6b]" : ""}`}>
                {address}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
      {!linkedPlace && !hasLocation ? (
        <div className="mt-1.5 flex items-start gap-1.5">
          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#a8957a]" aria-hidden />
          <p className="text-sm text-[#c4b49a]">Lieu non précisé</p>
        </div>
      ) : null}
      {note ? (
        <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-[#6b5f4f]">
          {note}
        </p>
      ) : null}
      {children ? <div className="mt-2.5">{children}</div> : null}
    </div>
  );
}

function formatResidencePostalLine(residence: Residence): string | null {
  const parts = [
    residence.postalCode?.trim(),
    residence.city?.trim(),
    residence.country?.trim(),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(" ") : null;
}

function ResidenceCard({ residence }: { residence: Residence }) {
  const date = formatLifeEventDate(residence);
  const place = residence.place?.trim() || null;
  const address = residence.address?.trim() || null;
  const postalLine = formatResidencePostalLine(residence);

  return (
    <div className="rounded-lg border border-[#e8dfd0] bg-white px-3 py-2.5">
      {date ? (
        <p className="text-[10px] font-medium uppercase tracking-wider text-[#a8957a]">
          {date}
        </p>
      ) : null}
      <div className={`flex items-start gap-1.5 ${date ? "mt-1.5" : ""}`}>
        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#a8957a]" aria-hidden />
        <div className="min-w-0 space-y-0.5 text-sm leading-snug text-[#5c5244]">
          {address ? <p className="whitespace-pre-line">{address}</p> : null}
          {postalLine ? <p>{postalLine}</p> : null}
          {place ? (
            <p className={address || postalLine ? "text-xs text-[#8b7d6b]" : undefined}>
              {place}
            </p>
          ) : null}
          {!address && !postalLine && !place ? (
            <p className="text-[#c4b49a]">Adresse non précisée</p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function ProfileActionButton({
  icon: Icon,
  label,
  active,
  onClick,
  disabled = false,
}: {
  icon: LucideIcon;
  label: string;
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
        active
          ? "border-[#6b7d5a] bg-[#eef4e8] text-[#4a5c3d]"
          : "border-[#e8dfd0] bg-white text-[#3d3428] hover:border-[#d4c4a8] hover:bg-[#faf6ef]"
      }`}
      aria-pressed={active}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      {label}
    </button>
  );
}

function RelationshipCard({
  id,
  name,
  gender,
  avatarUrl,
  years,
  compact = false,
  onSelect,
}: {
  id: string;
  name: string;
  gender: MemberGender;
  avatarUrl?: string;
  years: string;
  compact?: boolean;
  onSelect: (id: string) => void;
}) {
  const hasAvatar = Boolean(avatarUrl?.trim());

  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      className={`flex cursor-pointer items-center gap-2 rounded-lg border border-[#e8dfd0] bg-white text-left transition-colors hover:border-[#d4c4a8] hover:bg-[#faf6ef] ${
        compact ? "px-2 py-1.5" : "w-full px-3 py-2"
      }`}
    >
      <div
        className={`flex shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#e8dfd0] ${
          hasAvatar ? "bg-white" : "bg-[#faf6ef]"
        } ${compact ? "h-8 w-8" : "h-10 w-10"}`}
      >
        <ProfileAvatar
          gender={gender}
          src={hasAvatar ? avatarUrl : undefined}
          alt={name}
          className={
            hasAvatar
              ? "h-full w-full"
              : `${compact ? "h-4.5 w-4.5" : "h-5 w-5"} text-[#a8957a]`
          }
          strokeWidth={1.25}
        />
      </div>
      <div className="min-w-0">
        <p className={`truncate font-medium text-[#3d3428] ${compact ? "text-xs" : "text-sm"}`}>
          {name}
        </p>
        <p className="text-[10px] text-[#8b7d6b]">{years}</p>
      </div>
    </button>
  );
}
