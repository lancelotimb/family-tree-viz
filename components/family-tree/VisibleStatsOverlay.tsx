"use client";

import { Fragment } from "react";
import type { VisibleStats } from "./visibleStats";

type VisibleStatsOverlayProps = {
  stats: VisibleStats;
  timeTravelOpen?: boolean;
  className?: string;
};

const statRows: { key: keyof VisibleStats; label: string }[] = [
  { key: "individuals", label: "Individus" },
  { key: "marriages", label: "Mariages" },
  { key: "generations", label: "Générations" },
  { key: "familyNames", label: "Noms" },
];

export function VisibleStatsOverlay({
  stats,
  timeTravelOpen = false,
  className = "",
}: VisibleStatsOverlayProps) {
  return (
    <div
      className={`pointer-events-none rounded-lg bg-white/30 px-2.5 py-1.5 backdrop-blur-sm ${className} ${
        timeTravelOpen ? "bottom-14" : "bottom-3"
      }`}
      aria-label="Statistiques de l'arbre visible"
    >
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0">
        {statRows.map(({ key, label }) => (
          <Fragment key={key}>
            <dt className="text-[11px] text-[#8b7d6b]/80">{label}</dt>
            <dd className="text-right text-[11px] font-medium tabular-nums text-[#5c5244]/90">
              {stats[key].toLocaleString("fr-FR")}
            </dd>
          </Fragment>
        ))}
      </dl>
    </div>
  );
}
