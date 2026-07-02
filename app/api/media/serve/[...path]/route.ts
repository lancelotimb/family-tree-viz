import path from "node:path";
import { hasAdminSession } from "@/lib/adminAuth";
import { readMediaFile } from "@/lib/mediaStore";

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path: segments } = await context.params;
  const relativePath = segments.map(decodeURIComponent).join("/");
  const bypassCache = await hasAdminSession();
  const buffer = await readMediaFile(relativePath, { bypassBlobCache: bypassCache });
  if (!buffer) {
    return new Response("Introuvable", { status: 404 });
  }

  const ext = path.extname(relativePath).toLowerCase();
  const contentType = MIME_BY_EXT[ext] ?? "application/octet-stream";

  return new Response(new Uint8Array(buffer), {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": bypassCache
        ? "private, no-store"
        : "public, max-age=31536000, immutable",
    },
  });
}
