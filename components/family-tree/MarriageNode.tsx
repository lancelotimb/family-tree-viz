"use client";

import { useCallback } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { EventActCheck } from "./EventActCheck";
import { useFamilyGraphAdmin } from "./FamilyGraphContext";
import { useFamilyTreeActions } from "./familyTreeActionsContext";
import { familyHighlight } from "./familyHighlightColors";
import { getUnion, unionSearchIndex } from "./familyGraph";
import type { UnionNodeData } from "./types";
import { useGraphRevision } from "./useGraphRevision";
import { useLongPress } from "./useLongPress";

function unionTooltip(union: UnionNodeData): string | undefined {
  if (!union.marriageYear) return undefined;
  return `Marié(e) en ${union.marriageYear}${union.divorced ? " (divorcé(e))" : ""}`;
}

/**
 * The "marriage node": partners connect to its top and children branch from its
 * bottom, giving every child a single shared anchor instead of a faked midpoint.
 */
export function MarriageNode({ id, data }: NodeProps) {
  const union = data as UnionNodeData;
  const { adminMode } = useFamilyGraphAdmin();
  const graphRevision = useGraphRevision();
  void graphRevision;
  const { openNodeContextMenu, suppressNextNodeClick } = useFamilyTreeActions();
  const showNamesOnly = union.showNamesOnly ?? false;
  const showYear = !showNamesOnly && union.marriageYear != null;
  const marriageActMediaId = getUnion(id)?.marriage?.actMediaId;

  const unionLabel =
    unionSearchIndex.find((entry) => entry.id === id)?.label ?? "Union";

  const showContextMenu = useCallback(
    (clientX: number, clientY: number) => {
      openNodeContextMenu({
        nodeId: id,
        kind: "union",
        label: unionLabel,
        x: clientX,
        y: clientY,
      });
    },
    [id, unionLabel, openNodeContextMenu],
  );

  const { longPressHandlers } = useLongPress({
    onLongPress: (event) => {
      event.preventDefault();
      suppressNextNodeClick();
      showContextMenu(event.clientX, event.clientY);
    },
  });
  const hoverRelated = union.hoverRelated;
  const pathHighlighted = union.pathHighlighted && !hoverRelated;
  const focusHighlighted = union.focusHighlighted && !hoverRelated && !pathHighlighted;
  const branchColor = union.branchColor;
  const colorByFamily = union.colorByFamily ?? true;

  const highlight = hoverRelated
    ? familyHighlight.hover.related
    : pathHighlighted
      ? familyHighlight.path.related
      : focusHighlighted
        ? familyHighlight.focus.primary
        : null;

  const dotSize = union.singleParent ? "h-2.5 w-2.5" : "h-3.5 w-3.5";

  return (
    <div
      {...longPressHandlers}
      className={`relative flex flex-col items-center justify-center ${
        showYear ? "min-w-9 gap-0.5 pb-0.5" : "h-7 w-7"
      }`}
      style={{ touchAction: "manipulation" }}
      title={unionTooltip(union)}
    >
      <Handle
        id="union-top"
        type="target"
        position={Position.Top}
        className="!h-2 !w-2 !border-0 !bg-transparent !opacity-0"
      />
      <span
        style={{
          borderColor: highlight
            ? highlight.marriageBorder
            : colorByFamily
              ? branchColor.border
              : "#c4b49a",
          backgroundColor: highlight
            ? highlight.marriageFill
            : colorByFamily
              ? branchColor.background
              : "#efe6d4",
        }}
        className={`block shrink-0 rounded-full border transition-all duration-200 ${
          hoverRelated
            ? "family-hover-union"
            : pathHighlighted
              ? "family-path-union"
              : focusHighlighted
                ? "family-focus-union"
                : ""
        } ${dotSize}`}
      />
      {showYear ? (
        <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-medium tabular-nums leading-none text-[#8b7d6b]">
          {union.marriageYear}
          {adminMode ? (
            <EventActCheck
              actMediaId={marriageActMediaId}
              label="Acte de mariage uploadé"
              className="h-2.5 w-2.5 shrink-0"
            />
          ) : null}
        </span>
      ) : null}
      <Handle
        id="union-bottom"
        type="source"
        position={Position.Bottom}
        className="!h-2 !w-2 !border-0 !bg-transparent !opacity-0"
      />
    </div>
  );
}
