import { createHash } from "node:crypto";
import { formatGedcomEtag, parseGedcomEtag } from "./gedcomEtag";

export { formatGedcomEtag, parseGedcomEtag };

export function hashGedcom(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export class GedcomVersionConflictError extends Error {
  readonly serverVersion: string;

  constructor(serverVersion: string) {
    super("Le fichier GEDCOM a été modifié ailleurs.");
    this.name = "GedcomVersionConflictError";
    this.serverVersion = serverVersion;
  }
}
