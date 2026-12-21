# Local Tune

A browser-based local audio player. Requirements: [`docs/srs/00-overview.md`](docs/srs/00-overview.md).
Implementation plan and phase results: [`docs/implementation-plan.md`](docs/implementation-plan.md).
UI work follows [`docs/design-system.md`](docs/design-system.md) (colors, type, button sizes; see `.claude/rules/ui-design.md`).

## Commands

- `npm run dev` — dev server; `npm run build` — typecheck + production build
- `npm run lint`, `npm run typecheck`
- `npm test` — unit tests (Vitest, jsdom, fake-indexeddb)
- `npm run test:e2e` — Playwright: Chromium runs everything, Firefox/WebKit only the unsupported-browser test;
  Brave projects are added automatically when Brave is installed (path override: `BRAVE_PATH`).
  Port 4173 by default; in a git worktree, set a unique `E2E_PORT` so parallel runs don't share a dev server.
  The service worker / offline tests (`e2e/pwa.spec.ts`, project `chromium-build`) run against a fresh production
  build served on `E2E_PORT + 1000` (`scripts/e2e-preview-server.mjs`), since the dev server has no service worker.
  Project `chromium-pages` (`e2e/pages.spec.ts`) checks a build under GitHub Pages' `/local-tune/` on `E2E_PORT + 1001`.
  Project `chromium-visualizer` re-runs the player and Media Session specs with the visualizer on (REQ-UI-009), and
  `chromium-sound` with the equalizer, the Reverb effect and the Mood strip on (REQ-AUD-001, REQ-AUD-002, REQ-UI-013)
- In a worktree under `.claude/worktrees/`, run Vitest from a shell whose path starts with `D:\` (PowerShell):
  from `/d/...` (Git Bash) the drive letter is lower case and every test file fails with "reading 'config'"
- `npm run icons` — redraw the app icon: writes `public/favicon.svg` and `public/icons/*.png` (committed; the drawing lives in `scripts/make-icons.mjs`)
- `npm run fixtures` — regenerate `tests/fixtures/` (committed; only needed when the fixture set changes)

E2E tests can't drive the native folder picker: use `copyFolderToOpfs()` from `e2e/helpers/opfs.ts` to get
real directory handles from the Origin Private File System instead.

## SRS conventions for this project

- The SRS lives in `docs/srs/`, one file per module: `01-{module}.md`, `02-{module}.md`...
- Requirement ID: `REQ-{MODULE}-{NUMBER}` (e.g. `REQ-AUTH-003`), 3 digits, increasing.
- Statuses: `Draft → Approved → In Progress → Implemented → Tested`.
- **Before implementing a feature**: read the matching SRS module file in `docs/srs/`. If there is no requirement yet, write a Draft before coding (ask the user if information is missing).
- **After implementing**: update the `Status` / `Implementation` / `Tests` fields in the SRS module file AND the matching row in `docs/srs/traceability-matrix.md`. Never update only one of the two. Then tick the matching item in the Feature Tracker of `docs/srs/00-overview.md`.
- **Feature Tracker** (`docs/srs/00-overview.md`): each feature is one checklist item ending with its Req ID. Only tick it when the requirement is `Implemented` or `Tested`; an item without a Req ID is an idea — write the requirement first.
- Commit messages should include the Req ID: `feat({module}): implement REQ-{MODULE}-{NUMBER} <description>`.
- Annotate the code where a requirement is implemented:
  ```
  /**
   * @requirement REQ-{MODULE}-{NUMBER}
   * @see docs/srs/0X-{module}.md
   */
  ```
