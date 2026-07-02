import { FamilyTreePage } from "@/components/family-tree/FamilyTreePage";
import { readGedcom } from "@/lib/gedcomStore";
import { hashGedcom } from "@/lib/gedcomVersion";

export const dynamic = "force-dynamic";

export default async function Home() {
  const initialGedcom = await readGedcom();
  const initialGedcomVersion = hashGedcom(initialGedcom);
  return (
    <FamilyTreePage
      initialGedcom={initialGedcom}
      initialGedcomVersion={initialGedcomVersion}
    />
  );
}
