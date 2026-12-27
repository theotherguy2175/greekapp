# Koine Greek Search and Learn

<div align="center">
  <img src="DEMO.png" alt="Dashboard UI" width="95%" style="margin: 3em auto;"/>
</div>


This is a web application used to search all Koine Greek terms that appear in the NT, with 80% lexicon definitions from Dodson's Lexicon, with the remainder from Strong's Concordance. Using transliteration via english characters or using the build-in koine greek keyboard, you can search for all root or whole words and quickly get their definition, understand context or root, and link to strong's for more information. 

## Flash Card System
In looking up if there is a common word that you see yourself looking up often and want to bookmark it for further study. There is a flashcard feature for this. After creating an account and signing in you can then have a database of flashcards that you can bookmark from the main search and use for later to study with. Or create your own custom flash cards too. 

# DEMO
You can check out my running version here:

[Koine Greek Search Demo](https://koine-search.casteel.pw)

## Word forms
Inflected and variant spellings (οὐκ, ἐξ, οἶδα …) are looked up in `data/forms.json`, built from STEPBible's
Translators Amalgamated Greek NT ([STEPBible.org](https://stepbible.github.io/STEPBible-Data/), Tyndale House, CC BY 4.0).
To rebuild, download the two `TAGNT` files from that repository and run `npx tsx scripts/prepare-forms.ts <dir>`.

`data/spellings.json` (why a word is spelled οὐκ, ἐξ, ἀφ’ …) is built the same way with
`npx tsx scripts/prepare-spellings.ts <dir>`; the rules and explanations live in that script.

## Vocabulary, review and progress
Every New Testament lemma is listed with its frequency and marked known, learning, review or unseen. Flash cards use
FSRS spaced repetition: missing a card marks the word *review*; recalling it at least 20 hours after the last review
marks it *known*. The Progress page plots known words and the share of NT text they cover.

Lemmas and counts come from [MorphGNT](https://github.com/morphgnt/sblgnt) (J. K. Tauber, ed., *MorphGNT: SBLGNT
Edition*, doi:10.5281/zenodo.376200), whose lemmatisation is
[CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/); `data/lemmas.json` is shared under the same licence.
The text is the [SBLGNT](https://github.com/Faithlife/SBLGNT) (CC BY 4.0, Society of Biblical Literature and Logos
Bible Software). Rebuild with `npx tsx scripts/prepare-lemmas.ts <clone of morphgnt/sblgnt>`.

## Pocket ID (or other OIDC) and MCP
Register one public client with PKCE (no secret) for the website, callback `<site>/api/auth/callback/pocket-id`, and
one for the chat app, callback `https://claude.ai/api/mcp/auth_callback`. Create an API in Pocket ID whose resource is
exactly `<site>/mcp` and give the chat client user-delegated access.

| Variable | Meaning |
|---|---|
| `OIDC_ISSUER` | e.g. `https://id.example.com` |
| `OIDC_CLIENT_ID` | website client id |
| `DEV_LOGIN` | `true` adds a no-password demo button for local testing; ignored unless `NEXTAUTH_URL` is `http://` |
| `OIDC_SUBJECTS` | user ids allowed to sign in, comma separated |
| `MCP_PUBLIC_URL` | public site address, without `/mcp` |
| `MCP_CLIENT_IDS` | chat client ids allowed to call `/mcp` |

In the chat app add a custom connector with URL `<site>/mcp` and the chat client id. Sign in to the website with
Pocket ID once first, which links the account.

## Tests
`npm test`

# Deployment
This app is containerized, you can see the #docker-compose.yml for more information, as a demo, but it's very simple. It runs on port 3000, and for now the db/auth backend is all local.