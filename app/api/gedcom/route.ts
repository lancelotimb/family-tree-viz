import { verifyAuthorizationHeader } from "@/lib/adminAuth";
import { readGedcomWithVersion, writeGedcom } from "@/lib/gedcomStore";
import {
  formatGedcomEtag,
  GedcomVersionConflictError,
  parseGedcomEtag,
} from "@/lib/gedcomVersion";

export const dynamic = "force-dynamic";

export async function GET() {
  const { content, version } = await readGedcomWithVersion();
  return new Response(content, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      ETag: formatGedcomEtag(version),
    },
  });
}

export async function PUT(request: Request) {
  if (!verifyAuthorizationHeader(request.headers.get("authorization"))) {
    return Response.json({ error: "Non autorisé" }, { status: 401 });
  }

  const expectedVersion = parseGedcomEtag(request.headers.get("if-match"));
  if (!expectedVersion) {
    return Response.json(
      { error: "En-tête If-Match requis (version GEDCOM attendue)." },
      { status: 428 },
    );
  }

  const body = await request.text();
  try {
    const { version } = await writeGedcom(body, { expectedVersion });
    return Response.json(
      { ok: true, version },
      { headers: { ETag: formatGedcomEtag(version) } },
    );
  } catch (error) {
    if (error instanceof GedcomVersionConflictError) {
      return Response.json(
        {
          error: error.message,
          version: error.serverVersion,
        },
        { status: 409 },
      );
    }
    const message = error instanceof Error ? error.message : "GEDCOM invalide";
    return Response.json({ error: message }, { status: 400 });
  }
}
