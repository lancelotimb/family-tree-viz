import { allGivenNames, resolveDisplayName, splitGivenName } from "./gedcomParser";
import type {
  FamilyGraph,
  Individual,
  LifeEvent,
  MediaItem,
  MemberGender,
  OtherSource,
  Residence,
  Union,
} from "./types";

export type ResidenceFormData = {
  date: string;
  place: string;
  address: string;
  city: string;
  postalCode: string;
  country: string;
};

export type PersonFormData = {
  /** All legal given names (civil registry order), space-separated. */
  givenNames: string;
  /** Daily-use given name (`_RUFNAME`). */
  usedGivenName: string;
  familyName: string;
  gender: MemberGender;
  birthYear: string;
  birthPlace: string;
  deathYear: string;
  deathPlace: string;
  burialDate: string;
  burialPlace: string;
  burialAddress: string;
  burialNote: string;
  burialSource: string;
  burialWww: string;
  residences: ResidenceFormData[];
  occupation: string;
  biography: string;
  researchNotes: string;
  famc: string | null;
};

export function emptyResidenceForm(): ResidenceFormData {
  return {
    date: "",
    place: "",
    address: "",
    city: "",
    postalCode: "",
    country: "",
  };
}

function parseYearInput(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const match = trimmed.match(/\d{4}/);
  return match ? Number(match[0]) : null;
}

function buildLifeEvent(yearStr: string, placeStr: string): LifeEvent | null {
  const dateInput = yearStr.trim();
  const year = parseYearInput(dateInput);
  const place = placeStr.trim() || undefined;
  if (year === null && !dateInput && !place) return null;
  return {
    year,
    place,
    date: dateInput || undefined,
  };
}

function buildBurialEvent(
  dateStr: string,
  placeStr: string,
  addressStr: string,
  noteStr: string,
  sourceStr: string,
  wwwStr: string,
): LifeEvent | null {
  const dateInput = dateStr.trim();
  const year = parseYearInput(dateInput);
  const place = placeStr.trim();
  const address = addressStr.trim();
  const note = noteStr.trim();
  const source = sourceStr.trim();
  const www = wwwStr.trim();
  if (!dateInput && !place && !address && !note && !source && !www) return null;
  return {
    year,
    date: dateInput || undefined,
    ...(place ? { place } : {}),
    ...(address ? { address } : {}),
    ...(note ? { note } : {}),
    ...(source ? { source } : {}),
    ...(www ? { www } : {}),
  };
}

function residenceToForm(residence: Residence): ResidenceFormData {
  return {
    date: residence.date ?? (residence.year !== null ? String(residence.year) : ""),
    place: residence.place ?? "",
    address: residence.address ?? "",
    city: residence.city ?? "",
    postalCode: residence.postalCode ?? "",
    country: residence.country ?? "",
  };
}

function buildResidence(data: ResidenceFormData): Residence | null {
  const dateInput = data.date.trim();
  const year = parseYearInput(dateInput);
  const place = data.place.trim();
  const address = data.address.trim();
  const city = data.city.trim();
  const postalCode = data.postalCode.trim();
  const country = data.country.trim();
  if (!dateInput && !place && !address && !city && !postalCode && !country) return null;
  return {
    year,
    date: dateInput || undefined,
    ...(place ? { place } : {}),
    ...(address ? { address } : {}),
    ...(city ? { city } : {}),
    ...(postalCode ? { postalCode } : {}),
    ...(country ? { country } : {}),
  };
}

/** Preserve act media + SOUR/WWW citation + shared place across form rebuilds. */
function copyLifeEventExtras(target: LifeEvent, source: LifeEvent | null | undefined): void {
  if (!source) return;
  if (source.actMediaId) target.actMediaId = source.actMediaId;
  if (source.source?.trim()) target.source = source.source;
  if (source.www?.trim()) target.www = source.www;
  if (source.placeId?.trim()) target.placeId = source.placeId.trim();
}

function applyCitation(
  event: LifeEvent,
  citation: { source: string; www: string },
): void {
  const source = citation.source.trim();
  const www = citation.www.trim();
  if (source) event.source = source;
  else delete event.source;
  if (www) event.www = www;
  else delete event.www;
}

function buildName(givenNames: string, familyName: string): string {
  return `${givenNames.trim()} ${familyName.trim()}`.replace(/\s+/g, " ").trim();
}

function splitFormGivenNames(givenNames: string): {
  primaryGivenName: string;
  middleNames: string;
} {
  const normalized = givenNames.replace(/\s+/g, " ").trim();
  const { firstName, middleNames } = splitGivenName(normalized);
  return {
    primaryGivenName: firstName || normalized || "Unknown",
    middleNames,
  };
}

export function individualToFormData(individual: Individual): PersonFormData {
  const birth = lifeEventToForm(individual.birth);
  const death = lifeEventToForm(individual.death);
  const burial = lifeEventToForm(individual.burial);
  return {
    givenNames: allGivenNames(individual),
    usedGivenName: individual.usedGivenName,
    familyName: individual.familyName,
    gender: individual.gender,
    birthYear: birth.date,
    birthPlace: birth.place,
    deathYear: death.date,
    deathPlace: death.place,
    burialDate: burial.date,
    burialPlace: burial.place,
    burialAddress: individual.burial?.address ?? "",
    burialNote: individual.burial?.note ?? "",
    burialSource: individual.burial?.source ?? "",
    burialWww: individual.burial?.www ?? "",
    residences: individual.residences.map(residenceToForm),
    occupation: individual.occupation,
    biography: individual.biography,
    researchNotes: individual.researchNotes,
    famc: individual.famc,
  };
}

export function formDataToIndividual(id: string, data: PersonFormData): Individual {
  const { primaryGivenName, middleNames } = splitFormGivenNames(data.givenNames);
  const familyName = data.familyName.trim().toUpperCase() || "UNKNOWN";
  const usedGivenName = data.usedGivenName.trim();
  const birth = buildLifeEvent(data.birthYear, data.birthPlace) ?? { year: null };
  const death = buildLifeEvent(data.deathYear, data.deathPlace);
  const burial = buildBurialEvent(
    data.burialDate,
    data.burialPlace,
    data.burialAddress,
    data.burialNote,
    data.burialSource,
    data.burialWww,
  );
  const residences = data.residences
    .map(buildResidence)
    .filter((residence): residence is Residence => residence !== null);

  const individual = {
    id,
    name: buildName(data.givenNames.trim() || primaryGivenName, familyName),
    usedGivenName,
    middleNames,
    familyName,
    gender: data.gender,
    birth,
    death,
    burial,
    residences,
    occupation: data.occupation.trim(),
    biography: data.biography.trim(),
    researchNotes: data.researchNotes.trim(),
    otherSources: [] as OtherSource[],
    avatarUrl: "",
    fams: [] as string[],
    famc: data.famc,
    generation: 0,
  };

  return {
    ...individual,
    displayName: resolveDisplayName(individual),
  };
}

function slugify(value: string): string {
  return value.replace(/[^a-zA-Z0-9]/g, "").slice(0, 12) || "New";
}

export function generatePersonId(
  graph: FamilyGraph,
  displayName: string,
  familyName: string,
): string {
  const base = `P_${slugify(displayName)}_${slugify(familyName)}`;
  let id = base;
  let counter = 1;
  while (graph.individuals[id]) {
    id = `${base}_${counter}`;
    counter++;
  }
  return id;
}

/** Deep-clone a graph so React state updates stay immutable. */
export function cloneGraph(graph: FamilyGraph): FamilyGraph {
  return {
    individuals: Object.fromEntries(
      Object.entries(graph.individuals).map(([id, person]) => [
        id,
        {
          ...person,
          fams: [...person.fams],
          birth: { ...person.birth },
          death: person.death ? { ...person.death } : null,
          burial: person.burial ? { ...person.burial } : null,
          residences: person.residences.map((residence) => ({ ...residence })),
          otherSources: (person.otherSources ?? []).map((source) => ({ ...source })),
        },
      ]),
    ),
    unions: Object.fromEntries(
      Object.entries(graph.unions).map(([id, union]) => [
        id,
        {
          ...union,
          partnerIds: [...union.partnerIds],
          childIds: [...union.childIds],
          marriage: union.marriage ? { ...union.marriage } : null,
          divorce: union.divorce ? { ...union.divorce } : null,
        },
      ]),
    ),
    media: Object.fromEntries(
      Object.entries(graph.media).map(([id, item]) => [
        id,
        { ...item, taggedPersonIds: [...item.taggedPersonIds] },
      ]),
    ),
  };
}

export function updatePersonInGraph(
  graph: FamilyGraph,
  personId: string,
  data: PersonFormData,
): FamilyGraph {
  const next = cloneGraph(graph);
  const existing = next.individuals[personId];
  if (!existing) return graph;

  const updated = formDataToIndividual(personId, data);
  updated.fams = [...existing.fams];
  updated.avatarUrl = existing.avatarUrl;
  updated.otherSources = (existing.otherSources ?? []).map((source) => ({ ...source }));
  updated.famc = data.famc;
  copyLifeEventExtras(updated.birth, existing.birth);
  if (existing.death && (existing.death.actMediaId || existing.death.source || existing.death.www)) {
    if (updated.death) {
      copyLifeEventExtras(updated.death, existing.death);
    } else {
      updated.death = { year: null };
      copyLifeEventExtras(updated.death, existing.death);
    }
  }
  // Burial source/www come from the person form; preserve linked act media + tomb.
  if (existing.burial?.actMediaId || existing.burial?.placeId) {
    if (updated.burial) {
      if (existing.burial.actMediaId) {
        updated.burial.actMediaId = existing.burial.actMediaId;
      }
      if (existing.burial.placeId?.trim()) {
        updated.burial.placeId = existing.burial.placeId.trim();
      }
    } else {
      updated.burial = { year: null };
      if (existing.burial.actMediaId) {
        updated.burial.actMediaId = existing.burial.actMediaId;
      }
      if (existing.burial.placeId?.trim()) {
        updated.burial.placeId = existing.burial.placeId.trim();
      }
    }
  }

  if (existing.famc && existing.famc !== data.famc) {
    const oldUnion = next.unions[existing.famc];
    if (oldUnion) {
      oldUnion.childIds = oldUnion.childIds.filter((id) => id !== personId);
    }
  }

  if (data.famc) {
    const birthUnion = next.unions[data.famc];
    if (birthUnion && !birthUnion.childIds.includes(personId)) {
      birthUnion.childIds.push(personId);
    }
  }

  next.individuals[personId] = updated;
  return next;
}

export function addPersonToGraph(
  graph: FamilyGraph,
  data: PersonFormData,
): { graph: FamilyGraph; personId: string } {
  const next = cloneGraph(graph);
  const draft = formDataToIndividual("draft", data);
  const personId = generatePersonId(next, draft.displayName, draft.familyName);
  const person = { ...draft, id: personId };

  if (data.famc) {
    const birthUnion = next.unions[data.famc];
    if (birthUnion) {
      birthUnion.childIds.push(personId);
    }
  }

  next.individuals[personId] = person;
  return { graph: next, personId };
}

export type UnionFormData = {
  partner1Id: string;
  partner2Id: string;
  marriageDate: string;
  marriagePlace: string;
  divorceDate: string;
  divorcePlace: string;
  childIds: string[];
  /** Which partner each child's birth line follows when the union splits. */
  childFollowParent: Record<string, string>;
};

export type RemoveUnionFormData = {
  childFollowParent: Record<string, string>;
};

export type AddMarriageFormData = {
  partner1Id: string;
  partner2Id: string;
  marriageDate: string;
  marriagePlace: string;
};

export function lifeEventToForm(event: LifeEvent | null): { date: string; place: string } {
  return {
    date: event?.date ?? event?.year?.toString() ?? "",
    place: event?.place ?? "",
  };
}

export function unionToFormData(union: Union): UnionFormData {
  const marriage = lifeEventToForm(union.marriage);
  const divorce = lifeEventToForm(union.divorce);
  const defaultParent = union.partnerIds[0] ?? "";
  const childFollowParent: Record<string, string> = {};
  for (const childId of union.childIds) {
    childFollowParent[childId] = defaultParent;
  }
  return {
    partner1Id: union.partnerIds[0] ?? "",
    partner2Id: union.partnerIds[1] ?? "",
    marriageDate: marriage.date,
    marriagePlace: marriage.place,
    divorceDate: divorce.date,
    divorcePlace: divorce.place,
    childIds: [...union.childIds],
    childFollowParent,
  };
}

export function generateUnionId(
  graph: FamilyGraph,
  partner1: Individual,
  partner2: Individual,
): string {
  const base = `F_${slugify(partner1.familyName)}_${slugify(partner1.displayName)}_${slugify(partner2.displayName)}`;
  let id = base;
  let counter = 1;
  while (graph.unions[id]) {
    id = `${base}_${counter}`;
    counter++;
  }
  return id;
}

function findUnionBetween(graph: FamilyGraph, personId1: string, personId2: string): string | null {
  const person = graph.individuals[personId1];
  if (!person) return null;
  for (const unionId of person.fams) {
    const union = graph.unions[unionId];
    if (union?.partnerIds.includes(personId2)) return unionId;
  }
  return null;
}

function syncUnionChildren(next: FamilyGraph, unionId: string, childIds: string[]): void {
  const union = next.unions[unionId];
  if (!union) return;

  const previous = new Set(union.childIds);
  const nextIds = new Set(childIds);

  for (const childId of previous) {
    if (nextIds.has(childId)) continue;
    const child = next.individuals[childId];
    if (child?.famc === unionId) {
      child.famc = null;
    }
  }

  for (const childId of nextIds) {
    const child = next.individuals[childId];
    if (!child) continue;
    if (child.famc && child.famc !== unionId) {
      const oldUnion = next.unions[child.famc];
      if (oldUnion) {
        oldUnion.childIds = oldUnion.childIds.filter((id) => id !== childId);
      }
    }
    child.famc = unionId;
  }

  union.childIds = [...childIds];
}

function unlinkPartnerFromUnion(next: FamilyGraph, unionId: string, partnerId: string): void {
  const person = next.individuals[partnerId];
  if (person) {
    person.fams = person.fams.filter((id) => id !== unionId);
  }
}

function findSingleParentUnion(graph: FamilyGraph, parentId: string): string | null {
  const person = graph.individuals[parentId];
  if (!person) return null;
  for (const unionId of person.fams) {
    const union = graph.unions[unionId];
    if (union?.partnerIds.length === 1 && union.partnerIds[0] === parentId) {
      return unionId;
    }
  }
  return null;
}

function generateSingleParentUnionId(graph: FamilyGraph, parent: Individual): string {
  const base = `F_${slugify(parent.familyName)}_${slugify(parent.displayName)}_solo`;
  let id = base;
  let counter = 1;
  while (graph.unions[id]) {
    id = `${base}_${counter}`;
    counter++;
  }
  return id;
}

function findOrCreateSingleParentUnion(next: FamilyGraph, parentId: string): string {
  const existing = findSingleParentUnion(next, parentId);
  if (existing) return existing;

  const parent = next.individuals[parentId];
  if (!parent) return parentId;

  const unionId = generateSingleParentUnionId(next, parent);
  next.unions[unionId] = {
    id: unionId,
    partnerIds: [parentId],
    childIds: [],
    marriage: null,
    divorce: null,
    generation: 0,
  };
  linkPartnerToUnion(next, unionId, parentId);
  return unionId;
}

function reassignChildToParent(
  next: FamilyGraph,
  childId: string,
  parentId: string,
  removeFromUnionId: string,
): void {
  const child = next.individuals[childId];
  if (!child) return;

  const sourceUnion = next.unions[removeFromUnionId];
  if (sourceUnion) {
    sourceUnion.childIds = sourceUnion.childIds.filter((id) => id !== childId);
  }

  const soloUnionId = findOrCreateSingleParentUnion(next, parentId);
  child.famc = soloUnionId;
  const soloUnion = next.unions[soloUnionId];
  if (!soloUnion.childIds.includes(childId)) {
    soloUnion.childIds.push(childId);
  }
}

function childName(graph: FamilyGraph, childId: string): string {
  return graph.individuals[childId]?.name ?? "cet enfant";
}

function validateChildCustody(
  graph: FamilyGraph,
  childIds: string[],
  validParents: string[],
  childFollowParent: Record<string, string>,
): string | null {
  for (const childId of childIds) {
    const follow = childFollowParent[childId];
    if (!follow || !validParents.includes(follow)) {
      return `Choisissez le parent dont ${childName(graph, childId)} suit la ligne.`;
    }
  }
  return null;
}

function applyChildCustodyOnSplit(
  next: FamilyGraph,
  unionId: string,
  childIds: string[],
  removedParents: string[],
  childFollowParent: Record<string, string>,
): void {
  for (const childId of childIds) {
    const follow = childFollowParent[childId];
    if (follow && removedParents.includes(follow)) {
      reassignChildToParent(next, childId, follow, unionId);
    }
  }
}

function linkPartnerToUnion(next: FamilyGraph, unionId: string, partnerId: string): void {
  const person = next.individuals[partnerId];
  if (!person || person.fams.includes(unionId)) return;
  person.fams.push(unionId);
}

export function updateUnionInGraph(
  graph: FamilyGraph,
  unionId: string,
  data: UnionFormData,
): FamilyGraph | { error: string } {
  const next = cloneGraph(graph);
  const union = next.unions[unionId];
  if (!union) return graph;

  const oldPartners = [...union.partnerIds];
  const newPartners = [data.partner1Id.trim(), data.partner2Id.trim()].filter(Boolean);

  if (newPartners.length === 0) {
    return { error: "Une union doit avoir au moins un partenaire." };
  }
  if (data.partner1Id.trim() && data.partner2Id.trim() && data.partner1Id === data.partner2Id) {
    return { error: "Les partenaires doivent être deux personnes différentes." };
  }

  for (const partnerId of newPartners) {
    if (!next.individuals[partnerId]) {
      return { error: "Un des partenaires, ou les deux, est introuvable." };
    }
  }

  if (newPartners.length === 2) {
    const existing = findUnionBetween(next, newPartners[0], newPartners[1]);
    if (existing && existing !== unionId) {
      return { error: "Ces partenaires sont déjà liés dans une autre union." };
    }
  }

  const removedParents = oldPartners.filter((id) => !newPartners.includes(id));
  const addedParents = newPartners.filter((id) => !oldPartners.includes(id));

  let childIdsForUnion = [...data.childIds];

  if (removedParents.length > 0) {
    const childrenNeedingCustody = [...new Set([...union.childIds, ...data.childIds])];
    if (childrenNeedingCustody.length > 0) {
      const custodyError = validateChildCustody(
        next,
        childrenNeedingCustody,
        oldPartners,
        data.childFollowParent,
      );
      if (custodyError) return { error: custodyError };

      applyChildCustodyOnSplit(
        next,
        unionId,
        childrenNeedingCustody,
        removedParents,
        data.childFollowParent,
      );
    }

    childIdsForUnion = data.childIds.filter((childId) => {
      const follow = data.childFollowParent[childId] ?? newPartners[0];
      return newPartners.includes(follow);
    });
  }

  for (const removed of removedParents) {
    unlinkPartnerFromUnion(next, unionId, removed);
  }
  union.partnerIds = newPartners;
  for (const added of addedParents) {
    linkPartnerToUnion(next, unionId, added);
  }

  const previousMarriage = graph.unions[unionId]?.marriage;
  const previousDivorce = graph.unions[unionId]?.divorce;
  union.marriage = buildLifeEvent(data.marriageDate, data.marriagePlace);
  union.divorce = buildLifeEvent(data.divorceDate, data.divorcePlace);
  if (previousMarriage && (previousMarriage.actMediaId || previousMarriage.source || previousMarriage.www)) {
    union.marriage = union.marriage ?? { year: null };
    copyLifeEventExtras(union.marriage, previousMarriage);
  }
  if (previousDivorce && (previousDivorce.actMediaId || previousDivorce.source || previousDivorce.www)) {
    union.divorce = union.divorce ?? { year: null };
    copyLifeEventExtras(union.divorce, previousDivorce);
  }
  syncUnionChildren(next, unionId, childIdsForUnion);
  return next;
}

export function removeUnionFromGraph(
  graph: FamilyGraph,
  unionId: string,
  data: RemoveUnionFormData,
): FamilyGraph | { error: string } {
  const next = cloneGraph(graph);
  const union = next.unions[unionId];
  if (!union) return graph;

  const partners = [...union.partnerIds];
  if (partners.length === 0) {
    delete next.unions[unionId];
    return next;
  }

  if (union.childIds.length > 0) {
    const custodyError = validateChildCustody(
      next,
      union.childIds,
      partners,
      data.childFollowParent,
    );
    if (custodyError) return { error: custodyError };

    for (const childId of union.childIds) {
      const follow = data.childFollowParent[childId]!;
      reassignChildToParent(next, childId, follow, unionId);
    }
  }

  for (const partnerId of partners) {
    unlinkPartnerFromUnion(next, unionId, partnerId);
  }

  delete next.unions[unionId];
  return next;
}

export function addMarriageToGraph(
  graph: FamilyGraph,
  data: AddMarriageFormData,
): { graph: FamilyGraph; unionId: string } | { error: string } {
  const partner1Id = data.partner1Id.trim();
  const partner2Id = data.partner2Id.trim();
  if (!partner1Id || !partner2Id) {
    return { error: "Les deux partenaires sont obligatoires." };
  }
  if (partner1Id === partner2Id) {
    return { error: "Choisissez deux personnes différentes." };
  }

  const next = cloneGraph(graph);
  const partner1 = next.individuals[partner1Id];
  const partner2 = next.individuals[partner2Id];
  if (!partner1 || !partner2) {
    return { error: "Un des partenaires, ou les deux, est introuvable." };
  }

  const existingUnionId = findUnionBetween(next, partner1Id, partner2Id);
  if (existingUnionId) {
    return { error: "Ces partenaires sont déjà liés dans une union." };
  }

  const unionId = generateUnionId(next, partner1, partner2);
  next.unions[unionId] = {
    id: unionId,
    partnerIds: [partner1Id, partner2Id],
    childIds: [],
    marriage: buildLifeEvent(data.marriageDate, data.marriagePlace),
    divorce: null,
    generation: 0,
  };

  linkPartnerToUnion(next, unionId, partner1Id);
  linkPartnerToUnion(next, unionId, partner2Id);

  return { graph: next, unionId };
}

/** Recompute display name fields from a raw given-name edit. */
export function normalizeNameFields(
  givenNames: string,
  familyName: string,
  usedGivenName?: string,
) {
  const { primaryGivenName, middleNames } = splitFormGivenNames(givenNames);
  return {
    givenNames: middleNames ? `${primaryGivenName} ${middleNames}` : primaryGivenName,
    familyName: familyName.trim().toUpperCase() || "UNKNOWN",
    usedGivenName: usedGivenName?.trim() ?? "",
  };
}

export type MediaFormData = {
  url: string;
  legend: string;
  date?: string;
  taggedPersonIds: string[];
};

export function generateMediaId(graph: FamilyGraph): string {
  let counter = 1;
  let id = `M_photo_${counter}`;
  while (graph.media[id]) {
    counter++;
    id = `M_photo_${counter}`;
  }
  return id;
}

export function generateActMediaId(graph: FamilyGraph): string {
  let counter = 1;
  let id = `M_act_${counter}`;
  while (graph.media[id]) {
    counter++;
    id = `M_act_${counter}`;
  }
  return id;
}

export const ACT_LEGENDS = {
  birth: "Acte de naissance",
  death: "Acte de décès",
  marriage: "Acte de mariage",
  burial: "Registre d'inhumation",
  otherSource: "Image de source",
} as const;

function lifeEventHasNonMediaData(event: LifeEvent): boolean {
  return Boolean(
    event.date?.trim() ||
      event.place?.trim() ||
      event.address?.trim() ||
      event.note?.trim() ||
      event.source?.trim() ||
      event.www?.trim() ||
      event.year !== null,
  );
}

function isActMediaReferenced(graph: FamilyGraph, mediaId: string): boolean {
  for (const person of Object.values(graph.individuals)) {
    if (person.birth.actMediaId === mediaId) return true;
    if (person.death?.actMediaId === mediaId) return true;
    if (person.burial?.actMediaId === mediaId) return true;
    if ((person.otherSources ?? []).some((source) => source.mediaId === mediaId)) {
      return true;
    }
  }
  for (const union of Object.values(graph.unions)) {
    if (union.marriage?.actMediaId === mediaId) return true;
  }
  return false;
}

function removeOrphanActMedia(graph: FamilyGraph, mediaId: string): void {
  const item = graph.media[mediaId];
  if (!item || item.kind !== "act") return;
  if (!isActMediaReferenced(graph, mediaId)) {
    delete graph.media[mediaId];
  }
}

function upsertActMedia(
  graph: FamilyGraph,
  mediaId: string,
  url: string,
  legend: string,
): void {
  graph.media[mediaId] = {
    id: mediaId,
    url: url.trim(),
    legend,
    taggedPersonIds: [],
    kind: "act",
  };
}

function clearActPointerFromEvents(graph: FamilyGraph, mediaId: string): void {
  for (const person of Object.values(graph.individuals)) {
    if (person.birth.actMediaId === mediaId) {
      delete person.birth.actMediaId;
    }
    if (person.death?.actMediaId === mediaId) {
      const death = person.death;
      if (lifeEventHasNonMediaData(death)) {
        const { actMediaId: _removed, ...rest } = death;
        void _removed;
        person.death = rest;
      } else {
        person.death = null;
      }
    }
    if (person.burial?.actMediaId === mediaId) {
      const burial = person.burial;
      if (lifeEventHasNonMediaData(burial)) {
        const { actMediaId: _removed, ...rest } = burial;
        void _removed;
        person.burial = rest;
      } else {
        person.burial = null;
      }
    }
    person.otherSources = person.otherSources ?? [];
    for (const source of person.otherSources) {
      if (source.mediaId === mediaId) {
        delete source.mediaId;
      }
    }
  }
  for (const union of Object.values(graph.unions)) {
    if (union.marriage?.actMediaId === mediaId) {
      const marriage = union.marriage;
      if (lifeEventHasNonMediaData(marriage)) {
        const { actMediaId: _removed, ...rest } = marriage;
        void _removed;
        union.marriage = rest;
      } else {
        union.marriage = null;
      }
    }
  }
}

function replaceActMedia(
  graph: FamilyGraph,
  previousMediaId: string | undefined,
  mediaId: string,
  url: string,
  legend: string,
): void {
  if (previousMediaId && previousMediaId !== mediaId) {
    clearActPointerFromEvents(graph, previousMediaId);
    removeOrphanActMedia(graph, previousMediaId);
  }
  upsertActMedia(graph, mediaId, url, legend);
}

export type EventCitationData = {
  source: string;
  www: string;
};

export function updateBirthCitationInGraph(
  graph: FamilyGraph,
  personId: string,
  citation: EventCitationData,
): FamilyGraph {
  const next = cloneGraph(graph);
  const person = next.individuals[personId];
  if (!person) return graph;
  applyCitation(person.birth, citation);
  return next;
}

export function updateDeathCitationInGraph(
  graph: FamilyGraph,
  personId: string,
  citation: EventCitationData,
): FamilyGraph {
  const next = cloneGraph(graph);
  const person = next.individuals[personId];
  if (!person) return graph;
  person.death = person.death ?? { year: null };
  applyCitation(person.death, citation);
  return next;
}

export function updateMarriageCitationInGraph(
  graph: FamilyGraph,
  unionId: string,
  citation: EventCitationData,
): FamilyGraph {
  const next = cloneGraph(graph);
  const union = next.unions[unionId];
  if (!union) return graph;
  union.marriage = union.marriage ?? { year: null };
  applyCitation(union.marriage, citation);
  return next;
}

export function setBirthActInGraph(
  graph: FamilyGraph,
  personId: string,
  mediaId: string,
  url: string,
  legend: string = ACT_LEGENDS.birth,
): FamilyGraph {
  const next = cloneGraph(graph);
  const person = next.individuals[personId];
  if (!person) return graph;
  const previousMediaId = person.birth.actMediaId;
  replaceActMedia(next, previousMediaId, mediaId, url, legend);
  person.birth.actMediaId = mediaId;
  return next;
}

export function setDeathActInGraph(
  graph: FamilyGraph,
  personId: string,
  mediaId: string,
  url: string,
  legend: string = ACT_LEGENDS.death,
): FamilyGraph {
  const next = cloneGraph(graph);
  const person = next.individuals[personId];
  if (!person) return graph;
  const previousMediaId = person.death?.actMediaId;
  replaceActMedia(next, previousMediaId, mediaId, url, legend);
  person.death = { ...(person.death ?? { year: null }), actMediaId: mediaId };
  return next;
}

export function setMarriageActInGraph(
  graph: FamilyGraph,
  unionId: string,
  mediaId: string,
  url: string,
  legend: string = ACT_LEGENDS.marriage,
): FamilyGraph {
  const next = cloneGraph(graph);
  const union = next.unions[unionId];
  if (!union) return graph;
  const previousMediaId = union.marriage?.actMediaId;
  replaceActMedia(next, previousMediaId, mediaId, url, legend);
  union.marriage = { ...(union.marriage ?? { year: null }), actMediaId: mediaId };
  return next;
}

export function setBurialActInGraph(
  graph: FamilyGraph,
  personId: string,
  mediaId: string,
  url: string,
  legend: string = ACT_LEGENDS.burial,
): FamilyGraph {
  const next = cloneGraph(graph);
  const person = next.individuals[personId];
  if (!person) return graph;
  const previousMediaId = person.burial?.actMediaId;
  replaceActMedia(next, previousMediaId, mediaId, url, legend);
  person.burial = { ...(person.burial ?? { year: null }), actMediaId: mediaId };
  return next;
}

export type OtherSourceFormData = {
  description: string;
  www: string;
};

function normalizeOtherSource(
  data: OtherSourceFormData,
  mediaId?: string,
): OtherSource | null {
  const description = data.description.trim();
  const www = data.www.trim();
  const linkedMediaId = mediaId?.trim() || undefined;
  if (!description && !www && !linkedMediaId) return null;
  return {
    ...(description ? { description } : {}),
    ...(www ? { www } : {}),
    ...(linkedMediaId ? { mediaId: linkedMediaId } : {}),
  };
}

function otherSourceHasContent(source: OtherSource): boolean {
  return Boolean(
    source.description?.trim() || source.www?.trim() || source.mediaId?.trim(),
  );
}

export function addOtherSourceInGraph(
  graph: FamilyGraph,
  personId: string,
  data: OtherSourceFormData,
  media?: { mediaId: string; url: string; legend?: string },
): FamilyGraph | { error: string } {
  const entry = normalizeOtherSource(data, media?.mediaId);
  if (!entry) {
    return { error: "Renseignez au moins une description, un lien ou une image." };
  }
  const next = cloneGraph(graph);
  const person = next.individuals[personId];
  if (!person) return { error: "Personne introuvable." };
  person.otherSources = person.otherSources ?? [];
  if (media?.mediaId && media.url) {
    upsertActMedia(
      next,
      media.mediaId,
      media.url,
      media.legend?.trim() || ACT_LEGENDS.otherSource,
    );
    entry.mediaId = media.mediaId;
  }
  person.otherSources.push(entry);
  return next;
}

export function updateOtherSourceInGraph(
  graph: FamilyGraph,
  personId: string,
  index: number,
  data: OtherSourceFormData,
): FamilyGraph | { error: string } {
  const next = cloneGraph(graph);
  const person = next.individuals[personId];
  if (!person) return { error: "Personne introuvable." };
  const existing = person.otherSources[index];
  if (!existing) return { error: "Source introuvable." };

  const entry = normalizeOtherSource(data, existing.mediaId);
  if (!entry) {
    return { error: "Renseignez au moins une description, un lien ou une image." };
  }
  person.otherSources[index] = entry;
  return next;
}

export function removeOtherSourceInGraph(
  graph: FamilyGraph,
  personId: string,
  index: number,
): FamilyGraph {
  const next = cloneGraph(graph);
  const person = next.individuals[personId];
  if (!person) return graph;
  const existing = person.otherSources[index];
  if (!existing) return graph;
  const mediaId = existing.mediaId;
  person.otherSources.splice(index, 1);
  if (mediaId) {
    removeOrphanActMedia(next, mediaId);
  }
  return next;
}

export function setOtherSourceMediaInGraph(
  graph: FamilyGraph,
  personId: string,
  index: number,
  mediaId: string,
  url: string,
  legend: string = ACT_LEGENDS.otherSource,
): FamilyGraph {
  const next = cloneGraph(graph);
  const person = next.individuals[personId];
  if (!person) return graph;
  const existing = person.otherSources[index];
  if (!existing) return graph;
  const previousMediaId = existing.mediaId;
  replaceActMedia(next, previousMediaId, mediaId, url, legend);
  existing.mediaId = mediaId;
  return next;
}

export function removeEventActFromGraph(graph: FamilyGraph, mediaId: string): FamilyGraph {
  const next = cloneGraph(graph);
  clearActPointerFromEvents(next, mediaId);
  for (const person of Object.values(next.individuals)) {
    person.otherSources = (person.otherSources ?? []).filter(otherSourceHasContent);
  }
  removeOrphanActMedia(next, mediaId);
  return next;
}

export function updatePersonAvatarInGraph(
  graph: FamilyGraph,
  personId: string,
  avatarUrl: string,
): FamilyGraph {
  const next = cloneGraph(graph);
  const person = next.individuals[personId];
  if (!person) return graph;
  person.avatarUrl = avatarUrl;
  return next;
}

export function addMediaToGraph(
  graph: FamilyGraph,
  mediaId: string,
  data: MediaFormData,
): FamilyGraph {
  const next = cloneGraph(graph);
  const date = data.date?.trim();
  next.media[mediaId] = {
    id: mediaId,
    url: data.url.trim(),
    legend: data.legend,
    ...(date ? { date } : {}),
    taggedPersonIds: [...new Set(data.taggedPersonIds)],
    kind: "gallery",
  };
  return next;
}

export function updateMediaInGraph(
  graph: FamilyGraph,
  mediaId: string,
  data: Partial<MediaFormData>,
): FamilyGraph {
  const next = cloneGraph(graph);
  const existing = next.media[mediaId];
  if (!existing) return graph;
  if (data.url !== undefined) existing.url = data.url.trim();
  if (data.legend !== undefined) existing.legend = data.legend;
  if (data.date !== undefined) {
    const date = data.date.trim();
    if (date) existing.date = date;
    else delete existing.date;
  }
  if (data.taggedPersonIds !== undefined) {
    existing.taggedPersonIds = [...new Set(data.taggedPersonIds)];
  }
  return next;
}

export function removeMediaFromGraph(graph: FamilyGraph, mediaId: string): FamilyGraph {
  const next = cloneGraph(graph);
  delete next.media[mediaId];
  return next;
}
