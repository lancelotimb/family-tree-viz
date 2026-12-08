import { writeFile } from "node:fs/promises";
import path from "node:path";
import { readGedcomWithVersion } from "../lib/gedcomStore";
import { loadProjectEnv } from "./loadEnv";

loadProjectEnv();

const GEDCOM_FILE_PATH = path.join(process.cwd(), "data", "family-tree.ged");
const VERSION_FILE_PATH = path.join(process.cwd(), "data", ".gedcom-blob-version");

async function main() {
  const { content, version } = await readGedcomWithVersion({ bypassBlobCache: true });
  await writeFile(GEDCOM_FILE_PATH, content, "utf-8");
  await writeFile(VERSION_FILE_PATH, `${version}\n`, "utf-8");
  console.log(`Downloaded online GEDCOM → ${GEDCOM_FILE_PATH}`);
  console.log(`Version: ${version}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
