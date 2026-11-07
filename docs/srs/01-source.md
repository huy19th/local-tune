# Music Source — Software Requirements

Prefix ID: `REQ-SRC-*`

A *music source* is a local folder the user has given the app access to. Every song in the library comes
from a music source.

---

### REQ-SRC-001: Add a folder as music source

**Status:** Tested
**Implementation:** `src/platform/fs.ts → pickDirectory()`, `src/features/sources/store.ts → chooseFolder()`, `src/features/sources/SourcesView.tsx → SourcesView`, `src/features/library/AddFolderPrompt.tsx → AddFolderPrompt`; scan starts via `onSourceAdded` → `src/features/library/store.ts → scanSource()`
**Tests:** `src/features/sources/store.test.ts`, `e2e/sources.spec.ts`, `e2e/library.spec.ts`

**As a** listener
**I want** to pick a folder on my computer and add it as a music source
**So that** the songs inside it show up in my library

**Acceptance Criteria:**
- [x] A "Choose music folder" action (welcome screen, `REQ-SRC-006`, and the empty library views) opens the browser's native folder picker (`showDirectoryPicker`).
- [x] After a folder is picked, it appears in the music source list with its name.
- [x] Adding a folder starts a scan of that folder (see `REQ-LIB-001`).
- [x] The app keeps one folder only (`REQ-SRC-007`): with a folder, picking another one changes it instead of adding a second.
- [x] Picking the folder that is already the source (same handle, checked with `isSameEntry`) does not create a duplicate; the user is told it is already their music folder.
- [x] Cancelling the picker changes nothing and shows no error.

**Notes:** Read access is enough here; write access is requested later, only for tag editing (`REQ-TAG-001`). **Changed by `REQ-SRC-007` (implemented 2026-11-07):** the app keeps a single folder; "Add folder" became "Choose music folder" (no folder yet) and "Change folder" (with one). The old open question about one folder inside another no longer applies.

---

### REQ-SRC-002: Remember the list of added folders

**Status:** Tested
**Implementation:** `src/features/sources/repo.ts → dexieSourceRepo()`, `src/features/sources/store.ts → load()`
**Tests:** `src/features/sources/repo.test.ts`, `src/features/sources/store.test.ts`, `e2e/sources.spec.ts`

**As a** listener
**I want** the app to remember the folders I added
**So that** I don't have to add them again every time I open it

**Acceptance Criteria:**
- [x] Folder handles are stored in IndexedDB (they can't be stored in localStorage).
- [x] After a reload or browser restart, the music source list shows the same folders in the same order.
- [x] If stored data can't be read (e.g. site data was cleared), the app starts with an empty source list and does not crash.

**Notes:** Pairs with `REQ-SRC-003` — the handle is remembered, but the browser may still ask for permission again.

---

### REQ-SRC-003: Restore folder permission

**Status:** Tested
**Implementation:** `src/platform/permissions.ts → queryReadAccess(), requestReadAccess()`, `src/features/sources/store.ts → load(), restoreAccess(), removeSource()`, `src/features/sources/AccessBanner.tsx → AccessBanner`, `src/features/player/player.ts → ensureAccess()`, `src/features/library/SongsView.tsx` (unavailable rows)
**Tests:** `src/features/sources/store.test.ts`, `e2e/sources.spec.ts`, `src/features/player/store.test.ts`, `e2e/player.spec.ts`, `e2e/source-maintenance.spec.ts`

**As a** listener
**I want** the app to remember that I gave it access to my folders, and to make re-granting easy when the browser asks again
**So that** my library is usable right away when I come back

**Acceptance Criteria:**
- [x] On startup, the app checks each stored folder with `queryPermission({ mode: 'read' })`.
- [x] Folders with `granted` permission work without any prompt.
- [x] If any folder is in the `prompt` state, the app shows one clear "Restore access" action; one click calls `requestPermission` for all of those folders. (The call needs a user gesture, so it can't run automatically on load.)
- [x] Each source shows its access state: available / needs access / denied.
- [x] Songs from a folder without access stay listed (from the cached index, `REQ-LIB-003`) but are marked unavailable. Trying to play one asks the user to restore access.
- [x] If permission is denied, the folder stays in the list in a "denied" state and can be retried or removed.

**Notes:** Chrome 122+ can offer "Allow on every visit" persistent permissions; the app must work with or without it. Removing a denied folder came with `REQ-SRC-004` (phase 6). Also: picking an already-added folder that lacks access restores its access instead of reporting a duplicate. The real permission prompt can only be checked by hand (E2E stubs it).

---

### REQ-SRC-004: Remove a music source

**Status:** Tested
**Implementation:** `src/features/sources/store.ts → removeSource()`, `src/features/sources/repo.ts → remove()`, `src/features/library/cleanup.ts → deleteSongs()`, `src/features/library/store.ts → stopScan(), forgetSource()`, `src/features/sources/SourcesView.tsx → SourcesView`, `src/db/schema.ts` (v2: `songs.coverId` index)
**Tests:** `src/features/sources/repo.test.ts`, `src/features/sources/store.test.ts`, `src/features/library/store.test.ts`, `src/db/schema.test.ts`, `e2e/source-maintenance.spec.ts`

**As a** listener
**I want** to remove a folder from my music sources
**So that** its songs no longer appear in my library

**Acceptance Criteria:**
- [x] Each source has a "Remove" action that asks for confirmation.
- [x] Removing a source deletes its stored handle and removes its songs from the library index, along with cover images no other song uses.
- [x] Files on disk are never deleted or changed.
- [x] Songs from the removed source are removed from favorites and playlists (the playlists themselves stay, even if they become empty).

**Notes:** Inferred from "music source management"; not stated in draft.md. **Decision (default chosen 2026-10-14, change if needed):** favorites and playlist entries of the removed folder are deleted, not kept as "missing". A folder added again gets a new source ID, so its songs get new IDs and the old entries could never match them again. Entries for songs already gone from the index are matched by song-ID prefix and deleted too. Everything is deleted in one IndexedDB transaction, so closing the page can't leave half a source behind. A running scan of the folder is stopped first. Denied folders can be removed too (`REQ-SRC-003`).

---

### REQ-SRC-005: Rescan a music source

**Status:** Tested
**Implementation:** `src/features/library/scanner.ts → scanSource()` (diff by `relPath` + `size` + `lastModified`), `src/features/library/cleanup.ts → deleteSongs()`, `src/features/library/store.ts → scanSource()`, `src/features/sources/SourcesView.tsx → SourcesView`
**Tests:** `src/features/library/scanner.test.ts`, `src/features/library/store.test.ts`, `e2e/source-maintenance.spec.ts`

**As a** listener
**I want** to rescan a folder
**So that** songs I added, changed or deleted outside the app show up correctly in my library

**Acceptance Criteria:**
- [x] The music folder has a "Rescan" action. (There is no "Rescan all": the app keeps one folder, `REQ-SRC-007`.)
- [x] A rescan adds new files, updates changed files (different size or last-modified time) and removes deleted files from the index.
- [x] Unchanged songs keep their favorite and playlist entries.
- [x] Scan progress is shown (files scanned / songs found), and the app stays usable during the scan.

**Notes:** Inferred; not stated in draft.md. Changed files keep their song ID and "date added", so they keep their favorites and playlist entries too. **Decision (default chosen 2026-10-14, change if needed):** a *deleted* file's favorites and playlist entries are kept and shown as "not in your library". Unlike a removed folder, the file may come back at the same path (e.g. a drive that was unplugged), and then the entries match again. Songs under a subfolder that couldn't be read are kept; if the folder itself can't be read, the scan fails and removes nothing. After a rescan, the source shows what changed ("rescanned: 2 new, 1 removed" or "no changes"). "Rescan all" was removed by `REQ-SRC-007` (2026-11-07), since there is only one folder. Automatic rescan on startup could be a follow-up.

---

### REQ-SRC-006: Welcome screen when there are no music sources

**Status:** Tested
**Implementation:** `src/features/sources/Welcome.tsx → Welcome`, `src/features/sources/SourcesView.tsx → SourcesView`, `src/app/Shell.tsx → Shell` (start page)
**Tests:** `e2e/welcome.spec.ts`, `src/app/App.test.tsx`

**As a** first-time listener
**I want** the app to open on a welcome screen that explains what it does and lets me pick my music folder
**So that** I know how to start and that my music stays on my computer

**Acceptance Criteria:**
- [x] When there are no music sources, the app opens on the Sources page instead of Songs.
- [x] Instead of an empty list, the Sources page shows a short welcome: the app name, a one-line description, short facts about the app, a "Choose music folder" button and the supported formats.
- [x] The facts only claim what the app does today: no account, nothing uploaded, music stays on this computer.
- [x] "Choose music folder" opens the folder picker (`REQ-SRC-001`).
- [x] After the first folder is added, the welcome is replaced by the normal source list.
- [x] When at least one source exists, the app opens on Songs as before.

**Notes:** Requested 2026-10-12 with a reference screenshot of another app's landing page (layout reference only; no copied text or branding). Trimmed the same day to keep text short, at the user's request. Adding a folder by drag and drop is a possible follow-up, not part of this requirement. Add "Works offline" to the facts once `REQ-NFR-002` is done.

---

### REQ-SRC-007: Only one music folder

**Status:** Tested
**Implementation:** `src/features/sources/store.ts → chooseFolder(), confirmChangeFolder(), cancelChangeFolder()`, `src/features/sources/repo.ts → changeFolder()`, `src/features/sources/SourcesView.tsx → SourcesView` (confirmation dialog), `src/features/library/store.ts → stopScan(), scanSource()`, `src/features/library/AddFolderPrompt.tsx → AddFolderPrompt`
**Tests:** `src/features/sources/store.test.ts`, `src/features/sources/repo.test.ts`, `src/features/library/store.test.ts`, `e2e/sources.spec.ts`, `e2e/source-maintenance.spec.ts`, `e2e/library.spec.ts`

**As a** listener
**I want** the app to use one music folder, which I can change
**So that** the library has a single root, and exported playlists (`REQ-PL-004`) work in other players

**Acceptance Criteria:**
- [x] The app keeps at most one music source. With none, the welcome screen offers "Choose music folder" as today (`REQ-SRC-006`).
- [x] With a folder, the Sources page shows that folder with its access state (`REQ-SRC-003`) and the actions "Change folder", "Rescan" and "Remove". "Add folder" and "Rescan all" are gone.
- [x] "Change folder" opens the folder picker. Cancelling it changes nothing. Picking the same folder only restores its access when needed (`REQ-SRC-003`).
- [x] Picking another folder asks for confirmation, then replaces the folder and rescans: songs at the same path inside the new folder keep their song ID, favorites and playlist entries; the other songs of the old folder leave the library, while their favorites and playlist entries are kept and shown as "not in your library", as for files deleted on disk (`REQ-SRC-005`).
- [x] A scan running when the folder is changed is stopped first; the new folder's scan shows progress as usual.
- [x] Removing the folder works as today (`REQ-SRC-004`), and leads back to the welcome screen.
- [x] Files on disk are never changed by any of this.

**Notes:** **Decided 2026-11-07 (user)**, so that exported m3u paths share one root (`REQ-PL-004`). Changes `REQ-SRC-001` (no more than one folder) and `REQ-SRC-005` (no "Rescan all"); update both when this is implemented. "Change folder" keeps the source record and its ID and swaps only the stored handle, so song IDs (`${sourceId}:${relPath}`) still match for the same paths; this is what keeps favorites and playlists, unlike removing and adding again (`REQ-SRC-004`). **Decided 2026-11-07 (user):** no migration for data that already holds several folders; the user removes the extra folders before updating, and the app doesn't handle that case. **Implemented 2026-11-07:** the change also stores the new folder's name, and clears the source's "last full scan" mark, so a scan interrupted by closing the page is run again on the next start (`REQ-LIB-003`). "Change folder" sits in the page header, where "Add folder" was; the empty Songs, Albums and Artists views offer "Choose music folder" too. Same-path songs whose size and last-modified time also match are treated as unchanged, so their tags aren't read again. If the new folder itself can't be read, its scan fails and removes nothing (`REQ-SRC-005`), so the old songs stay listed until a rescan works. Stopping a running scan is covered by unit tests only; an e2e scan of the small fixture ends too fast to interrupt reliably.

---
