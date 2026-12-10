<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# GEDCOM edit workflow (required)

The live family tree lives in **Vercel Blob** at `gedcom/family-tree.ged`.
`data/family-tree.ged` is only a local seed/backup copy.

Whenever the user asks to change the family tree (people, unions, dates, GEDCOM-linked media, etc.):

1. `npm run pull-gedcom` — download the online file (cache bypass) into `data/family-tree.ged`
2. Edit `data/family-tree.ged` (or a script that operates on that freshly pulled file)
3. `npm run push-gedcom` — upload the edited file back to Blob
4. Commit `data/family-tree.ged` with a message describing the genealogy change (do this without asking again, unless the user says not to commit)

Never edit only the local file, never `seed-gedcom-blob` to publish an edit, and never leave Blob and the repo out of sync after an agent edit.

On version conflict: pull again, re-apply the edit, then push. Use `npm run push-gedcom -- --force` only with explicit user approval.

# Places / tombs edit workflow (required)

The live places catalog (tombs, etc.) lives in **Vercel Blob** at `places/places.json`.
`data/places.json` is only a local seed/backup copy.

Whenever the user asks to change places (tomb, occupants, address, notes, photo, etc.):

1. `npm run pull-places` — download the online file (cache bypass) into `data/places.json`
2. Edit `data/places.json` (or a script that operates on that freshly pulled file)
3. `npm run push-places` — upload the edited file back to Blob
4. Commit `data/places.json` with a message describing the change (do this without asking again, unless the user says not to commit)

Never edit only the local file, and never leave Blob and the repo out of sync after an agent edit.

On version conflict: pull again, re-apply the edit, then push. Use `npm run push-places -- --force` only with explicit user approval.

# Source citations (acts / links)

When adding or updating a source (`SOUR`) for an act (birth, marriage, death, burial, etc.) or another reference with a link (`WWW`):

- Keep the citation **short**: archive / cote, place, act type, period, register, view, page side if useful, act number, declaration date if known.
- Example: `AD13, 201 E 4256, Marseille, naissances, octobre 1860, registre 7, vue 11 (page de droite), acte n° 878 (déclaré le 03/10/1860).`
- When possible, also add a link (`WWW`) to the online archives: at least to the **register** (or folder / series); and if possible, point directly to the **correct image / view** of the act.
- Do **not** paste the full act transcription into the tree / `SOUR`.
- Put any extra useful facts from the act briefly **outside** the source field (see biography vs research notes below), or in the event’s **notes** field when it exists — especially for **burial**/inhumation (tomb, coffin, register observations, etc.).

# Witnesses (birth, marriage, death)

By default, **do not** copy the witness list / transcription into the biography or into sources (or event notes) for birth, marriage, or death acts.

- Do **not** systematically list witnesses (names, ages, occupations, addresses) “for the record”.
- Mention them only when they add **specific context** for the individual (kinship, recurring neighbour, same trade / social network, useful research lead, etc.).
- Occupations or addresses of witnesses may still update `OCCU` / `RESI` **on the witnesses themselves** if they are already in the tree — that is not a reason to paste them into the biography of the person of the act.

# Biography vs research notes (person-level `NOTE`)

The person-level GEDCOM `NOTE` has two parts, separated by `-- NOTES DE RECHERCHE --`. Keep them distinct — do **not** mix research leads into the biography, and do **not** put narrative biography into research notes.

- **Biography** (text *before* the marker): established facts and narrative useful to the reader — life story, family context, confirmed filiation, occupation, addresses, etc. (witnesses only when they add specific context — see above).
- **Research notes** (text *after* the marker): notes aimed at people continuing the genealogy — actes à retrouver, lectures à confirmer, incohérences, open questions, next steps, doubtful readings, etc.

When editing the GEDCOM by hand: write the biography first; if there are research notes, append `\n\n-- NOTES DE RECHERCHE --\n\n` then the research notes. The UI shows them as two separate sections.

# Residences / addresses (`RESI`)

Whenever an address or domicile appears in an act, newspaper notice, matricule, or other source being worked on, **update `RESI` for the people concerned** as part of the same edit — do not leave the address only in the biography or event note.

- **Add** a `RESI` if that address is not already recorded for the person.
- **Complete / extend the date range** if the same address already exists (e.g. turn `1857` into `FROM 1857 TO 1862`, or widen `FROM … TO …` when a later/earlier attestation is found). Prefer GEDCOM-style dates: `YYYY` or `FROM YYYY TO YYYY`.
- Fill `PLAC`, `ADDR`, and when known `CITY` / `POST` / `CTRY`.
- **Propagate to household members when justified**: if a child lived at the parents’ home (birth, death « au domicile familial », marriage « domicilié chez ses père et mère », etc.), also add or extend that address on the **parents** (and vice versa for co-resident children / spouse when the source implies a shared domicile). Only do this when the source supports co-residence; do not invent household links.
- Do **not** create duplicate `RESI` rows for the same street address when extending the period is enough.

# Occupations / professions (`OCCU`)

Whenever an occupation or trade appears in an act, newspaper notice, matricule, or other source being worked on, **update `OCCU` for the people concerned** as part of the same edit — do not leave the occupation only in the biography or event note.

- **Add** the occupation to `OCCU` if it is not already recorded for the person.
- **Add / extend attestation years** when known (e.g. `Avocat` → `Avocat (1896)`, or `Avocat (1896)` → `Avocat (1896, 1898)`).
- Keep distinct occupations on the **same** `OCCU` line, comma-separated (e.g. `Caissier (1814, 1817), Layetier (1837)`), rather than multiple `OCCU` tags.
- If the source says **« sans profession »** (or equivalent), record that in `OCCU` too (e.g. `Sans profession` / `Sans profession (1896)`) — it shows the occupation was looked up / noted, not omitted by mistake.
- Propagate to **parents, spouse, witnesses, informants**, etc. when the source also states their occupation — not only the main person of the act.
- Do **not** invent occupations absent from the source; do **not** duplicate the same occupation without a useful new year.
