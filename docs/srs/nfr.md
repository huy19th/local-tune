# Non-Functional Requirements

Prefix ID: `REQ-NFR-*`

### REQ-NFR-001: Browser compatibility

**Status:** In Progress
**Category:** Usability
**Implementation:** `src/platform/support.ts → getMissingFeatures()`, `src/ui/UnsupportedBrowser.tsx → UnsupportedBrowser`, `src/app/App.tsx → App`
**Tests:** `src/platform/support.test.ts`, `src/app/App.test.tsx`, `e2e/unsupported-browser.spec.ts`

**Requirement:** The app runs in current desktop Chromium browsers (Chrome, Edge) that support the File
System Access API (`showDirectoryPicker`, stored handles, `queryPermission` / `requestPermission`,
`createWritable`). In browsers without it, the app shows a clear "browser not supported" message instead of breaking.

**Acceptance Criteria:**
- [ ] All functional requirements pass in the latest stable Chrome and Edge on Windows and macOS.
- [x] Opening the app in Firefox or Safari shows the unsupported message and lists the supported browsers.
- [x] Opening the app in Brave, which turns the File System Access API off by default, explains how to turn it on (`brave://flags/#file-system-access-api`).

**Notes:** Chromium-only decided on 2026-10-11 (question 1 in `00-overview.md`). No Firefox/Safari fallback for now; if one is wanted later, add it as a new requirement. Stays `In Progress` until the first criterion can be checked, i.e. once the functional requirements are built; E2E covers Chromium, Firefox and WebKit (Safari's engine) in CI. Brave criterion added 2026-10-11 after a user report; Brave E2E (default and with the API enabled) runs only on machines with Brave installed.

---

### REQ-NFR-002: Fully local and private

**Status:** Draft
**Category:** Security

**Requirement:** Music files, metadata, favorites and playlists never leave the user's device. The app
sends no user data over the network and works offline once loaded.

**Acceptance Criteria:**
- [ ] No network request contains file contents, file names, tags or library data (checked in the DevTools network tab over a full session).
- [ ] No third-party analytics or tracking scripts.
- [x] After the first load, the app opens and plays music with the network disconnected (e.g. via a service worker / PWA). Done by `REQ-UI-011`; tested in `e2e/pwa.spec.ts`.

**Notes:** Offline support is a proposed target — confirm.

---

### REQ-NFR-003: Large-library performance

**Status:** Draft
**Category:** Performance

**Requirement:** The app stays responsive with large libraries. Proposed targets (to confirm): a library of
10,000 songs; first full scan of 10,000 files in under 3 minutes on a typical SSD; library shown from cache
within 2 seconds of startup; smooth (60 fps) list scrolling.

**Acceptance Criteria:**
- [ ] Songs, albums and artists views use virtualized lists/grids and scroll smoothly with 10,000 songs.
- [ ] Scanning and metadata parsing run off the main thread (Web Worker) or in small chunks, so the UI never freezes for more than 100 ms.
- [ ] Startup-from-cache and scan times meet the targets above on the reference machine.

**Notes:** The numbers are proposals, not from draft.md.

---

### REQ-NFR-004: Published on GitHub Pages

**Status:** Tested
**Implementation:** `.github/workflows/deploy.yml`, `vite.config.ts → BASE`, `scripts/e2e-preview-server.mjs`, `playwright.config.ts → chromium-pages`
**Tests:** `e2e/pages.spec.ts`
**Category:** Deployment

**Requirement:** Every push to `main` that passes CI publishes the production build to GitHub Pages
(`https://huy19th.github.io/local-tune/`).

**Acceptance Criteria:**
- [x] A GitHub Actions workflow builds the app and deploys it to GitHub Pages after the CI checks pass on `main`;
      it can also be run by hand.
- [x] The build works under the `/local-tune/` sub-path: assets, icons, the web app manifest (`id`, `start_url`,
      `scope`) and the service worker (`REQ-UI-011`) all use the base path; local dev and e2e still run at `/`.
- [x] The published app installs and works offline as in `REQ-UI-011`.

**Notes:** **Decided 2026-12-21 (user):** GitHub Pages; the repository was made public for it.
*Implemented 2026-12-22:* Pages is set to deploy from GitHub Actions. `BASE_PATH` sets Vite's `base` (default `/`). The workflow deploys the commit CI tested (`workflow_run`), and copies `index.html` to `404.html`. `e2e/pages.spec.ts` serves a build under `/local-tune/` and checks the assets, manifest, service worker and an offline reload.

---
