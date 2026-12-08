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
