import { FamilyTreePage } from "@/components/family-tree/FamilyTreePage";
import { readGedcom } from "@/lib/gedcomStore";
import { hashGedcom } from "@/lib/gedcomVersion";
import { readPlacesWithVersion } from "@/lib/placesStore";

export const dynamic = "force-dynamic";

export default async function Home() {
  const initialGedcom = await readGedcom();
  const initialGedcomVersion = hashGedcom(initialGedcom);
  const { document: initialPlaces, version: initialPlacesVersion } =
    await readPlacesWithVersion();
  return (
    <FamilyTreePage
      initialGedcom={initialGedcom}
      initialGedcomVersion={initialGedcomVersion}
      initialPlaces={initialPlaces}
      initialPlacesVersion={initialPlacesVersion}
    />
  );
}
