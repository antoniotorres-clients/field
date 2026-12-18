# CLAUDE.md - Field

Analysis of KoboToolbox surveys and counts, at `antoniotorres.eu/field`. Plain JavaScript, no build step.

**The bar: field data is never lost and never altered by this app.** KoboToolbox is the source of truth. Local copies
only grow; nothing here deletes or rewrites a submission.

Layout, deployment, architecture and the reasons behind decisions are in the private `hub` repository, `docs/field/`
(a sibling folder on the owner's machine). Read `decisions.md` there before changing behaviour, and record new decisions
there, never here: this repository is public and holds code only.

## Hard rules

- No survey data in the repository, ever: no real submissions, exports, screenshots, names or coordinates. Tests and
  examples use fictional data only.
- No tokens, keys or login credentials in the repository. The user pastes them at runtime and they stay in that browser.
- The page and the relay never call a Kobo endpoint that writes or deletes. The relay is an allowlist.
- Local copies are append-only: a submission missing from Kobo is marked, never removed.
- Coordinates never leave the browser, and no map source may request tiles beyond zoom 14.
- An AI call happens only when the user presses an analysis button. It carries no GPS points, submission ids, accounts,
  interviewer observations or answers to name, code and contact questions; contacts and coordinates typed inside answers
  are hidden. When in doubt, hide.
- Numbers are computed by the page. The AI only interprets them.
- Names the browser keeps never change (`tests/names.test.mjs`).
- The interface is written in pt-PT with an English translation; change both together.
- Count code stays behind `state.kind === 'count'`; the golden test is never re-recorded for it.
- `npm test` passes before any commit. It does not prove that the relay, a real account or the user's browser work.
- Global rules apply by ID. CLOSE-01 is the only closing block.
