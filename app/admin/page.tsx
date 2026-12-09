import { AdminPage } from "@/components/family-tree/AdminPage";
import { readGedcom } from "@/lib/gedcomStore";
import { hashGedcom } from "@/lib/gedcomVersion";
import { readPlacesWithVersion } from "@/lib/placesStore";

export const dynamic = "force-dynamic";

export default async function AdminRoute() {
  const initialGedcom = await readGedcom({ bypassBlobCache: true });
  const initialGedcomVersion = hashGedcom(initialGedcom);
  const { document: initialPlaces, version: initialPlacesVersion } =
    await readPlacesWithVersion({ bypassBlobCache: true });
  return (
    <AdminPage
      initialGedcom={initialGedcom}
      initialGedcomVersion={initialGedcomVersion}
      initialPlaces={initialPlaces}
      initialPlacesVersion={initialPlacesVersion}
    />
  );
}
