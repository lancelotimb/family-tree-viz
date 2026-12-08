import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { writeGedcom } from "../lib/gedcomStore";
import { GedcomVersionConflictError } from "../lib/gedcomVersion";
import { loadProjectEnv } from "./loadEnv";

loadProjectEnv();

const GEDCOM_FILE_PATH = path.join(process.cwd(), "data", "family-tree.ged");
const VERSION_FILE_PATH = path.join(process.cwd(), "data", ".gedcom-blob-version");

async function main() {
  const force = process.argv.includes("--force");
  const text = await readFile(GEDCOM_FILE_PATH, "utf-8");

  let expectedVersion: string | undefined;
  if (!force) {
    try {
      expectedVersion = (await readFile(VERSION_FILE_PATH, "utf-8")).trim();
    } catch {
      throw new Error(
        "Missing data/.gedcom-blob-version. Run `npm run pull-gedcom` before editing, or pass --force.",
      );
    }
  }

  try {
    const { version } = await writeGedcom(text, {
      expectedVersion,
      force,
    });
    await writeFile(VERSION_FILE_PATH, `${version}\n`, "utf-8");
    console.log(`Uploaded ${GEDCOM_FILE_PATH} → online Blob`);
    console.log(`Version: ${version}`);
  } catch (error) {
    if (error instanceof GedcomVersionConflictError) {
      console.error(
        "Online GEDCOM changed since the last pull. Run `npm run pull-gedcom`, re-apply your edit, then push again.",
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
