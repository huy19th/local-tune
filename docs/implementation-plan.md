# Local Tune — Implementation Plan

**Last updated:** 2026-10-14
**Based on:** [`docs/srs/`](./srs/00-overview.md) (all requirements currently `Draft`)

This plan orders the SRS requirements into phases, picks a tech stack, and lists the decisions and risks
to settle along the way. Requirement status, file locations and tests are tracked in the SRS files and
[`traceability-matrix.md`](./srs/traceability-matrix.md), not here.

---

## 1. Tech stack (approved 2026-10-11)

| Concern | Choice | Why |
|---|---|---|
| Build | Vite + TypeScript (strict) | Fast dev server, simple static build, first-class worker support |
| UI | React 18 | Large ecosystem for virtual lists and drag-and-drop |
| State | Zustand | Small global stores (player, library, sources) without boilerplate |
| Storage | IndexedDB via Dexie | Indexes and queries for 10k+ songs; stores `FileSystemDirectoryHandle` directly |
| Tag reading | `music-metadata` (`parseBlob`) | Reads ID3, MP4, Vorbis and RIFF; works in browsers and web workers |
| Tag writing | `taglib-wasm` 2.x, loaded with dynamic `import()` | Chosen in spike S2 — writes mp3, m4a, flac and wav without touching audio (see section 8) |
| Virtual lists | `@tanstack/react-virtual` | Handles both lists and grids (`REQ-NFR-003`) |
| Drag and drop | `@dnd-kit/sortable` | Playlist reordering (`REQ-PL-002`) |
| Offline | `vite-plugin-pwa` (Workbox) | Service worker for `REQ-NFR-002` |
| Unit tests | Vitest + `fake-indexeddb` | Fast tests for the db, scanner and queue logic |
| E2E tests | Playwright (Chromium) | Real File System Access API; see "Testing" |

## 2. Architecture

```
src/
├── platform/          # Browser API wrappers — the only place that touches FS Access API
│   ├── fs.ts          #   pickDirectory, walkDirectory, getFile, isSameEntry
│   ├── permissions.ts #   queryPermission / requestPermission helpers
│   └── support.ts     #   feature detection for REQ-NFR-001
├── db/
│   └── schema.ts      # Dexie database, tables and indexes
├── features/
│   ├── sources/       # REQ-SRC-*: store, service, SourcesPanel
│   ├── library/       # REQ-LIB-*: scanner, metadata, selectors, Songs/Albums/Artists views
│   ├── player/        # REQ-PLAY-*: audio engine, queue, PlayerBar
│   ├── favorites/     # REQ-FAV-*
│   ├── playlists/     # REQ-PL-*
│   ├── tags/          # REQ-TAG-*: TagEditor form, tag writers
│   └── song-list/     # The song list every page shares: rows, columns, song menu, availability
├── workers/
│   └── scan.worker.ts # Directory walk + metadata parsing off the main thread
└── ui/                # Shared components: layout, nav, song row, empty states, dialogs
```

Rules:
- UI components never call `platform/` directly; they go through feature services.
- Everything that writes to IndexedDB lives in a feature service, so storage behaviour can be unit-tested.
- Directory handles are passed to the scan worker (they're structured-cloneable in Chromium), so the
  scan never blocks the UI.

### Data model (IndexedDB)

| Table | Key | Fields | Indexes |
|---|---|---|---|
| `sources` | `id` (uuid) | `name`, `handle`, `order`, `addedAt`, `lastScanAt` | `order` |
| `songs` | `id` = `${sourceId}:${relPath}` | `sourceId`, `relPath`, `size`, `lastModified`, `title`, `artist`, `album`, `albumArtist`, `track`, `disc`, `year`, `genre`, `duration`, `coverId`, `addedAt`, `format` | `sourceId`, `albumKey`, `artist`, `addedAt` |
| `covers` | `id` = SHA-256 of image | `blob`, `mime` | — |
| `favorites` | `songId` | `addedAt` | `addedAt` |
| `playlists` | `id` (uuid) | `name`, `createdAt`, `updatedAt`, `songIds: string[]` | `name` |
| `settings` | `key` | `value` (volume, last view, …) | — |

- **Song identity** (`REQ-LIB-001`) is source + relative path. It doesn't change when tags change, which
  keeps favorites and playlists intact after tag edits (`REQ-FAV-001`, `REQ-TAG-001`). Renaming or moving
  a file on disk changes it — accepted for v1.
- `albumKey` = normalised `album + (albumArtist ?? artist)` (`REQ-LIB-005`).
- Covers are de-duplicated by content hash (`REQ-LIB-003`).

## 3. Phases

Each phase ends with something usable and its requirements reaching `Tested`. Before starting a phase,
move its requirements from `Draft` to `Approved`. After finishing a phase, update the module file,
the traceability matrix and the Feature Tracker together, as `CLAUDE.md` requires.

### Phase 0 — Foundation and spikes

| Item | Covers |
|---|---|
| Scaffold Vite + React + TS, lint, Vitest, Playwright, CI | — |
| App shell: nav (Songs, Albums, Artists, Favorites, Playlists, Sources), player bar placeholder | — |
| Browser support check + "unsupported browser" screen | `REQ-NFR-001` |
| Dexie schema v1 | — |
| Test fixtures: small tagged mp3 / m4a / wav / flac files generated with ffmpeg, including Unicode tags, missing tags, embedded cover, a corrupt file | — |
| **Spike S1:** OPFS-based test harness — create directories in Origin Private File System and pass them as real `FileSystemDirectoryHandle`s, since Playwright can't drive `showDirectoryPicker` | — |
| **Spike S2:** tag writing — try `taglib-wasm` against the fixtures for mp3, m4a, flac (and wav). Check that unknown frames are kept, audio is identical, and bundle size is acceptable. Fallback: `browser-id3-writer` for mp3 + a custom FLAC Vorbis-comment writer; m4a may need to be dropped from v1 | input for `REQ-TAG-002` |

**Exit:** app shell runs, CI is green, and S1 + S2 have written conclusions (in this file or an ADR).

### Phase 1 — Music sources

| Item | Covers |
|---|---|
| `platform/fs.ts`: `pickDirectory`, duplicate check with `isSameEntry` | `REQ-SRC-001` |
| Persist handles in `sources`; load and show on startup | `REQ-SRC-002` |
| Permission check on startup, a single "Restore access" action, per-source state badge | `REQ-SRC-003` |
| Sources panel UI | `REQ-SRC-001..003` |

**Exit:** user can add folders, reload the page, and get access back with one click.

### Phase 2 — Library indexing

| Item | Covers |
|---|---|
| Recursive walk in `scan.worker.ts`, extension filter, skip and log unreadable files | `REQ-LIB-001` |
| Metadata parsing with `music-metadata`, fallbacks (file name, "Unknown Artist/Album"), cover hashing | `REQ-LIB-002` |
| Batched writes to `songs` / `covers`, progress messages to the UI | `REQ-LIB-003` |
| Show library from cache on startup before any scan | `REQ-LIB-003` |

**Exit:** adding a folder of fixtures fills the index with correct metadata, and it survives a reload.

### Phase 3 — Playback and Songs view (first usable version)

| Item | Covers |
|---|---|
| Audio engine: one `HTMLAudioElement`, object URL per song (revoked on change), error → skip to next | `REQ-PLAY-001` |
| Queue store: play-from-list, next / previous, auto-advance, queue panel | `REQ-PLAY-002` |
| Player bar: controls, seek, time, volume (saved in `settings`), now-playing info | `REQ-PLAY-001` |
| Songs view: virtualised list, sorting, current-song highlight, row actions (placeholders for later phases), empty state | `REQ-LIB-004` |
| Unavailable songs (no permission) marked, and playing one asks to restore access | `REQ-SRC-003` |

**Exit:** a usable music player — add a folder, browse songs, play through them.

### Phase 4 — Albums and Artists

| Item | Covers |
|---|---|
| Album grouping by `albumKey`, album grid with covers / placeholder, album page ordered by disc + track, "Play album" | `REQ-LIB-005` |
| Artist list with counts, artist page (albums + songs), "Play all" | `REQ-LIB-006` |

**Needs decision first:** artist vs album artist grouping, and splitting multi-artist tags (`02-library.md`).

### Phase 5 — Favorites and playlists

| Item | Covers |
|---|---|
| Heart toggle on rows and player bar, `favorites` table | `REQ-FAV-001` |
| Favorites view, unavailable entries, empty state | `REQ-FAV-002` |
| Playlist create / rename / delete, nav list | `REQ-PL-001` |
| Add to playlist (song, album, multi-select, "new playlist"), remove, drag-and-drop reorder | `REQ-PL-002` |
| Playlist page with count + total duration, play, skip unavailable | `REQ-PL-003` |

**Needs decision first:** open question 3 (favorites as a separate list or a playlist); duplicate songs
and duplicate playlist names (`05-playlists.md`).

### Phase 6 — Source maintenance

| Item | Covers |
|---|---|
| Remove source: confirm, delete handle + songs + orphaned covers, apply the favorites/playlists rule | `REQ-SRC-004` |
| Rescan one / all: diff by `relPath` + `size` + `lastModified`, add / update / remove, keep favorites and playlists of unchanged songs | `REQ-SRC-005` |

**Needs decision first:** open question 4 (confirm these requirements) and what happens to favorites and
playlist entries of a removed source.

### Phase 7 — Tag editing

| Item | Covers |
|---|---|
| Edit-tags form with validation, opened from a song row | `REQ-TAG-001` |
| Request `readwrite` permission on first write, explain refusal | `REQ-TAG-001` |
| Writers chosen in spike S2, write through `createWritable()`, re-read the file after writing to verify | `REQ-TAG-002` |
| Update the index entry and in-memory views without a rescan | `REQ-TAG-001` |
| Read-only form for unsupported formats | `REQ-TAG-002` |

**Needs decision first:** open question 2 (WAV).

### Phase 8 — Quality hardening

| Item | Covers |
|---|---|
| Service worker / PWA, offline check, review that no user data goes over the network | `REQ-NFR-002` |
| Benchmark with a generated 10,000-song library: scan time, startup-from-cache time, scroll smoothness, main-thread long tasks | `REQ-NFR-003` |
| Cross-browser pass on Chrome + Edge, Windows + macOS | `REQ-NFR-001` |

**Needs decision first:** open question 5 (performance targets).

## 4. Phase ↔ requirement map

| Phase | Requirements |
|---|---|
| 0 | `REQ-NFR-001` (support check) |
| 1 | `REQ-SRC-001`, `REQ-SRC-002`, `REQ-SRC-003` |
| 2 | `REQ-LIB-001`, `REQ-LIB-002`, `REQ-LIB-003` |
| 3 | `REQ-PLAY-001`, `REQ-PLAY-002`, `REQ-LIB-004` |
| 4 | `REQ-LIB-005`, `REQ-LIB-006` |
| 5 | `REQ-FAV-001`, `REQ-FAV-002`, `REQ-PL-001`, `REQ-PL-002`, `REQ-PL-003` |
| 6 | `REQ-SRC-004`, `REQ-SRC-005` |
| 7 | `REQ-TAG-001`, `REQ-TAG-002` |
| 8 | `REQ-NFR-001` (full pass), `REQ-NFR-002`, `REQ-NFR-003` |

All 23 requirements are covered.

## 5. Testing

- **Unit (Vitest + fake-indexeddb):** db services, album/artist grouping, metadata fallbacks, queue logic,
  rescan diff, tag-form validation.
- **Integration:** scanner and metadata parsing against the fixture files.
- **E2E (Playwright, Chromium):** copy fixtures into OPFS (spike S1) and register the OPFS directory as a
  source through a test-only hook, so tests use real directory handles without the folder picker. Covers
  add / reload / play / favorite / playlist / tag-edit flows. The real picker and permission prompts get
  a short manual checklist per release.
- **Tag writing safety (`REQ-TAG-002`):** for each format, write tags, then check that the audio stream is
  byte-identical, unknown tags are kept, and the file still plays.
- Test names include the Req ID (e.g. `describe('REQ-LIB-002: read song metadata', …)`) so the
  traceability matrix can point to them.

## 6. Decisions needed

| # | Question (see `00-overview.md`) | Blocks |
|---|---|---|
| 1 | ~~Chromium-only, or a Firefox/Safari fallback?~~ **Decided 2026-10-11: Chromium-only for now** | — |
| — | ~~Tech stack in section 1 OK?~~ **Decided 2026-10-11: yes** | — |
| — | ~~Artist vs album artist grouping; splitting multi-artist tags~~ **Defaults chosen 2026-10-13, revised 2026-10-14: artist tag only, no splitting** (see `REQ-LIB-006` notes; change if needed) | — |
| 3 | ~~Favorites: separate list or built-in playlist?~~ **Default chosen 2026-10-13: separate list** (see `REQ-FAV-001`; change if needed) | — |
| — | ~~Duplicate songs in a playlist; duplicate playlist names~~ **Defaults chosen 2026-10-13: neither allowed** (see `REQ-PL-001`, `REQ-PL-002`; change if needed) | — |
| 4 | ~~Confirm remove / rescan source; what happens to favorites and playlists of a removed source~~ **Defaults chosen 2026-10-14: both in v1; removing a folder deletes its favorites and playlist entries, a deleted file keeps them** (see `REQ-SRC-004`, `REQ-SRC-005`; change if needed) | — |
| 2 | ~~Tag editing for WAV?~~ **Default chosen 2026-10-18: read-only** (see `REQ-TAG-002`; change if needed) | — |
| 5 | Performance targets | Phase 8 |

## 7. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| ~~No reliable in-browser tag writer for m4a (and wav)~~ | — | Resolved by spike S2: `taglib-wasm` handles all four formats |
| ~~WAV RIFF INFO garbles non-Latin text (spike S2)~~ | — | Resolved 2026-10-18: WAV tags are read-only (open question 2) |
| Tag writer drops unknown frames or corrupts audio | Users lose data | Re-read after write, byte-compare audio in tests, `createWritable()` swap-file behaviour |
| Permission prompt every visit (no persistent permission) | Annoying startup | Single "Restore access" action for all folders (`REQ-SRC-003`) |
| E2E tests can't use the native folder picker | Gaps in automated coverage | OPFS harness (spike S1) + manual checklist |
| Slow first scan of large libraries | Poor first impression | Worker, batched writes, progress UI, show songs as they're found |
| Memory leaks from object URLs and cover blobs | Tab slows over long sessions | Revoke URLs on change; load covers lazily in virtual lists |
| Chromium-only reach | Fewer users | Clear unsupported-browser screen; revisit after v1 |

## 8. Phase 0 results (2026-10-11)

### Spike S1 — OPFS as a test stand-in for picked folders: works

`e2e/helpers/opfs.ts` copies `tests/fixtures/library` into the Origin Private File System. Checked in
Chromium (`e2e/spike-opfs.spec.ts`), all passing:

- Recursive walk with `entries()` finds every file, including Unicode names, with correct sizes.
- A directory handle stored in IndexedDB survives a page reload; `isSameEntry` still matches.
- A directory handle can be posted to a Worker, which can walk it (needed for the phase 2 scanner).
- `createWritable()` doesn't change the file until `close()`; `abort()` leaves it untouched (REQ-TAG-002).

**Limit:** OPFS permission is always `granted`, so the "Restore access" flow (REQ-SRC-003) can't be tested
this way. Plan: put permission calls behind `platform/permissions.ts` and stub them in E2E, plus a manual
check with a real folder.

### Spike S2 — tag writing: use `taglib-wasm`

`taglib-wasm` 2.3.1 (`applyTags(bytes, tags)` → new bytes) was run in Chromium against the fixtures
(`e2e/spike-tag-write.spec.ts`). It wrote title, artist, album, album artist, track, disc, year and genre
(including Vietnamese/Japanese text), then each result was checked with `music-metadata` and ffmpeg:

| Format | New values | Untouched tags kept (comment, ReplayGain) | Cover kept | Audio packets identical |
|---|---|---|---|---|
| mp3 | ✅ | ✅ | ✅ | ✅ |
| m4a | ✅ | ✅ | ✅ | ✅ |
| flac | ✅ | ✅ | ✅ | ✅ |
| wav | ✅ | ✅ | — (none) | ✅ |
| untagged flac / m4a | ✅ | — | — | ✅ |

Quirks to handle in phase 7:

- **mp3:** saves as ID3v2.4 (was v2.3) and adds an ID3v1 tag at the end. It also copies a `TXXX:comment`
  frame into a `COMM` frame, and adds an empty `TXXX:YEAR` frame. All harmless, but noisy; can be cleaned up
  with the raw-frame API (`removeId3v2Frames`) if wanted.
- **Totals:** setting the track keeps the old track total (`7/4`), but setting the disc drops the disc total
  (`2/0` in m4a, `2` elsewhere). The form should set totals explicitly.
- **flac:** the padding block is dropped, so the file gets smaller (audio unchanged).
- **wav:** writes an ID3 chunk (correct Unicode) *and* rewrites the RIFF INFO chunk, where non-Latin text is
  garbled (e.g. `Edited â ÄÃ£ sá»­a`). Apps that only read INFO (e.g. Windows Explorer) will show the
  garbled text. → input for open question 2.
- **Size:** ~785 KB (≈260 KB gzip), almost all `taglib-web.wasm`. Load it with dynamic `import()` when the tag
  editor opens, so it doesn't affect startup; the service worker (phase 8) caches it for offline.
- **Node:** `taglib-wasm` 2.x requires Node ≥ 24 for its Node backend. The app only uses the browser
  backend; CI runs Node 24.

### Other phase 0 work

- Vite + React + TypeScript scaffold, ESLint, Vitest, Playwright (Chromium + Firefox + WebKit), GitHub Actions CI.
- App shell with navigation and a player bar placeholder.
- Browser support check and unsupported-browser screen (`REQ-NFR-001`), tested in all three engines.
- Dexie schema v1 (`src/db/schema.ts`), matching the data model in section 2.
- Test fixtures: `npm run fixtures` (ffmpeg via `ffmpeg-static`) generates `tests/fixtures/library` and
  `tests/fixtures/expected.json` (what a parser should read from each file).

## 9. Phase 1 results (2026-10-12)

Music sources work end to end: add folders, reload and keep them, and get access back with one click.
`REQ-SRC-002` is `Tested`; `REQ-SRC-001` and `REQ-SRC-003` stay `In Progress` only for criteria that
belong to later phases.

- `src/platform/fs.ts`, `src/platform/permissions.ts` — the only code that calls the picker and permission APIs.
- `src/features/sources/` — `repo.ts` (IndexedDB), `store.ts` (Zustand vanilla store with injected
  dependencies, so it's unit-tested with fake handles), `SourcesView.tsx`, `AccessBanner.tsx`.
- "Restore access" prompts for folders one by one, skips folders a previous prompt already granted (Chrome
  can grant several at once), and if the browser blocks further prompts, asks the user to click again.
- Picking an already-added folder that lacks access restores it instead of reporting a duplicate.
- E2E: `e2e/helpers/fs-stubs.ts` stubs `showDirectoryPicker` (returns OPFS folders) and the permission
  methods through an init script, so the app code has no test hooks.

Carried over:

| Criterion | Requirement | Phase |
|---|---|---|
| ~~Adding a folder starts a scan~~ — done in phase 2 | `REQ-SRC-001` | ~~2~~ |
| ~~Songs from folders without access are marked unavailable; playing one asks to restore access~~ — done in phase 3 | `REQ-SRC-003` | ~~3~~ |
| A denied folder can be removed | `REQ-SRC-003` | 6 (`REQ-SRC-004`) |

**Manual check still needed:** the real picker and the real permission prompt (including Chrome's
"Allow on every visit") can't be automated — check once by hand in Chrome and Edge.

## 10. Phase 2 results (2026-10-12)

Adding a folder now scans it in a Web Worker into IndexedDB; the Sources page shows each folder's song
count from the cache, and live progress while scanning. `REQ-LIB-001`, `REQ-LIB-002` and `REQ-SRC-001` are
`Tested`; `REQ-LIB-003` waits only for source removal (phase 6).

- `src/features/library/scanner.ts` — walk, parse (`music-metadata`), batched writes, cover de-duplication by
  SHA-256, and skipping files whose size + last-modified time are unchanged (ready for rescan, phase 6).
- `src/workers/scan.worker.ts` — runs `scanSource()` and posts progress; writes to IndexedDB itself.
- `src/features/library/store.ts` — per-source counts and scan state; starts one worker per scan.
- Unit tests run the scanner in Node against the real fixtures; E2E runs the real worker in Chromium, and the
  production build was checked once by hand.

Findings:

- **Junk files with audio extensions:** browsers set `File.type` from the extension and `music-metadata` trusts
  it, so a corrupt `.mp3` "parses" with no audio stream instead of throwing. The scanner now rejects files
  with neither codec nor duration. Unit-test fake files carry a MIME type, like real browser files.
- **Worker crash:** a worker that failed to load left the scan "running" forever; `onerror` now ends it with an error.
- **Dev server:** Vite reloaded the page the first time the worker loaded (new dependency discovered), killing the
  scan. `optimizeDeps.include` in `vite.config.ts` pre-bundles the worker's dependencies. Production is unaffected.
- **Scan cost:** the worker bundle is ~340 KB, loaded only when a scan runs.

Open:

| Item | Requirement | Phase |
|---|---|---|
| ~~A scan interrupted by closing the page leaves a partial index~~ — fixed 2026-10-12: folders without `lastScanAt` get a catch-up scan on startup / when access is restored (found via a folder added in the phase 1 build that stayed at 0 songs) | `REQ-LIB-003` | done |
| Removing a source deletes its songs (and orphaned covers) | `REQ-LIB-003`, `REQ-SRC-004` | 6 |

## 11. Phase 3 results (2026-10-12)

First usable version: browse the Songs view and play through it. `REQ-PLAY-001` and `REQ-PLAY-002` are
`Tested`; `REQ-LIB-004` waits only for its row actions (favorite and add to playlist in phase 5, edit tags in
phase 7); `REQ-SRC-003` now waits only for source removal (phase 6).

- `src/features/player/store.ts` — queue and playback logic over an injected audio element, file loader and
  permission check (unit-tested with a fake `<audio>`); `player.ts` wires the real ones.
- One `<audio>` element; object URLs are revoked on every song change; volume saved in `settings`.
- Failures (deleted file, no permission, undecodable) show a message and skip ahead; if the whole queue fails,
  playback stops instead of looping. A slower, outdated load can't override a newer choice.
- Playing a song from a folder without access asks for it (inside the click); auto-advance never prompts.
- `src/features/library/SongsView.tsx` — virtualised list with cover, title, artist, album, date added, time;
  sortable columns; current song highlighted. Songs refresh after each scan and every ~2 s during one.

Found along the way:

- **Disc order:** a missing disc number sorted as disc 0, putting a WAV's track 4 before track 1. Now counts as disc 1.
- **Flaky E2E:** the play button also reads "Play" (disabled) while a song loads; a test caught that moment
  instead of the stopped state. Fixed in the test; the player suite then passed 150/150 repeated runs.
- **Codecs:** Playwright's Chromium and Brave both play mp3, m4a (AAC), flac and wav.
- **Bundle:** app 290 KB (93 KB gzip) + scan worker 340 KB loaded on demand.

## 12. Phase 4 results (2026-10-13)

Browse by album and by artist. `REQ-LIB-005` and `REQ-LIB-006` are `Tested`.

- **Decision (defaults, change if needed):** a song belongs only to the artist in its artist tag (revised
  2026-10-14: counting the album artist too listed one artist twice when the tags spell it differently, e.g.
  "지다" / "JIDA"), so compilations show under each track artist only. Tags naming several artists
  ("A feat. B") are not split, which keeps names like "AC/DC" intact. Details in the `REQ-LIB-006` notes.
- `src/features/library/grouping.ts` — pure `groupAlbums()` / `groupArtists()` over the song list (unit-tested);
  `store.ts → useAlbums()` / `useArtists()` group once per song-list change and share the result between views.
- `AlbumsView` (grid virtualised by row, columns from the container width), `AlbumPage` (disc + track order,
  "Play album", link to the artist), `ArtistsView` (virtualised list with counts), `ArtistPage` (albums oldest
  first, songs, "Play all"). `TrackList` is the shared song list for both pages.
- `src/app/navigation.ts` — small navigation store: top-level views plus album / artist pages with "Back".
  The album grid and artist list keep their scroll position when you come back from a page.
- `UNKNOWN_ARTIST` / `UNKNOWN_ALBUM` moved from `scanner.ts` to `grouping.ts`, so the main bundle doesn't pull in
  the scanner (and `music-metadata`). "Unknown …" names sort last.

Open:

| Item | Requirement | Phase |
|---|---|---|
| The artist page's song list isn't virtualised — fine for normal artists, to check with "Unknown Artist" in a 10k-song library | `REQ-NFR-003` | 8 |
| Navigation is in-memory: the browser's back button and a reload don't return to an album / artist page | — | later, if wanted |

- **Bundle:** app 300 KB (95 KB gzip), +10 KB for this phase.

## 13. Phase 5 results (2026-10-13)

Favorites and playlists. `REQ-FAV-001`, `REQ-FAV-002`, `REQ-PL-001`, `REQ-PL-002` and `REQ-PL-003` are `Tested`;
`REQ-LIB-004` now waits only for "edit tags" (phase 7).

- **Decisions (defaults, change if needed):** favorites are a separate list, not a playlist. A song is in a playlist at
  most once — adding it again says "already in", and adding several skips those already there. Playlist names must be
  unique, ignoring case and surrounding spaces. Details in the `REQ-FAV-001`, `REQ-PL-001` and `REQ-PL-002` notes.
- `src/features/favorites/` — `store.ts` (song ID → favorited-at; state first, then IndexedDB, so every heart updates at
  once), `FavoriteButton` (song rows and player bar), `FavoritesView` (the Songs view's list — same columns, sorting and
  selection; playing a favorite plays the favorites from that song on; songs no longer in the library named in a notice).
  The Songs list moved into `src/features/library/SongTable.tsx` (now `src/features/song-list/`) so both views share it (changed 2026-10-14 at the
  user's request, replacing "newest first", a sort menu and "Play all").
- `src/features/playlists/` — `store.ts` (create / rename / delete with name checks, add / remove / move, the
  "added / already in" message), `AddToPlaylistMenu` (song row, album, artist, Songs selection; "New playlist…"),
  `PlaylistsView`, `PlaylistPage` (count + total length, Play, Rename, Delete, drag and drop with `@dnd-kit/sortable`,
  keyboard reordering included). Playlists are listed on the Playlists page only (the navigation listed them too
  until 2026-10-14, removed at the user's request).
- `src/features/player/queue.ts` — `queueSkippingUnavailable()`: playlists leave unavailable songs out of
  the queue; a clicked one stays (to ask for access), and an all-unavailable list is queued whole for the same reason.
- Songs view: checkbox per row (shift-click for a range, "Select all") and a selection bar with "Add to playlist".
- Shared UI: `src/ui/Dialog.tsx` (native `<dialog>` for naming and confirming), `src/ui/Toast.tsx` + `toastStore.ts`.
- `libraryStore.songsLoaded`: favorites and playlists don't call a song "not in your library" before the index has loaded.

Found along the way:

- **Menu closing itself:** the "Add to playlist" menu (fixed position, in a portal) closes when the page scrolls under
  it. Focusing its first item before it was positioned scrolled the page; and the browser fires the scroll from
  bringing a half-hidden row into view a frame *after* the click. Now it focuses with `preventScroll` once placed, and
  only closes when its button has actually moved.
- **E2E reload races:** the UI updates before the IndexedDB write commits, so a test that reloads right after a click
  could lose the write. Tests now wait for the stored data (`readTable()`, `storedPlaylists()` in
  `e2e/helpers/setup.ts`) before reloading; the new specs then passed 165/165 repeated runs.
- **dnd-kit keyboard sensor** starts listening a moment after pick-up, so keys pressed instantly are dropped (matters
  only for tests).
- Songs that left the library can't be produced through the UI until source removal (phase 6), so tests write such
  favorite / playlist entries straight into IndexedDB.

Open:

| Item | Requirement | Phase |
|---|---|---|
| ~~Check that favorites and playlist entries survive a real tag edit~~ — done in `e2e/tags.spec.ts` | `REQ-FAV-001`, `REQ-PL-002`, `REQ-TAG-001` | done |
| What removing a source does to its favorites and playlist entries (today: they show as "not in your library") | `REQ-SRC-004` | 6 |
| The playlist page isn't virtualised — to check with the 10k-song benchmark | `REQ-NFR-003` | 8 |

- **Bundle:** app 364 KB (115 KB gzip), +64 KB (+20 KB gzip) for this phase, mostly dnd-kit.

## 14. Phase 6 results (2026-10-14)

Source maintenance: remove a folder, rescan one or all. `REQ-SRC-004` and `REQ-SRC-005` are `Tested`. So are
`REQ-SRC-003` (a denied folder can now be removed) and `REQ-LIB-003` (removing a folder clears its cache).

- **Decisions (defaults, change if needed):** removing a folder deletes its favorites and playlist entries (the
  playlists stay, even if empty). A folder added again gets a new source ID, so old entries could never match its songs
  again. A file deleted on disk is different: a rescan removes its song, but its favorites and playlist entries stay,
  shown as "not in your library", and match again if the file comes back at the same path. Details in the
  `REQ-SRC-004` and `REQ-SRC-005` notes.
- `src/features/sources/repo.ts → remove()`: one IndexedDB transaction deletes the handle, the songs, covers no other
  song uses, and the favorites and playlist entries. Entries are matched by song-ID prefix, so entries for songs already
  gone from the index go too. Closing the page can't leave half a source behind.
- `src/features/sources/store.ts → removeSource()`: first stops any running scan of the folder
  (`libraryStore.stopScan()`), then refreshes the library, favorites and playlists stores so every view updates
  without a reload.
- `src/features/library/scanner.ts → scanSource()` now diffs. Unchanged files (`relPath` + `size` + `lastModified`) are
  skipped as before. Changed files are parsed again and keep their ID and date added. Songs whose file is gone are
  deleted. It returns what changed (`added` / `updated` / `removed`), which the source shows after a rescan.
- **Safety:** songs under a subfolder that couldn't be read are kept. If the source folder itself can't be read (moved,
  unplugged), the scan fails with an error and removes nothing, so the library isn't emptied.
- `src/features/library/cleanup.ts → deleteSongs()` is shared by removal and rescan. It also deletes the old cover of
  a changed file once nothing else uses it. Dexie schema v2 adds a `songs.coverId` index for that check.
- Sources page: "Rescan" and "Remove" per folder, and "Rescan all" (folders with access, one after another). Removing
  asks for confirmation and says the files on disk aren't touched. Progress shows as "N files scanned · M songs found".
- E2E: `e2e/source-maintenance.spec.ts` changes files in the OPFS folder between scans (new, overwritten, deleted).
  It passed 100/100 repeated runs.

Open:

| Item | Requirement | Phase |
|---|---|---|
| A song that is playing when its folder is removed keeps playing, but the player bar loses its title; the rest of the queue is skipped as "not in the library" | `REQ-PLAY-001` | later, if wanted |
| Automatic rescan on startup (today only folders that never finished a scan get one) | `REQ-SRC-005` | later, if wanted |

- **Bundle:** app 365 KB (116 KB gzip), +1 KB for this phase.

## 15. Phase 7 results (2026-10-18)

Tag editing. `REQ-TAG-001` and `REQ-TAG-002` are `Tested`, and so is `REQ-LIB-004` (its last row action, edit tags).

- **Decision (default, change if needed):** WAV tags are read-only (open question 2); the form shows them with the reason.
- `src/features/tags/form.ts` — the form's fields, validation, which fields changed, and `withChanges()`: the file's
  taglib property map with the changes made (unit-tested). `tagFile.ts` reads and writes files with taglib, loaded
  with dynamic `import()` on first use; `editor.ts` asks for access, saves, and updates the index, the library store
  (`updateSong()`) and the player (`reloadSong()`); `TagEditor.tsx` is the dialog, rendered once by the shell.
- Every song row has an "Edit tags" pencil button (the actions column is 76px → 108px).
- Saving: `readwrite` permission on the folder (asked on Save, inside the click), then the new file is built in memory
  and checked with `music-metadata` (audio, duration, changed tags) before `createWritable()` replaces the original.
- E2E: `e2e/tags.spec.ts` edits files in the OPFS folder and checks them in Node with `music-metadata` and ffmpeg
  (audio packets' MD5). The fs stubs now keep `readwrite` permission apart from `read` (starts as "prompt").

Found along the way:

- **Removing a tag with `applyTags()`** doesn't work: an empty string leaves an empty ID3v2 frame / MP4 atom, and
  year / track / disc 0 are written as "0" ("0/4" with a total). TagLib only drops an ID3v2 frame when its key is
  missing from the property map, so the editor builds the map itself and leaves removed keys out.
- **A rewritten file breaks its loaded copy:** the player's object URL points at the old `File`, which Chromium can't
  read after the file changes. The player reopens the current song after a save, at the same position.

Open:

| Item | Requirement | Phase |
|---|---|---|
| A scan running while a song is saved could write its old tags back to the index | `REQ-TAG-001` | later, if wanted |
| A tag with several values (e.g. two artists) is written back as one value when that field is edited | `REQ-TAG-001` | later, if wanted |

- **Bundle:** app 387 KB (123 KB gzip). The tag editor's taglib (78 KB JS + 703 KB wasm) loads only when it opens.

