"use client";

import { Suspense } from "react";
import {
  FamilyGraphProvider,
  useFamilyGraphAdmin,
} from "@/components/family-tree/FamilyGraphContext";
import { PlacesProvider, usePlaces } from "@/components/family-tree/PlacesContext";
import { FamilyTreeVisualizer } from "@/components/family-tree/FamilyTreeVisualizer";
import type { PlacesDocument } from "@/components/family-tree/placeTypes";

type FamilyTreePageProps = {
  initialGedcom: string;
  initialGedcomVersion: string;
  initialPlaces: PlacesDocument;
  initialPlacesVersion: string;
};

function FamilyTreePageContent() {
  const { graphReady } = useFamilyGraphAdmin();
  const { placesReady } = usePlaces();

  if (!graphReady || !placesReady) {
    return (
      <main className="flex h-dvh w-full items-center justify-center bg-[#faf6ef]">
        <p className="text-sm text-[#8b7d6b]">Chargement de l&apos;arbre généalogique...</p>
      </main>
    );
  }

  return (
    <main className="h-dvh w-full overflow-hidden">
      <FamilyTreeVisualizer />
    </main>
  );
}

function FamilyTreePageInner({
  initialGedcom,
  initialGedcomVersion,
  initialPlaces,
  initialPlacesVersion,
}: FamilyTreePageProps) {
  return (
    <FamilyGraphProvider
      initialGedcom={initialGedcom}
      initialGedcomVersion={initialGedcomVersion}
      adminMode={false}
    >
      <PlacesProvider
        initialPlaces={initialPlaces}
        initialPlacesVersion={initialPlacesVersion}
        adminMode={false}
      >
        <FamilyTreePageContent />
      </PlacesProvider>
    </FamilyGraphProvider>
  );
}

export function FamilyTreePage({
  initialGedcom,
  initialGedcomVersion,
  initialPlaces,
  initialPlacesVersion,
}: FamilyTreePageProps) {
  return (
    <Suspense
      fallback={
        <main className="flex h-dvh w-full items-center justify-center bg-[#faf6ef]">
          <p className="text-sm text-[#8b7d6b]">Chargement de l&apos;arbre généalogique...</p>
        </main>
      }
    >
      <FamilyTreePageInner
        initialGedcom={initialGedcom}
        initialGedcomVersion={initialGedcomVersion}
        initialPlaces={initialPlaces}
        initialPlacesVersion={initialPlacesVersion}
      />
    </Suspense>
  );
}
