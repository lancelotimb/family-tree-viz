import { readPlacesWithVersion } from "@/lib/placesStore";

export async function GET() {
  try {
    const { content, version } = await readPlacesWithVersion();
    return new Response(content, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        ETag: `"${version}"`,
        "X-Places-Version": version,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Échec du chargement des lieux";
    return Response.json({ error: message }, { status: 500 });
  }
}
