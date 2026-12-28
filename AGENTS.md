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
- `data/lemmas.json`: NT lemmas with counts and forms, built by `scripts/prepare-lemmas.ts` from MorphGNT (CC BY-SA 3.0,
  keep the credit). Words are counted by lemma, never by Strong's number (Strong's splits ἐγώ / μέ).
- `data/verses.json`: NT verses with tagged words and BLB + ASV English, built by `scripts/prepare-verses.ts`
  plus word-by-word English from TAGNT (run after prepare-lemmas; words index into lemmas.json). Reading suggestions: `src/lib/reading.ts`.
- Local testing: `DEV_LOGIN=true` adds a no-password sign-in (`src/lib/devLogin.ts`). Keep both of its guards.
- Production mounts a volume over `/app/data`: import data files, never read them from disk at runtime. To test a
  container like production, mount the volume at `/app/data`, not `/app/data/db`.
- `npm test` (vitest) and `npx tsc --noEmit` before pushing.
- Vocabulary, cards (FSRS) and note import live in `src/lib/{vocab,cards,seed}.ts`; the web API and MCP (`/mcp`) both
  call these, so change behaviour there.
- Schema changes: add `prisma/migrations/<ts>_name/migration.sql` (`prisma migrate diff`, strip the log lines), then
  `npx prisma generate`. `scripts/migrate.mjs` applies them at container start after a backup.
- Vocabulary search uses `searchLemmas` (prefix and English guesses). Anything that changes a status must use
  `resolveWord`, which never guesses.
- Invariants: every query is scoped by userId; MCP tokens must have this server as audience, a listed client and a
  listed user; no secrets or personal word lists in this public repo.
- Search: `src/lib/lexicon/search.ts` (form matches, then lemma prefix, then suffix stripping, then fuzzy).
- `npm ci` on the NAS share is extremely slow; install on local disk.
