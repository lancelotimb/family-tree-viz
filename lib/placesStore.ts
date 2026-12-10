import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import { BlobNotFoundError, get, put } from "@vercel/blob";
import type { Place, PlacesDocument } from "@/components/family-tree/placeTypes";
import { isBlobOidcEnvironmentError, LOCAL_BLOB_SETUP_HELP } from "./blobLocalSetup";
import { PLACES_BLOB_PATH } from "./placesConstants";

const PLACES_FILE_PATH = path.join(process.cwd(), "data", "places.json");

function getBlobReadWriteToken(): string | undefined {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  return token || undefined;
}

function isVercelRuntime(): boolean {
  return Boolean(process.env.VERCEL_REGION);
}

function canUseBlobOidc(): boolean {
  return (
    isVercelRuntime() &&
    Boolean(process.env.BLOB_STORE_ID?.trim() && process.env.VERCEL_OIDC_TOKEN?.trim())
  );
}

function hasBlobCredentials(): boolean {
  return Boolean(getBlobReadWriteToken()) || canUseBlobOidc();
}

function blobPrivateOptions(): { access: "private"; token?: string } {
  const token = getBlobReadWriteToken();
  if (token) return { token, access: "private" };
  return { access: "private" };
}

export type PlacesReadOptions = {
  bypassBlobCache?: boolean;
};

function blobGetOptions(bypassBlobCache?: boolean): {
  access: "private";
  token?: string;
  useCache: boolean;
} {
  return {
    ...blobPrivateOptions(),
    useCache: !bypassBlobCache,
  };
}

export function hashPlaces(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export class PlacesVersionConflictError extends Error {
  readonly serverVersion: string;

  constructor(serverVersion: string) {
    super("Les lieux ont été modifiés ailleurs.");
    this.name = "PlacesVersionConflictError";
    this.serverVersion = serverVersion;
  }
}

function emptyDocument(): PlacesDocument {
  return { places: {} };
}

function normalizePlace(raw: unknown, fallbackId: string): Place | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const id = typeof record.id === "string" && record.id.trim() ? record.id.trim() : fallbackId;
  const name = typeof record.name === "string" ? record.name.trim() : "";
  if (!name) return null;
  const kind = record.kind === "tombeau" ? "tombeau" : "tombeau";
  const buriedPersonIds = Array.isArray(record.buriedPersonIds)
    ? record.buriedPersonIds.filter((id): id is string => typeof id === "string" && Boolean(id.trim()))
    : [];
  const photoUrls = normalizePhotoUrls(record);
  return {
    id,
    kind,
    name,
    ...(typeof record.cemetery === "string" && record.cemetery.trim()
      ? { cemetery: record.cemetery.trim() }
      : {}),
    ...(typeof record.address === "string" && record.address.trim()
      ? { address: record.address.trim() }
      : {}),
    ...(typeof record.notes === "string" && record.notes.trim()
      ? { notes: record.notes.trim() }
      : {}),
    ...(photoUrls.length > 0 ? { photoUrls } : {}),
    buriedPersonIds,
  };
}

/** Prefer `photoUrls`; fall back to legacy singular `photoUrl`. */
function normalizePhotoUrls(record: Record<string, unknown>): string[] {
  const fromArray = Array.isArray(record.photoUrls)
    ? record.photoUrls.filter(
        (url): url is string => typeof url === "string" && Boolean(url.trim()),
      ).map((url) => url.trim())
    : [];
  if (fromArray.length > 0) return [...new Set(fromArray)];
  if (typeof record.photoUrl === "string" && record.photoUrl.trim()) {
    return [record.photoUrl.trim()];
  }
  return [];
}

export function parsePlacesDocument(text: string): PlacesDocument {
  const parsed = JSON.parse(text) as unknown;
  if (!parsed || typeof parsed !== "object") return emptyDocument();
  const placesRaw = (parsed as { places?: unknown }).places;
  if (!placesRaw || typeof placesRaw !== "object" || Array.isArray(placesRaw)) {
    return emptyDocument();
  }
  const places: Record<string, Place> = {};
  for (const [key, value] of Object.entries(placesRaw)) {
    const place = normalizePlace(value, key);
    if (place) places[place.id] = place;
  }
  return { places };
}

export function serializePlacesDocument(doc: PlacesDocument): string {
  const sortedIds = Object.keys(doc.places).sort((a, b) => a.localeCompare(b));
  const places: Record<string, Place> = {};
  for (const id of sortedIds) {
    places[id] = doc.places[id];
  }
  return `${JSON.stringify({ places }, null, 2)}\n`;
}

export function validatePlacesDocument(text: string): PlacesDocument {
  return parsePlacesDocument(text);
}

async function readSeedPlaces(): Promise<string> {
  try {
    return await readFile(PLACES_FILE_PATH, "utf-8");
  } catch {
    return serializePlacesDocument(emptyDocument());
  }
}

async function readFromFilesystem(): Promise<string> {
  return readSeedPlaces();
}

async function writeToFilesystem(text: string): Promise<void> {
  await writeFile(PLACES_FILE_PATH, text, "utf-8");
}

async function readFromBlob(options?: PlacesReadOptions): Promise<string | null> {
  try {
    const result = await get(PLACES_BLOB_PATH, blobGetOptions(options?.bypassBlobCache));
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    return await new Response(result.stream).text();
  } catch (error) {
    if (error instanceof BlobNotFoundError) return null;
    if (!getBlobReadWriteToken() && isBlobOidcEnvironmentError(error)) {
      throw new Error(LOCAL_BLOB_SETUP_HELP);
    }
    throw error;
  }
}

async function writeToBlob(text: string): Promise<void> {
  try {
    await put(PLACES_BLOB_PATH, text, {
      ...blobPrivateOptions(),
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "application/json; charset=utf-8",
    });
  } catch (error) {
    if (!getBlobReadWriteToken() && isBlobOidcEnvironmentError(error)) {
      throw new Error(LOCAL_BLOB_SETUP_HELP);
    }
    throw error;
  }
}

async function seedBlobFromFilesystem(): Promise<string> {
  const seed = await readSeedPlaces();
  validatePlacesDocument(seed);
  await writeToBlob(seed);
  return seed;
}

async function readCanonicalPlacesContent(options?: PlacesReadOptions): Promise<string> {
  if (hasBlobCredentials()) {
    const existing = await readFromBlob(options);
    if (existing !== null) return existing;
    return seedBlobFromFilesystem();
  }
  return readFromFilesystem();
}

export async function readPlaces(options?: PlacesReadOptions): Promise<PlacesDocument> {
  const { document } = await readPlacesWithVersion(options);
  return document;
}

export async function readPlacesWithVersion(
  options?: PlacesReadOptions,
): Promise<{ content: string; document: PlacesDocument; version: string }> {
  const content = await readCanonicalPlacesContent(options);
  const document = parsePlacesDocument(content);
  const normalized = serializePlacesDocument(document);
  return { content: normalized, document, version: hashPlaces(normalized) };
}

export async function getPlacesVersion(options?: PlacesReadOptions): Promise<string> {
  const { version } = await readPlacesWithVersion(options);
  return version;
}

type WritePlacesOptions = {
  expectedVersion?: string;
  force?: boolean;
};

export async function writePlaces(
  document: PlacesDocument,
  options?: WritePlacesOptions,
): Promise<{ version: string; content: string }> {
  const content = serializePlacesDocument(document);
  validatePlacesDocument(content);

  if (!options?.force && options?.expectedVersion !== undefined) {
    const currentVersion = await getPlacesVersion({ bypassBlobCache: true });
    if (currentVersion !== options.expectedVersion) {
      throw new PlacesVersionConflictError(currentVersion);
    }
  }

  if (hasBlobCredentials()) {
    await writeToBlob(content);
  } else {
    await writeToFilesystem(content);
  }

  return { version: hashPlaces(content), content };
}
