"use client";

import {
  memo,
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type MutableRefObject,
  type RefObject,
} from "react";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls, useCursor } from "@react-three/drei";
import * as THREE from "three";
import {
  LineMaterial,
  LineSegments2,
  LineSegmentsGeometry,
  type OrbitControls as OrbitControlsImpl,
} from "three-stdlib";
import {
  computeLayout3D,
  type GenerationPlane,
  type Layout3DResult,
} from "./layout3d";
import { EventActCheck, type EventCitation } from "./EventActCheck";
import {
  getFamilyColor,
  getFamilyHighlight,
  individuals,
  unionSearchIndex,
  unions,
} from "./familyGraph";
import { treeCardName } from "./gedcom";
import type { NodeContextMenuTarget } from "./familyTreeActionsContext";
import { familyHighlight as highlightColors } from "./familyHighlightColors";
import {
  formatCardLifeSpanYears,
  isSameExactLifeDate,
} from "./lifeEventDisplay";
import { isDeceased, isDeceasedAsOfYear } from "./personUtils";
import { ProfileAvatar } from "./ProfileAvatar";
import { isBornByYear } from "./timeUtils";
import { useGraphRevision } from "./useGraphRevision";

const NEUTRAL_STROKE = "#c4b49a";
const NEUTRAL_BORDER = "#d8cab0";
const NEUTRAL_BG = "#fffef9";
const GREY_STROKE = "#b3a791";
const PATH_STROKE = "#48a066";
const FOCUS_STROKE = "#c85f5f";
const FAMILY_STROKE = "#4a8ac8";
const CAMERA_FOV = 45;
const SCENE_BG = "#f4efe5";
// Keep the DOM person cards strictly below the overlay UI (parameters sidebar,
// search, controls) which sits at Tailwind `z-10`, so they never paint over it.
const CARD_Z_RANGE: [number, number] = [9, 0];
const ORBIT_MOUSE_BUTTONS = {
  LEFT: THREE.MOUSE.PAN,
  MIDDLE: THREE.MOUSE.DOLLY,
  RIGHT: THREE.MOUSE.ROTATE,
};
const LINE_WIDTHS = [1.2, 2.6, 3] as const;
const UNION_OPACITIES = [0.9, 0.35, 0.2] as const;
const CARD_DISTANCE_FULL = 120;
const CARD_DISTANCE_NAME = 125;
const YEAR_DISTANCE_IDLE = 38;
const YEAR_DISTANCE_ACTIVE = 34;
const PLACE_EPS = 0.001;

const ANCHOR_STYLE: CSSProperties = {
  position: "absolute",
  top: 0,
  left: 0,
  transformOrigin: "0 0",
  pointerEvents: "none",
};
const CENTER_STYLE: CSSProperties = {
  position: "absolute",
  transform: "translate3d(-50%, -50%, 0)",
  pointerEvents: "none",
};
const CARD_HOST_STYLE: CSSProperties = {
  position: "absolute",
  inset: 0,
  overflow: "hidden",
  pointerEvents: "none",
};

export type FamilyTree3DControls = {
  resetView: () => void;
  focusPerson: (id: string) => boolean;
  zoomIn: () => void;
  zoomOut: () => void;
};

type FamilyTree3DProps = {
  selectedId: string | null;
  onSelectPerson: (id: string) => void;
  onClearSelection: () => void;
  colorByFamily: boolean;
  greyDeceased: boolean;
  showNamesOnly: boolean;
  visibleFamilyNames: Set<string>;
  lineagePersonIds: Set<string> | null;
  focusHighlightNodeIds: Set<string> | null;
  pathNodeIds: Set<string> | null;
  pathEdgeIds: Set<string> | null;
  aliveAtYear: number | null;
  onOpenNodeContextMenu: (target: NodeContextMenuTarget) => void;
  /** Parent assigns camera controls here for the bottom-right button group. */
  controlsRef?: MutableRefObject<FamilyTree3DControls | null>;
};

type Vec3 = [number, number, number];

type LineSegment = {
  id: string;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  color: string;
  opacity: number;
  lineWidth: number;
};

type UnionDraw = {
  id: string;
  x: number;
  y: number;
  z: number;
  color: string;
  opacity: number;
  radius: number;
};

type PersonVisual = {
  id: string;
  colorByFamily: boolean;
  greyed: boolean;
  selected: boolean;
  dimmed: boolean;
  emphasized: boolean;
  pathHighlighted: boolean;
  focusHighlighted: boolean;
  hoverKind: "primary" | "related" | null;
  showNamesOnly: boolean;
};

type ScreenCard =
  | {
      kind: "person";
      key: string;
      x: number;
      y: number;
      z: number;
      distanceFactor: number;
      visual: PersonVisual;
    }
  | {
      kind: "year";
      key: string;
      x: number;
      y: number;
      z: number;
      distanceFactor: number;
      year: number;
      opacity: number;
      title?: string;
      marriageEvent?: EventCitation | null;
    };

type CardStamp = {
  sx: number;
  sy: number;
  scale: number;
  z: number;
  hidden: boolean;
};

const _world = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _delta = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _projected = new THREE.Vector3();
const _lineColor = new THREE.Color();
const _instanceColor = new THREE.Color();
const _dummy = new THREE.Object3D();
const _cardStamps = new WeakMap<HTMLElement, CardStamp>();

function fitCameraDistance(bounds: Layout3DResult["bounds"]): number {
  const radius = Math.max(bounds.radius, 40);
  const heightSpan = Math.max(bounds.maxY - bounds.minY, 40);
  const fitRadius = Math.max(radius, heightSpan / 2);
  return (fitRadius / Math.tan(((CAMERA_FOV * Math.PI) / 180) / 2)) * 1.2 + 40;
}

/** How far OrbitControls can dolly out while keeping the tree in frame. */
function maxCameraDistance(bounds: Layout3DResult["bounds"]): number {
  return Math.max(fitCameraDistance(bounds) * 10, 4000);
}

function cameraPositionFor(bounds: Layout3DResult["bounds"]): Vec3 {
  const dist = fitCameraDistance(bounds);
  const dir = new THREE.Vector3(0.45, 0.5, 1).normalize();
  return [dir.x * dist, dir.y * dist, dir.z * dist];
}

function personIsDeceased(id: string, aliveAtYear: number | null): boolean {
  const person = individuals[id];
  if (!person) return false;
  return aliveAtYear === null
    ? isDeceased(person.birth.year, person.death?.year ?? null)
    : isDeceasedAsOfYear(person.birth.year, person.death?.year ?? null, aliveAtYear);
}

function personVisible(
  id: string,
  visibleFamilyNames: Set<string>,
  aliveAtYear: number | null,
): boolean {
  const person = individuals[id];
  if (!person) return false;
  if (!visibleFamilyNames.has(person.familyName)) return false;
  if (aliveAtYear !== null && !isBornByYear(person.birth.year, aliveAtYear)) return false;
  return true;
}

/** Union endpoints are not people, so a missing individual does not hide the link. */
function linkEndpointVisible(
  id: string,
  visibleFamilyNames: Set<string>,
  aliveAtYear: number | null,
): boolean {
  const person = individuals[id];
  if (!person) return true;
  return personVisible(id, visibleFamilyNames, aliveAtYear);
}

function unionMarriageTooltip(marriageYear: number | null, divorced: boolean): string | undefined {
  if (!marriageYear) return undefined;
  return `Marié(e) en ${marriageYear}${divorced ? " (divorcé(e))" : ""}`;
}

function fallbackCardSize(kind: string): { w: number; h: number } {
  if (kind === "year") return { w: 56, h: 22 };
  if (kind === "name") return { w: 240, h: 46 };
  return { w: 220, h: 190 };
}

/** Screen-space half size, with slack for the selected-card scale. */
function cardMargin(el: HTMLElement, kind: string, scale: number): { halfW: number; halfH: number } {
  let w = Number(el.dataset.bw);
  let h = Number(el.dataset.bh);
  const measuredKind = el.dataset.measuredKind;
  if (el.style.display !== "none" && measuredKind !== kind) {
    const card = el.firstElementChild?.firstElementChild as HTMLElement | null;
    if (card && card.offsetWidth > 0) {
      w = card.offsetWidth;
      h = card.offsetHeight;
      el.dataset.bw = String(w);
      el.dataset.bh = String(h);
      el.dataset.measuredKind = kind;
    }
  }
  if (measuredKind !== kind || !(w > 0) || !(h > 0)) {
    const fallback = fallbackCardSize(kind);
    w = fallback.w;
    h = fallback.h;
  }
  const pad = 1.15;
  return { halfW: (w * scale * pad) / 2, halfH: (h * scale * pad) / 2 };
}

/**
 * Projects every card from one pass. Fully off-screen cards are hidden and
 * skipped, matching drei `<Html center distanceFactor zIndexRange>` for the rest.
 */
function placeCards(
  host: HTMLElement,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
) {
  if (width <= 0 || height <= 0) return;
  camera.updateMatrixWorld();
  const camPos = _camPos.setFromMatrixPosition(camera.matrixWorld);
  camera.getWorldDirection(_camDir);
  const widthHalf = width / 2;
  const heightHalf = height / 2;
  const tanHalf = Math.tan((camera.fov * Math.PI) / 180 / 2);
  const depthSpan = Math.max(camera.far - camera.near, 0.0001);
  const zSlope = (CARD_Z_RANGE[1] - CARD_Z_RANGE[0]) / depthSpan;
  const zIntercept = CARD_Z_RANGE[1] - zSlope * camera.far;

  const nodes = host.children;
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i] as HTMLElement;
    const wx = Number(el.dataset.x);
    const wy = Number(el.dataset.y);
    const wz = Number(el.dataset.z);
    const distanceFactor = Number(el.dataset.distanceFactor);
    if (!Number.isFinite(wx) || !Number.isFinite(distanceFactor)) continue;

    _world.set(wx, wy, wz);
    const dist = Math.max(_world.distanceTo(camPos), 0.001);
    _delta.copy(_world).sub(camPos);
    const behind = _delta.angleTo(_camDir) > Math.PI / 2;

    _projected.copy(_world).project(camera);
    const sx = _projected.x * widthHalf + widthHalf;
    const sy = -_projected.y * heightHalf + heightHalf;
    const scale = distanceFactor / (2 * tanHalf * dist);
    const margin = cardMargin(el, el.dataset.kind ?? "person", scale);
    const offscreen =
      sx < -margin.halfW ||
      sy < -margin.halfH ||
      sx > width + margin.halfW ||
      sy > height + margin.halfH;
    const hidden = behind || offscreen;
    const prev = _cardStamps.get(el);

    if (hidden) {
      if (!prev?.hidden) {
        el.style.display = "none";
        _cardStamps.set(el, { sx, sy, scale, z: prev?.z ?? 0, hidden: true });
      }
      continue;
    }

    const z = Math.round(zSlope * dist + zIntercept);
    const moved =
      !prev ||
      prev.hidden ||
      Math.abs(prev.sx - sx) > PLACE_EPS ||
      Math.abs(prev.sy - sy) > PLACE_EPS ||
      Math.abs(prev.scale - scale) > PLACE_EPS ||
      prev.z !== z;
    if (!moved) continue;

    if (prev?.hidden) el.style.display = "";
    el.style.transform = `translate3d(${sx}px,${sy}px,0) scale(${scale})`;
    el.style.zIndex = String(z);
    _cardStamps.set(el, { sx, sy, scale, z, hidden: false });
  }
}

/** Frames the tree on mount and exposes a reset callback to the parent. */
function CameraRig({
  bounds,
  positions,
  orbitControlsRef,
  viewControlsRef,
  minDistance,
  maxDistance,
  onReady,
}: {
  bounds: Layout3DResult["bounds"];
  positions: Map<string, Vec3>;
  orbitControlsRef: MutableRefObject<OrbitControlsImpl | null>;
  viewControlsRef?: MutableRefObject<FamilyTree3DControls | null>;
  minDistance: number;
  maxDistance: number;
  onReady: () => void;
}) {
  const get = useThree((state) => state.get);
  const invalidate = useThree((state) => state.invalidate);

  useLayoutEffect(() => {
    const camera = get().camera;
    const target = new THREE.Vector3(0, 0, 0);

    if (camera instanceof THREE.PerspectiveCamera) {
      camera.far = maxDistance * 3;
      camera.updateProjectionMatrix();
    }

    const apply = () => {
      const [x, y, z] = cameraPositionFor(bounds);
      camera.position.set(x, y, z);
      camera.updateProjectionMatrix();
      camera.lookAt(target);
      const controls = orbitControlsRef.current;
      if (controls) {
        controls.target.copy(target);
        controls.update();
      }
      invalidate();
    };

    const zoomBy = (factor: number) => {
      const controls = orbitControlsRef.current;
      const currentTarget = controls?.target ?? target;
      const offset = camera.position.clone().sub(currentTarget);
      const nextDistance = THREE.MathUtils.clamp(
        offset.length() * factor,
        minDistance,
        maxDistance,
      );
      offset.setLength(nextDistance);
      camera.position.copy(currentTarget).add(offset);
      camera.updateProjectionMatrix();
      camera.lookAt(currentTarget);
      controls?.update();
      invalidate();
    };

    const focusPerson = (id: string) => {
      const position = positions.get(id);
      if (!position) return false;

      const controls = orbitControlsRef.current;
      const currentTarget = controls?.target ?? target;
      const nextTarget = new THREE.Vector3(...position);
      const direction = camera.position.clone().sub(currentTarget);
      if (direction.lengthSq() === 0) direction.set(0.45, 0.5, 1);
      direction.normalize();
      const nextDistance = THREE.MathUtils.clamp(85, minDistance, maxDistance);
      camera.position.copy(nextTarget).add(direction.multiplyScalar(nextDistance));
      camera.updateProjectionMatrix();
      camera.lookAt(nextTarget);
      if (controls) {
        controls.target.copy(nextTarget);
        controls.update();
      }
      invalidate();
      return true;
    };

    apply();
    onReady();
    if (viewControlsRef) {
      viewControlsRef.current = {
        resetView: apply,
        focusPerson,
        zoomIn: () => zoomBy(0.72),
        zoomOut: () => zoomBy(1 / 0.72),
      };
      return () => {
        viewControlsRef.current = null;
      };
    }
  }, [
    bounds,
    get,
    invalidate,
    maxDistance,
    minDistance,
    onReady,
    orbitControlsRef,
    positions,
    viewControlsRef,
  ]);

  return null;
}

function CardPositioner({
  hostRef,
  cameraRef,
  sizeRef,
}: {
  hostRef: RefObject<HTMLDivElement | null>;
  cameraRef: MutableRefObject<THREE.Camera | null>;
  sizeRef: MutableRefObject<{ width: number; height: number }>;
}) {
  const get = useThree((state) => state.get);

  useLayoutEffect(() => {
    const { camera, size } = get();
    cameraRef.current = camera;
    sizeRef.current = size;
  }, [cameraRef, get, sizeRef]);

  useFrame(() => {
    const host = hostRef.current;
    const { camera: liveCamera, size: liveSize } = get();
    cameraRef.current = liveCamera;
    sizeRef.current = liveSize;
    if (!host || !(liveCamera instanceof THREE.PerspectiveCamera)) return;
    placeCards(host, liveCamera, liveSize.width, liveSize.height);
  });

  return null;
}

/** Translucent disc that visually anchors all the people of one generation. */
function GenerationDisc({ plane }: { plane: GenerationPlane }) {
  return (
    <group position={[0, plane.y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <circleGeometry args={[plane.radius, 64]} />
        <meshBasicMaterial
          color="#cdbfa6"
          transparent
          opacity={0.07}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
      <mesh>
        <ringGeometry args={[plane.radius - 0.6, plane.radius, 64]} />
        <meshBasicMaterial
          color="#b9a888"
          transparent
          opacity={0.35}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

const PersonCard = memo(function PersonCard({
  id,
  colorByFamily,
  greyed,
  selected,
  dimmed,
  emphasized,
  pathHighlighted,
  focusHighlighted,
  hoverKind,
  showNamesOnly,
  onSelect,
  onHover,
  onOpenContextMenu,
}: PersonVisual & {
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onOpenContextMenu: (target: NodeContextMenuTarget) => void;
}) {
  const graphRevision = useGraphRevision();
  void graphRevision;
  const person = individuals[id];
  if (!person) return null;

  const branch = getFamilyColor(person.familyName);
  const hoverHighlight =
    hoverKind === "primary"
      ? highlightColors.hover.primary
      : hoverKind === "related"
        ? highlightColors.hover.related
        : null;
  const borderColor = selected
    ? hoverHighlight?.border ?? "#b8956a"
    : hoverHighlight
      ? hoverHighlight.border
      : colorByFamily
        ? branch.border
        : NEUTRAL_BORDER;
  const textColor = hoverHighlight
    ? hoverHighlight.text
    : colorByFamily
      ? branch.text
      : "#3d3428";
  const avatarColor = hoverHighlight
    ? hoverHighlight.stroke
    : colorByFamily
      ? branch.stroke
      : "#a8957a";
  const birthYear = person.birth.year ?? null;
  const deathYear = person.death?.year ?? null;
  const birthLabel = String(birthYear ?? "?");
  const deathLabel = deathYear != null ? String(deathYear) : null;
  const sameExactDate = isSameExactLifeDate(person.birth, person.death);
  const lifespan = formatCardLifeSpanYears(
    birthYear,
    deathYear,
    person.birth,
    person.death,
  );
  const cardLabel = treeCardName(person.displayName, person.familyName);

  const shouldGrey = greyed && !selected && !emphasized;
  const wrapperOpacity = dimmed ? 0.26 : shouldGrey ? 0.5 : 1;
  const scale = selected ? 1.1 : emphasized ? 1.04 : 1;
  const ring = selected
    ? `0 0 0 2px ${branch.stroke}, 0 6px 18px rgba(120, 80, 40, 0.35)`
    : pathHighlighted
      ? "0 0 0 2px rgba(72,160,102,0.65), 0 6px 16px rgba(40,120,70,0.24)"
      : focusHighlighted
        ? "0 0 0 2px rgba(200,95,95,0.65), 0 6px 16px rgba(130,45,45,0.24)"
        : emphasized
          ? "0 0 0 2px rgba(90,148,208,0.55), 0 6px 16px rgba(45,95,160,0.25)"
          : "0 3px 10px rgba(60, 52, 40, 0.18)";

  const sharedWrapperStyle: CSSProperties = {
    pointerEvents: "auto",
    cursor: "pointer",
    opacity: wrapperOpacity,
    transform: `scale(${scale})`,
    transition: "opacity 150ms ease, transform 150ms ease",
    filter: shouldGrey ? "grayscale(0.85)" : "none",
  };

  const interactionProps = {
    onClick: (event: ReactMouseEvent) => {
      event.stopPropagation();
      onSelect(id);
    },
    onPointerEnter: () => onHover(id),
    onPointerLeave: () => onHover(null),
    onContextMenu: (event: ReactMouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      onOpenContextMenu({
        nodeId: id,
        kind: "person" as const,
        label: person.name,
        x: event.clientX,
        y: event.clientY,
      });
    },
    title: `${person.name} (${person.familyName}) · ${lifespan}`,
  };

  if (showNamesOnly) {
    const compactBg = colorByFamily
      ? hoverHighlight
        ? `color-mix(in srgb, ${branch.background} 32%, ${hoverHighlight.background})`
        : `color-mix(in srgb, ${branch.background} 45%, #fffef9)`
      : hoverHighlight
        ? hoverHighlight.background
        : NEUTRAL_BG;
    return (
      <div
        {...interactionProps}
        style={{
          ...sharedWrapperStyle,
          width: 240,
          height: 46,
          borderRadius: 8,
          border: `1.5px solid ${borderColor}`,
          background: compactBg,
          boxShadow: ring,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "0 8px",
        }}
      >
        <span
          style={{
            fontFamily: "var(--font-playfair), Georgia, serif",
            fontSize: 17,
            fontWeight: 500,
            lineHeight: 1,
            color: textColor,
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis",
            width: "100%",
            textAlign: "center",
          }}
        >
          {cardLabel}
        </span>
      </div>
    );
  }

  const cardBg = colorByFamily
    ? hoverHighlight
      ? `color-mix(in srgb, ${branch.background} 32%, ${hoverHighlight.background})`
      : `color-mix(in srgb, ${branch.background} 45%, #fffef9)`
    : hoverHighlight
      ? hoverHighlight.background
      : NEUTRAL_BG;
  const avatarBg = colorByFamily
    ? `linear-gradient(180deg, ${branch.background}, #f0e8da)`
    : "linear-gradient(180deg, #faf6ef, #f0e8da)";

  return (
    <div
      {...interactionProps}
      style={{
        ...sharedWrapperStyle,
        width: 200,
        borderRadius: 14,
        border: `2px solid ${borderColor}`,
        background: cardBg,
        boxShadow: ring,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "12px 16px",
      }}
    >
      <div
        style={{
          display: "flex",
          height: 56,
          width: 56,
          flexShrink: 0,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: "9999px",
          border: `1px solid ${borderColor}`,
          background: person.avatarUrl ? undefined : avatarBg,
          overflow: "hidden",
        }}
      >
        <ProfileAvatar
          gender={person.gender}
          src={person.avatarUrl || undefined}
          alt={person.name}
          style={
            person.avatarUrl
              ? { height: "100%", width: "100%" }
              : { height: 32, width: 32, color: avatarColor }
          }
        />
      </div>
      <div
        style={{
          marginTop: 8,
          display: "flex",
          height: 40,
          width: "100%",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <p
          style={{
            margin: 0,
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            width: "100%",
            textAlign: "center",
            fontFamily: "var(--font-playfair), Georgia, serif",
            fontSize: 16,
            fontWeight: 500,
            lineHeight: 1.15,
            color: textColor,
            wordBreak: "break-word",
          }}
        >
          {cardLabel}
        </p>
      </div>
      <p
        style={{
          margin: "4px 0 0",
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 2,
          textAlign: "center",
          fontSize: 12,
          letterSpacing: "0.03em",
          color: "#8b7d6b",
          fontFamily: "var(--font-inter), system-ui, sans-serif",
        }}
      >
        {sameExactDate ? (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
            {lifespan}
            <EventActCheck
              event={person.birth}
              altEvent={person.death}
              label="Acte documenté"
              className="shrink-0"
              size={10}
            />
          </span>
        ) : (
          <>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
              {birthLabel}
              <EventActCheck
                event={person.birth}
                label="Acte de naissance documenté"
                className="shrink-0"
                size={10}
              />
            </span>
            <span aria-hidden>–</span>
            {deathLabel ? (
              <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
                {deathLabel}
                <EventActCheck
                  event={person.death}
                  label="Acte de décès documenté"
                  className="shrink-0"
                  size={10}
                />
              </span>
            ) : null}
          </>
        )}
      </p>
    </div>
  );
});

const YearLabel = memo(function YearLabel({
  year,
  opacity,
  title,
  marriageEvent,
}: {
  year: number;
  opacity: number;
  title?: string;
  marriageEvent?: EventCitation | null;
}) {
  return (
    <span
      title={title}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 3,
        fontFamily: "var(--font-inter), system-ui, sans-serif",
        fontSize: 13,
        fontWeight: 600,
        fontVariantNumeric: "tabular-nums",
        lineHeight: 1,
        color: "#ffffff",
        textShadow: "0 0 3px rgba(0,0,0,0.55), 0 1px 2px rgba(0,0,0,0.45)",
        whiteSpace: "nowrap",
        opacity,
      }}
    >
      {year}
      <EventActCheck
        event={marriageEvent}
        label="Acte de mariage documenté"
        className="shrink-0"
        size={11}
      />
    </span>
  );
});

function CardAnchor({
  card,
  onSelect,
  onHover,
  onOpenContextMenu,
}: {
  card: ScreenCard;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onOpenContextMenu: (target: NodeContextMenuTarget) => void;
}) {
  const kind = card.kind === "year" ? "year" : card.visual.showNamesOnly ? "name" : "person";
  return (
    <div
      data-kind={kind}
      data-x={card.x}
      data-y={card.y}
      data-z={card.z}
      data-distance-factor={card.distanceFactor}
      style={ANCHOR_STYLE}
    >
      <div style={CENTER_STYLE}>
        {card.kind === "year" ? (
          <YearLabel
            year={card.year}
            opacity={card.opacity}
            title={card.title}
            marriageEvent={card.marriageEvent}
          />
        ) : (
          <PersonCard
            {...card.visual}
            onSelect={onSelect}
            onHover={onHover}
            onOpenContextMenu={onOpenContextMenu}
          />
        )}
      </div>
    </div>
  );
}

function CardOverlay({
  hostRef,
  cards,
  cameraRef,
  sizeRef,
  onSelect,
  onHover,
  onOpenContextMenu,
}: {
  hostRef: RefObject<HTMLDivElement | null>;
  cards: ScreenCard[];
  cameraRef: MutableRefObject<THREE.Camera | null>;
  sizeRef: MutableRefObject<{ width: number; height: number }>;
  onSelect: (id: string) => void;
  onHover: (id: string | null) => void;
  onOpenContextMenu: (target: NodeContextMenuTarget) => void;
}) {
  useLayoutEffect(() => {
    const host = hostRef.current;
    const camera = cameraRef.current;
    if (!host || !(camera instanceof THREE.PerspectiveCamera)) return;
    placeCards(host, camera, sizeRef.current.width, sizeRef.current.height);
  });

  return (
    <div ref={hostRef} style={CARD_HOST_STYLE}>
      {cards.map((card) => (
        <CardAnchor
          key={card.key}
          card={card}
          onSelect={onSelect}
          onHover={onHover}
          onOpenContextMenu={onOpenContextMenu}
        />
      ))}
    </div>
  );
}

function writeLineColors(segments: LineSegment[], colors: Float32Array) {
  let offset = 0;
  for (const segment of segments) {
    _lineColor.set(segment.color);
    const { r, g, b } = _lineColor;
    colors[offset++] = r;
    colors[offset++] = g;
    colors[offset++] = b;
    colors[offset++] = segment.opacity;
    colors[offset++] = r;
    colors[offset++] = g;
    colors[offset++] = b;
    colors[offset++] = segment.opacity;
  }
}

/** Fat lines grouped by width. Hover rewrites colors; positions stay while membership does. */
function LineBucket({
  lineWidth,
  segments,
  resolution,
}: {
  lineWidth: number;
  segments: LineSegment[];
  resolution: readonly [number, number];
}) {
  const groupRef = useRef<THREE.Group>(null);
  const lineRef = useRef<LineSegments2 | null>(null);

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    const material = new LineMaterial({
      color: 0xffffff,
      vertexColors: true,
      linewidth: lineWidth,
      transparent: true,
      opacity: 1,
      depthTest: true,
      depthWrite: true,
    });
    material.defines.USE_LINE_COLOR_ALPHA = "1";
    const mesh = new LineSegments2(new LineSegmentsGeometry(), material);
    mesh.visible = false;
    mesh.frustumCulled = true;
    mesh.userData.membership = "";
    group.add(mesh);
    lineRef.current = mesh;
    return () => {
      group.remove(mesh);
      mesh.geometry.dispose();
      material.dispose();
      lineRef.current = null;
    };
  }, [lineWidth]);

  useLayoutEffect(() => {
    const line = lineRef.current;
    if (!line) return;
    line.material.resolution.set(resolution[0], resolution[1]);
    const bucket = segments.filter((segment) => segment.lineWidth === lineWidth);
    bucket.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    if (bucket.length === 0) {
      line.visible = false;
      line.userData.membership = "";
      return;
    }

    const colors = new Float32Array(bucket.length * 8);
    writeLineColors(bucket, colors);
    const membership = bucket.map((segment) => segment.id).join("\n");
    const colorAttr = line.geometry.getAttribute("instanceColorStart");
    const sameMembers =
      line.userData.membership === membership &&
      colorAttr !== undefined &&
      colorAttr.array.length === colors.length;

    if (sameMembers && "data" in colorAttr) {
      colorAttr.array.set(colors);
      colorAttr.data.needsUpdate = true;
    } else {
      const positions = new Float32Array(bucket.length * 6);
      let positionOffset = 0;
      for (const segment of bucket) {
        positions[positionOffset++] = segment.ax;
        positions[positionOffset++] = segment.ay;
        positions[positionOffset++] = segment.az;
        positions[positionOffset++] = segment.bx;
        positions[positionOffset++] = segment.by;
        positions[positionOffset++] = segment.bz;
      }
      const next = new LineSegmentsGeometry();
      next.setPositions(positions);
      next.setColors(colors, 4);
      const previous = line.geometry;
      line.geometry = next;
      previous.dispose();
      line.computeLineDistances();
      line.userData.membership = membership;
    }
    line.visible = true;
  }, [lineWidth, resolution, segments]);

  return <group ref={groupRef} />;
}

const TreeLines = memo(function TreeLines({
  segments,
}: {
  segments: LineSegment[];
}) {
  const width = useThree((state) => state.size.width);
  const height = useThree((state) => state.size.height);
  const resolution = useMemo(() => [width, height] as const, [width, height]);
  return (
    <group>
      {LINE_WIDTHS.map((lineWidth) => (
        <LineBucket
          key={lineWidth}
          lineWidth={lineWidth}
          segments={segments}
          resolution={resolution}
        />
      ))}
    </group>
  );
});

function UnionBucket({
  opacity,
  items,
  capacity,
  geometry,
  onHover,
  onHoverEnd,
  onContextMenu,
}: {
  opacity: number;
  items: UnionDraw[];
  capacity: number;
  geometry: THREE.SphereGeometry;
  onHover: (id: string) => void;
  onHoverEnd: () => void;
  onContextMenu: (unionId: string, event: ThreeEvent<MouseEvent>) => void;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const idsRef = useRef<string[]>([]);
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#ffffff",
        transparent: true,
        opacity,
        roughness: 1,
        metalness: 0,
        depthTest: true,
        depthWrite: true,
      }),
    [opacity],
  );

  useLayoutEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const ids: string[] = [];
    for (const item of items) {
      if (item.opacity !== opacity) continue;
      _dummy.position.set(item.x, item.y, item.z);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(item.radius);
      _dummy.updateMatrix();
      mesh.setMatrixAt(ids.length, _dummy.matrix);
      _instanceColor.set(item.color);
      mesh.setColorAt(ids.length, _instanceColor);
      ids.push(item.id);
    }
    mesh.count = ids.length;
    mesh.visible = ids.length > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (ids.length > 0) mesh.computeBoundingSphere();
    idsRef.current = ids;
  }, [capacity, items, opacity]);

  useLayoutEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  const hover = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    const id = idsRef.current[event.instanceId ?? -1];
    if (id) onHover(id);
  };

  return (
    <instancedMesh
      ref={meshRef}
      args={[geometry, material, capacity]}
      dispose={null}
      frustumCulled
      onPointerOver={hover}
      onPointerMove={hover}
      onPointerOut={(event) => {
        event.stopPropagation();
        onHoverEnd();
      }}
      onContextMenu={(event) => {
        event.stopPropagation();
        event.nativeEvent.preventDefault();
        const id = idsRef.current[event.instanceId ?? -1];
        if (id) onContextMenu(id, event);
      }}
    />
  );
}

const UnionMarkers = memo(function UnionMarkers({
  items,
  onHover,
  onHoverEnd,
  onContextMenu,
}: {
  items: UnionDraw[];
  onHover: (id: string) => void;
  onHoverEnd: () => void;
  onContextMenu: (unionId: string, event: ThreeEvent<MouseEvent>) => void;
}) {
  const geometry = useMemo(() => new THREE.SphereGeometry(1, 16, 16), []);
  const [capacity, setCapacity] = useState(() => Math.max(items.length, 1));
  if (items.length > capacity) setCapacity(items.length);

  useLayoutEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  return (
    <group>
      {UNION_OPACITIES.map((opacity) => (
        <UnionBucket
          key={opacity}
          opacity={opacity}
          items={items}
          capacity={capacity}
          geometry={geometry}
          onHover={onHover}
          onHoverEnd={onHoverEnd}
          onContextMenu={onContextMenu}
        />
      ))}
    </group>
  );
});

function SceneContent({
  layout,
  positions,
  segments,
  unionItems,
  anchorHostRef,
  cameraRef,
  sizeRef,
  hoveredUnion,
  onHoverUnion,
  onHoverUnionEnd,
  onOpenUnionContext,
  viewControlsRef,
  onCameraReady,
}: {
  layout: Layout3DResult;
  positions: Map<string, Vec3>;
  segments: LineSegment[];
  unionItems: UnionDraw[];
  anchorHostRef: RefObject<HTMLDivElement | null>;
  cameraRef: MutableRefObject<THREE.Camera | null>;
  sizeRef: MutableRefObject<{ width: number; height: number }>;
  hoveredUnion: boolean;
  onHoverUnion: (id: string) => void;
  onHoverUnionEnd: () => void;
  onOpenUnionContext: (unionId: string, event: ThreeEvent<MouseEvent>) => void;
  viewControlsRef?: MutableRefObject<FamilyTree3DControls | null>;
  onCameraReady: () => void;
}) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null);
  useCursor(hoveredUnion, "pointer", "auto");
  const minDistance = 20;
  const maxDistance = maxCameraDistance(layout.bounds);

  return (
    <>
      <color attach="background" args={[SCENE_BG]} />
      <ambientLight intensity={0.95} />
      <directionalLight position={[60, 120, 80]} intensity={0.5} />

      {layout.planes.map((plane) => (
        <GenerationDisc key={plane.generation} plane={plane} />
      ))}

      <TreeLines segments={segments} />
      <UnionMarkers
        items={unionItems}
        onHover={onHoverUnion}
        onHoverEnd={onHoverUnionEnd}
        onContextMenu={onOpenUnionContext}
      />

      <CardPositioner hostRef={anchorHostRef} cameraRef={cameraRef} sizeRef={sizeRef} />
      <CameraRig
        bounds={layout.bounds}
        positions={positions}
        orbitControlsRef={controlsRef}
        viewControlsRef={viewControlsRef}
        minDistance={minDistance}
        maxDistance={maxDistance}
        onReady={onCameraReady}
      />
      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.12}
        mouseButtons={ORBIT_MOUSE_BUTTONS}
        rotateSpeed={0.6}
        zoomSpeed={0.8}
        panSpeed={0.7}
        maxDistance={maxDistance}
        minDistance={minDistance}
      />
    </>
  );
}

export function FamilyTree3D({
  selectedId,
  onSelectPerson,
  onClearSelection,
  colorByFamily,
  greyDeceased,
  showNamesOnly,
  visibleFamilyNames,
  lineagePersonIds,
  focusHighlightNodeIds,
  pathNodeIds,
  pathEdgeIds,
  aliveAtYear,
  onOpenNodeContextMenu,
  controlsRef,
}: FamilyTree3DProps) {
  const graphRevision = useGraphRevision();
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hoveredUnionId, setHoveredUnionId] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);
  const anchorHostRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<THREE.Camera | null>(null);
  const sizeRef = useRef({ width: 0, height: 0 });
  const onSelectRef = useRef(onSelectPerson);
  const onContextRef = useRef(onOpenNodeContextMenu);
  useLayoutEffect(() => {
    onSelectRef.current = onSelectPerson;
    onContextRef.current = onOpenNodeContextMenu;
  });

  const layout = useMemo(
    () =>
      computeLayout3D({
        ...(lineagePersonIds ? { personIds: lineagePersonIds } : {}),
      }),
    [lineagePersonIds],
  );
  const positions = useMemo(() => {
    const map = new Map<string, Vec3>();
    for (const node of layout.nodes) map.set(node.id, [node.x, node.y, node.z]);
    return map;
  }, [layout]);
  const initialCamera = useMemo(() => {
    const maxDistance = maxCameraDistance(layout.bounds);
    return {
      position: cameraPositionFor(layout.bounds),
      fov: CAMERA_FOV,
      near: 1,
      far: maxDistance * 3,
    };
  }, [layout.bounds]);

  const familyNodeHighlight = useMemo(() => {
    const focusId = hoveredId ?? selectedId;
    if (!focusId || !individuals[focusId]) return null;
    return getFamilyHighlight(focusId);
  }, [hoveredId, selectedId]);

  const visibleLinks = useMemo(
    () =>
      layout.links.filter(
        (link) =>
          visibleFamilyNames.has(link.familyName) &&
          linkEndpointVisible(link.sourceId, visibleFamilyNames, aliveAtYear) &&
          linkEndpointVisible(link.targetId, visibleFamilyNames, aliveAtYear),
      ),
    [aliveAtYear, layout.links, visibleFamilyNames],
  );

  const visibleUnionIds = useMemo(() => {
    const ids = new Set<string>();
    for (const link of visibleLinks) {
      if (unions[link.sourceId]) ids.add(link.sourceId);
      if (unions[link.targetId]) ids.add(link.targetId);
    }
    return ids;
  }, [visibleLinks]);

  const segments = useMemo(() => {
    const next: LineSegment[] = [];
    for (const link of visibleLinks) {
      const from = positions.get(link.sourceId);
      const to = positions.get(link.targetId);
      if (!from || !to) continue;
      const pathActive = pathEdgeIds?.has(link.edgeId) ?? false;
      const familyActive = Boolean(
        familyNodeHighlight?.nodeIds.has(link.sourceId) &&
          familyNodeHighlight.nodeIds.has(link.targetId),
      );
      const active = pathActive || familyActive;
      const dimmed =
        (pathEdgeIds !== null && !pathActive) ||
        (familyNodeHighlight !== null && !familyActive && !pathActive);
      const greyed =
        greyDeceased &&
        !pathActive &&
        !familyActive &&
        !dimmed &&
        [link.sourceId, link.targetId].some((id) => personIsDeceased(id, aliveAtYear));
      next.push({
        id: link.edgeId,
        ax: from[0],
        ay: from[1],
        az: from[2],
        bx: to[0],
        by: to[1],
        bz: to[2],
        color: pathActive
          ? PATH_STROKE
          : familyActive
            ? FAMILY_STROKE
            : greyed
              ? GREY_STROKE
              : colorByFamily
                ? getFamilyColor(link.familyName).stroke
                : NEUTRAL_STROKE,
        opacity: dimmed ? 0.12 : active ? 0.95 : greyed ? 0.22 : 0.5,
        lineWidth: pathActive ? 3 : familyActive ? 2.6 : 1.2,
      });
    }
    return next;
  }, [
    aliveAtYear,
    colorByFamily,
    familyNodeHighlight,
    greyDeceased,
    pathEdgeIds,
    positions,
    visibleLinks,
  ]);

  const unionItems = useMemo(() => {
    const next: UnionDraw[] = [];
    for (const node of layout.nodes) {
      if (node.kind !== "union" || !visibleUnionIds.has(node.id)) continue;
      const pathActive = pathNodeIds?.has(node.id) ?? false;
      const focusActive = focusHighlightNodeIds?.has(node.id) ?? false;
      const familyActive = familyNodeHighlight?.nodeIds.has(node.id) ?? false;
      const dimmed =
        (pathNodeIds !== null && !pathActive) ||
        (familyNodeHighlight !== null && !familyActive && !pathActive && !focusActive);
      const union = unions[node.id];
      const greyed =
        greyDeceased &&
        !pathActive &&
        !focusActive &&
        !familyActive &&
        !dimmed &&
        Boolean(
          union &&
            [...union.partnerIds, ...union.childIds].some(
              (id) =>
                visibleFamilyNames.has(individuals[id]?.familyName ?? "") &&
                personVisible(id, visibleFamilyNames, aliveAtYear) &&
                personIsDeceased(id, aliveAtYear),
            ),
        );
      const familyName =
        union?.childIds.map((id) => individuals[id]?.familyName).find(Boolean) ?? "UNKNOWN";
      const active = pathActive || focusActive || familyActive;
      next.push({
        id: node.id,
        x: node.x,
        y: node.y,
        z: node.z,
        color: pathActive
          ? PATH_STROKE
          : focusActive
            ? FOCUS_STROKE
            : familyActive
              ? FAMILY_STROKE
              : greyed
                ? GREY_STROKE
                : colorByFamily
                  ? getFamilyColor(familyName).stroke
                  : NEUTRAL_STROKE,
        opacity: dimmed ? 0.2 : greyed ? 0.35 : 0.9,
        radius: active ? 3 : 2.2,
      });
    }
    return next;
  }, [
    aliveAtYear,
    colorByFamily,
    familyNodeHighlight,
    focusHighlightNodeIds,
    greyDeceased,
    layout.nodes,
    pathNodeIds,
    visibleFamilyNames,
    visibleUnionIds,
  ]);

  const cards = useMemo(() => {
    const next: ScreenCard[] = [];
    for (const node of layout.nodes) {
      if (node.kind !== "person") continue;
      if (!personVisible(node.id, visibleFamilyNames, aliveAtYear)) continue;
      const pathActive = pathNodeIds?.has(node.id) ?? false;
      const focusActive = focusHighlightNodeIds?.has(node.id) ?? false;
      const familyActive = familyNodeHighlight?.nodeIds.has(node.id) ?? false;
      const active = pathActive || focusActive || familyActive;
      const dimmed =
        (pathNodeIds !== null && !pathActive) ||
        (familyNodeHighlight !== null && !familyActive && !pathActive && !focusActive);
      next.push({
        kind: "person",
        key: node.id,
        x: node.x,
        y: node.y,
        z: node.z,
        distanceFactor: showNamesOnly ? CARD_DISTANCE_NAME : CARD_DISTANCE_FULL,
        visual: {
          id: node.id,
          colorByFamily,
          greyed: greyDeceased && personIsDeceased(node.id, aliveAtYear),
          selected: selectedId === node.id,
          dimmed,
          emphasized: active && selectedId !== node.id,
          pathHighlighted: pathActive,
          focusHighlighted: focusActive,
          hoverKind:
            hoveredId === node.id ? "primary" : familyActive ? "related" : null,
          showNamesOnly,
        },
      });
    }
    if (!showNamesOnly) {
      for (const item of unionItems) {
        const union = unions[item.id];
        const marriageYear = union?.marriage?.year ?? null;
        if (marriageYear == null) continue;
        const divorced = union?.divorce !== null;
        const dimmed = item.opacity === 0.2;
        const greyed = item.opacity === 0.35;
        next.push({
          kind: "year",
          key: `year-${item.id}`,
          x: item.x,
          y: item.y,
          z: item.z + 0.1,
          distanceFactor: item.radius === 3 ? YEAR_DISTANCE_ACTIVE : YEAR_DISTANCE_IDLE,
          year: marriageYear,
          opacity: dimmed ? 0.35 : greyed ? 0.55 : 1,
          title: unionMarriageTooltip(marriageYear, divorced),
          marriageEvent: union?.marriage ?? null,
        });
      }
    }
    return next;
  }, [
    aliveAtYear,
    colorByFamily,
    familyNodeHighlight,
    focusHighlightNodeIds,
    graphRevision,
    greyDeceased,
    hoveredId,
    layout.nodes,
    pathNodeIds,
    selectedId,
    showNamesOnly,
    unionItems,
    visibleFamilyNames,
  ]);

  const selectPerson = useCallback((id: string) => {
    onSelectRef.current(id);
  }, []);
  const hoverPerson = useCallback((id: string | null) => {
    setHoveredId((current) => (current === id ? current : id));
  }, []);
  const openPersonContext = useCallback((target: NodeContextMenuTarget) => {
    onContextRef.current(target);
  }, []);
  const markCameraReady = useCallback(() => setCameraReady(true), []);
  const hoverUnion = useCallback((id: string) => {
    setHoveredUnionId((current) => (current === id ? current : id));
  }, []);
  const endUnionHover = useCallback(() => {
    setHoveredUnionId(null);
  }, []);
  const openUnionContext = useCallback((unionId: string, event: ThreeEvent<MouseEvent>) => {
    onContextRef.current({
      nodeId: unionId,
      kind: "union",
      label: unionSearchIndex.find((union) => union.id === unionId)?.label ?? "Union",
      x: event.nativeEvent.clientX,
      y: event.nativeEvent.clientY,
    });
  }, []);

  return (
    <div className="relative h-full w-full cursor-grab active:cursor-grabbing">
      <Canvas
        className="cursor-grab active:cursor-grabbing"
        frameloop="demand"
        dpr={[1, 2]}
        gl={{ antialias: true }}
        camera={initialCamera}
        onPointerMissed={() => onClearSelection()}
      >
        <SceneContent
          layout={layout}
          positions={positions}
          segments={segments}
          unionItems={unionItems}
          anchorHostRef={anchorHostRef}
          cameraRef={cameraRef}
          sizeRef={sizeRef}
          hoveredUnion={hoveredUnionId !== null}
          onHoverUnion={hoverUnion}
          onHoverUnionEnd={endUnionHover}
          onOpenUnionContext={openUnionContext}
          viewControlsRef={controlsRef}
          onCameraReady={markCameraReady}
        />
      </Canvas>
      {cameraReady ? (
        <CardOverlay
          hostRef={anchorHostRef}
          cards={cards}
          cameraRef={cameraRef}
          sizeRef={sizeRef}
          onSelect={selectPerson}
          onHover={hoverPerson}
          onOpenContextMenu={openPersonContext}
        />
      ) : null}
    </div>
  );
}

export default FamilyTree3D;
