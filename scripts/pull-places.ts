import { writeFile } from "node:fs/promises";
import path from "node:path";
import { readPlacesWithVersion } from "../lib/placesStore";
import { loadProjectEnv } from "./loadEnv";

loadProjectEnv();

const PLACES_FILE_PATH = path.join(process.cwd(), "data", "places.json");
const VERSION_FILE_PATH = path.join(process.cwd(), "data", ".places-blob-version");

async function main() {
  const { content, version } = await readPlacesWithVersion({ bypassBlobCache: true });
  await writeFile(PLACES_FILE_PATH, content, "utf-8");
  await writeFile(VERSION_FILE_PATH, `${version}\n`, "utf-8");
  console.log(`Downloaded online places → ${PLACES_FILE_PATH}`);
  console.log(`Version: ${version}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
