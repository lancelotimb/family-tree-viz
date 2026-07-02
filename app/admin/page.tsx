import { AdminPage } from "@/components/family-tree/AdminPage";
import { readGedcom } from "@/lib/gedcomStore";
import { hashGedcom } from "@/lib/gedcomVersion";

export const dynamic = "force-dynamic";

export default async function AdminRoute() {
  const initialGedcom = await readGedcom({ bypassBlobCache: true });
  const initialGedcomVersion = hashGedcom(initialGedcom);
  return (
    <AdminPage
      initialGedcom={initialGedcom}
      initialGedcomVersion={initialGedcomVersion}
    />
  );
}
