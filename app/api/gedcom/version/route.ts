import { hasAdminSession } from "@/lib/adminAuth";
import { getGedcomVersion } from "@/lib/gedcomStore";

export const dynamic = "force-dynamic";

export async function GET() {
  const bypassCache = await hasAdminSession();
  const version = await getGedcomVersion({ bypassBlobCache: bypassCache });
  return Response.json(
    { version },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}
