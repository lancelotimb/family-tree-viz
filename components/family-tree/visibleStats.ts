import type { Edge } from "@xyflow/react";
import { individuals, unionInLineage, unions } from "./familyGraph";
import { isBornByYear } from "./timeUtils";
import type { Union } from "./types";

export type VisibleStats = {
  individuals: number;
  marriages: number;
  generations: number;
  familyNames: number;
};

type BranchEdgeData = {
  familyName?: string;
};

function edgeFamilyName(edge: Edge): string | null {
  return (edge.data as BranchEdgeData | undefined)?.familyName ?? null;
}

function unionFamilyName(union: Union): string {
  const childFamilyName = union.childIds
    .map((id) => individuals[id]?.familyName)
    .find(Boolean);
  if (childFamilyName) return childFamilyName;
  const partnerFamilyName = union.partnerIds
    .map((id) => individuals[id]?.familyName)
    .find(Boolean);
  return partnerFamilyName ?? "UNKNOWN";
}

export type VisibleStatsInput = {
  edges: Edge[];
  visibleFamilyNames: Set<string>;
  lineagePersonIds: Set<string> | null;
  aliveAtYear: number | null;
};

export function computeVisibleStats({
  edges,
  visibleFamilyNames,
  lineagePersonIds,
  aliveAtYear,
}: VisibleStatsInput): VisibleStats {
  const isPersonStructurallyVisible = (id: string, familyName: string) => {
    if (!visibleFamilyNames.has(familyName)) return false;
    if (lineagePersonIds && !lineagePersonIds.has(id)) return false;
    return true;
  };

  const isPersonHiddenByYear = (id: string) => {
    if (aliveAtYear === null) return false;
    const person = individuals[id];
    if (!person) return false;
    return !isBornByYear(person.birth.year, aliveAtYear);
  };

  const isEdgeVisibleByLineage = (edge: Edge) => {
    if (!lineagePersonIds) return true;
    if (individuals[edge.source] && !lineagePersonIds.has(edge.source)) return false;
    if (individuals[edge.target] && !lineagePersonIds.has(edge.target)) return false;
    return true;
  };

  const isEdgeEndpointStructurallyVisible = (id: string) => {
    const person = individuals[id];
    if (!person) return true;
    return isPersonStructurallyVisible(id, person.familyName);
  };

  const visibleUnionNodeIds = new Set<string>();
  for (const edge of edges) {
    const familyName = edgeFamilyName(edge);
    if (!familyName || !visibleFamilyNames.has(familyName)) continue;
    if (!isEdgeVisibleByLineage(edge)) continue;
    if (
      !isEdgeEndpointStructurallyVisible(edge.source) ||
      !isEdgeEndpointStructurallyVisible(edge.target)
    ) {
      continue;
    }
    visibleUnionNodeIds.add(edge.source);
    visibleUnionNodeIds.add(edge.target);
  }

  const isUnionHiddenByYear = (unionId: string) => {
    if (aliveAtYear === null) return false;
    const union = unions[unionId];
    if (!union) return false;
    return !union.partnerIds.some(
      (partnerId) =>
        !isPersonHiddenByYear(partnerId) &&
        isPersonStructurallyVisible(
          partnerId,
          individuals[partnerId]?.familyName ?? "",
        ),
    );
  };

  let individualsCount = 0;
  const generationSet = new Set<number>();
  const familyNameSet = new Set<string>();

  for (const person of Object.values(individuals)) {
    if (!isPersonStructurallyVisible(person.id, person.familyName)) continue;
    if (isPersonHiddenByYear(person.id)) continue;
    individualsCount++;
    generationSet.add(person.generation);
    familyNameSet.add(person.familyName);
  }

  let marriagesCount = 0;
  for (const union of Object.values(unions)) {
    const familyName = unionFamilyName(union);
    const hiddenByFamily =
      !visibleUnionNodeIds.has(union.id) && !visibleFamilyNames.has(familyName);
    const hiddenByLineage =
      lineagePersonIds !== null && !unionInLineage(union.id, lineagePersonIds);
    const hidden = hiddenByFamily || hiddenByLineage || isUnionHiddenByYear(union.id);
    if (!hidden) marriagesCount++;
  }

  return {
    individuals: individualsCount,
    marriages: marriagesCount,
    generations: generationSet.size,
    familyNames: familyNameSet.size,
  };
}
