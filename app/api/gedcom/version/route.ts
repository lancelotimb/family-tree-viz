import { getGedcomVersion } from "@/lib/gedcomStore";

export async function GET() {
  const version = await getGedcomVersion();
  return Response.json(
    { version },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
