import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  parsePlacesDocument,
  PlacesVersionConflictError,
  writePlaces,
} from "../lib/placesStore";
import { loadProjectEnv } from "./loadEnv";

loadProjectEnv();

const PLACES_FILE_PATH = path.join(process.cwd(), "data", "places.json");
const VERSION_FILE_PATH = path.join(process.cwd(), "data", ".places-blob-version");

async function main() {
  const force = process.argv.includes("--force");
  const text = await readFile(PLACES_FILE_PATH, "utf-8");
  const document = parsePlacesDocument(text);

  let expectedVersion: string | undefined;
  if (!force) {
    try {
      expectedVersion = (await readFile(VERSION_FILE_PATH, "utf-8")).trim();
    } catch {
      throw new Error(
        "Missing data/.places-blob-version. Run `npm run pull-places` before editing, or pass --force.",
      );
    }
  }

  try {
    const { version, content } = await writePlaces(document, {
      expectedVersion,
      force,
    });
    await writeFile(PLACES_FILE_PATH, content, "utf-8");
    await writeFile(VERSION_FILE_PATH, `${version}\n`, "utf-8");
    console.log(`Uploaded ${PLACES_FILE_PATH} → online Blob`);
    console.log(`Version: ${version}`);
  } catch (error) {
    if (error instanceof PlacesVersionConflictError) {
      console.error(
        "Online places.json changed since the last pull. Run `npm run pull-places`, re-apply your edit, then push again.",
      );
      process.exit(1);
    }
    throw error;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
