import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { BlobNotFoundError, get, put } from "@vercel/blob";
import { parseGedcom } from "@/components/family-tree/gedcomParser";
import { GEDCOM_BLOB_PATH } from "./gedcomConstants";
import { isBlobOidcEnvironmentError, LOCAL_BLOB_SETUP_HELP } from "./blobLocalSetup";
import {
  GedcomVersionConflictError,
  hashGedcom,
} from "./gedcomVersion";

const GEDCOM_FILE_PATH = path.join(process.cwd(), "data", "family-tree.ged");

function getBlobReadWriteToken(): string | undefined {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  return token || undefined;
}

/** True when running on Vercel infrastructure (not `next dev` / local scripts). */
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
  if (token) {
    // Prefer the read-write token so local scripts never attempt OIDC auth.
    return { token, access: "private" };
  }
  return { access: "private" };
}

export type GedcomReadOptions = {
  /** Skip Vercel Blob CDN and read from origin (admin / post-write freshness). */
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

async function readSeedGedcom(): Promise<string> {
  return readFile(GEDCOM_FILE_PATH, "utf-8");
}

async function readFromFilesystem(): Promise<string> {
  return readSeedGedcom();
}

async function writeToFilesystem(text: string): Promise<void> {
  await writeFile(GEDCOM_FILE_PATH, text, "utf-8");
}

async function readFromBlob(options?: GedcomReadOptions): Promise<string | null> {
  try {
    const result = await get(GEDCOM_BLOB_PATH, blobGetOptions(options?.bypassBlobCache));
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
    await put(GEDCOM_BLOB_PATH, text, {
      ...blobPrivateOptions(),
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "text/plain; charset=utf-8",
    });
  } catch (error) {
    if (!getBlobReadWriteToken() && isBlobOidcEnvironmentError(error)) {
      throw new Error(LOCAL_BLOB_SETUP_HELP);
    }
    throw error;
  }
}

async function seedBlobFromFilesystem(): Promise<string> {
  const seed = await readSeedGedcom();
  await writeToBlob(seed);
  return seed;
}

/** Validate GEDCOM text; throws on parse failure. */
export function validateGedcom(text: string): void {
  parseGedcom(text);
}

async function readCanonicalGedcomContent(options?: GedcomReadOptions): Promise<string> {
  if (hasBlobCredentials()) {
    const existing = await readFromBlob(options);
    if (existing !== null) return existing;
    return seedBlobFromFilesystem();
  }
  return readFromFilesystem();
}

/** Read the canonical GEDCOM document (Blob first, then lazy seed, then local file). */
export async function readGedcom(options?: GedcomReadOptions): Promise<string> {
  const { content } = await readGedcomWithVersion(options);
  return content;
}

/** Read GEDCOM content with its content-hash version. */
export async function readGedcomWithVersion(
  options?: GedcomReadOptions,
): Promise<{ content: string; version: string }> {
  const content = await readCanonicalGedcomContent(options);
  return { content, version: hashGedcom(content) };
}

/** Return the current GEDCOM version without exposing content to callers. */
export async function getGedcomVersion(options?: GedcomReadOptions): Promise<string> {
  const { version } = await readGedcomWithVersion(options);
  return version;
}

type WriteGedcomOptions = {
  expectedVersion?: string;
  force?: boolean;
};

/** Persist GEDCOM text to the canonical store. */
export async function writeGedcom(
  text: string,
  options?: WriteGedcomOptions,
): Promise<{ version: string }> {
  validateGedcom(text);

  if (!options?.force && options?.expectedVersion !== undefined) {
    const currentVersion = await getGedcomVersion({ bypassBlobCache: true });
    if (currentVersion !== options.expectedVersion) {
      throw new GedcomVersionConflictError(currentVersion);
    }
  }

  if (hasBlobCredentials()) {
    await writeToBlob(text);
  } else {
    await writeToFilesystem(text);
  }

  return { version: hashGedcom(text) };
}

/** Upload the repo seed file to Blob (manual bootstrap). */
export async function seedGedcomBlob(): Promise<void> {
  if (!hasBlobCredentials()) {
    throw new Error(
      "Blob credentials are not configured. Run `vercel env pull .env.local --environment=preview` and ensure BLOB_READ_WRITE_TOKEN is set (OIDC only works on Vercel deployments, not local scripts).",
    );
  }
  const seed = await readSeedGedcom();
  validateGedcom(seed);
  await writeToBlob(seed);
}
