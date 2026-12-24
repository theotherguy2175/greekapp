<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# Koine Greek Search and Learn

Next.js + Prisma (SQLite) NT Greek dictionary with flash cards. Live: https://koine-search.casteel.pw

- `npm run dev` / `npm run build`; `make docker-build` pushes the image that production pulls (`:latest`), so it deploys.
- `data/lexicon.json`: one entry per Strong's number, built by `scripts/prepare-lexicon.ts` from `data/raw/`.
- `data/forms.json`: every NT word form -> Strong's number, built by `scripts/prepare-forms.ts` from TAGNT. Don't hand-edit
  or commit the raw TAGNT files. Keep the STEPBible credit (CC BY 4.0) in the footer and README.
- `data/spellings.json`: spelling-change notes with NT examples, built by `scripts/prepare-spellings.ts` (rules and
  wording live there). Check a new rule against the text before claiming it.
- Search: `src/lib/lexicon/search.ts` (form matches, then lemma prefix, then suffix stripping, then fuzzy).
- `npm ci` on the NAS share is extremely slow; install on local disk.
