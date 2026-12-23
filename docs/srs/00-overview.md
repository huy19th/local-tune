# Local Tune — SRS Overview

**Last updated:** 2026-12-22
**Owner:** _(TBD)_
**Source:** [`draft.md`](../../draft.md)

## Product Goal

Local Tune is a browser-based audio player for music files stored on the user's own machine. The user
points it at a local folder, and it builds a browsable library (songs, albums, artists) from
mp3, m4a, wav and flac files. Users can play the music, mark favorites, build playlists and edit song
tags. Nothing is uploaded; everything stays on the device.

## Feature Tracker

Only tick an item when its requirement is `Implemented` or `Tested` in the module file **and** in the
traceability matrix. An item without a Req ID is only an idea, not a commitment — write the requirement
before writing code.

### Music source management
* [x] Add folders as music source — `REQ-SRC-001`
* [x] Remember the list of added folders — `REQ-SRC-002`
* [x] Remember / restore folder permissions — `REQ-SRC-003`
* [x] Remove a music source — `REQ-SRC-004`
* [x] Rescan a music source — `REQ-SRC-005`
* [x] Welcome screen when there are no music sources — `REQ-SRC-006`
* [x] Only one music folder, which can be changed — `REQ-SRC-007`

### Library
* [x] Supported formats: mp3, m4a, wav, flac — `REQ-LIB-001`
* [x] Read song metadata (tags, duration, cover art) — `REQ-LIB-002`
* [x] Cache the library index between sessions — `REQ-LIB-003`
* [x] Songs view — `REQ-LIB-004`
* [x] Albums view — `REQ-LIB-005`
* [x] Artists view — `REQ-LIB-006`
* [x] Library search (search bar at the top of the screen) — `REQ-LIB-007`
* [x] Select songs with Ctrl+click and Shift+click — `REQ-LIB-008`
* [x] Right-click menu on songs and albums — `REQ-LIB-009`
* [x] Selection toolbar — `REQ-LIB-010`
* [x] Several artists in one tag ("A; B") — `REQ-LIB-011`
* [x] Album card with year, artist link and Play — `REQ-LIB-012`
* [x] Play button on a song's cover — `REQ-LIB-013`
* [x] One click plays a song — `REQ-LIB-014`

### Playback
* [x] Play a song (play/pause, seek, volume) — `REQ-PLAY-001`
* [x] Play queue (next/previous, auto-advance) — `REQ-PLAY-002`
* [x] Shuffle — `REQ-PLAY-003`
* [x] Loop (list / one song) — `REQ-PLAY-004`
* [x] Add an album or a song to the queue — `REQ-PLAY-005`
* [x] Play a song next — `REQ-PLAY-006`
* [x] Reorder the queue by drag and drop — `REQ-PLAY-007`
* [x] Remove a song from the queue — `REQ-PLAY-008`
* [x] Resume the previous listening session — `REQ-PLAY-009`
* [x] Keyboard controls for the player (`Space`, `ArrowLeft`, `ArrowRight`) — `REQ-PLAY-010`
* [x] Keyboard control for the volume (`ArrowUp`, `ArrowDown`) — `REQ-PLAY-011`
* [x] Playback speed — `REQ-PLAY-012`
* [x] Sleep timer — `REQ-PLAY-013`
* [x] OS media keys / Media Session integration — `REQ-PLAY-014`
* [x] Queue as one list, playing song highlighted — `REQ-PLAY-016` (replaces `REQ-PLAY-015`)
* [x] Remember where the queue was started (album Play / Pause) — `REQ-PLAY-017`

### Favorites
* [x] Mark / unmark a song as favorite — `REQ-FAV-001`
* [x] Favorites view — `REQ-FAV-002`

### Playlists
* [x] Create, rename, delete playlists — `REQ-PL-001`
* [x] Add, remove, reorder songs in a playlist — `REQ-PL-002`
* [x] Play a playlist — `REQ-PL-003`
* [x] Import / export playlists (m3u)
  * [x] Export a playlist to an m3u file — `REQ-PL-004`
  * [x] Import a playlist from an m3u file — `REQ-PL-005`

### Tag editing
* [x] Edit a song's tags — `REQ-TAG-001`
* [x] Safe write-back of tags to the file — `REQ-TAG-002`
* [x] Batch-edit tags for multiple songs — `REQ-TAG-004`
* [x] Edit cover art — `REQ-TAG-003`

### App shell & UI
* [x] Collapsible sidebar — `REQ-UI-001`
* [x] Settings page — `REQ-UI-004`
* [x] Choose light, dark or system theme — `REQ-UI-005`
* [x] Text size and list density — `REQ-UI-006`
* [x] Accent color from the cover art — `REQ-UI-007`
* [x] App skin — `REQ-UI-008`
* [x] Visualizer — `REQ-UI-009`
* [x] Install as an app and work offline (PWA) — `REQ-UI-011`
* [x] Mobile layout with a bottom tab bar — `REQ-UI-012`
* [x] Mood visualizer — `REQ-UI-013`
* [x] Clear highlights in song lists (hover, selected, playing) — `REQ-UI-014`
* [x] Clear on/off state for toggle buttons — `REQ-UI-015`
* [x] Readable text on accent-colored buttons — `REQ-UI-016`
* [x] Keyboard shortcuts list — `REQ-UI-017`
* [x] Header for album and playlist pages — `REQ-UI-019`
* [x] Black-and-white look — `REQ-UI-020`
* [x] Top bar with Back, Next and a centered search — `REQ-UI-021`
* [x] Pages scroll as a whole under a sticky top bar — `REQ-UI-022` (replaces `REQ-UI-003`)
* [x] New app icon — `REQ-UI-023`
* [x] Consistent buttons and type — `REQ-UI-024`
* [x] Simpler player bar, extra buttons chosen in Settings — `REQ-UI-025`
* [x] Full-screen player (cover, lyrics, visualizer) — `REQ-UI-026` (replaces `REQ-UI-018`, `REQ-LYR-004`)
* [x] Compact Settings page — `REQ-UI-027`
* [x] Settings groups as cards — `REQ-UI-028`
* [x] Page title with its count — `REQ-UI-029` (replaces `REQ-UI-002`)
* [x] Card hover and full names — `REQ-UI-030`

### Lyrics
* [x] Lyrics
  * [x] Show a song's lyrics (tag or `.lrc` file) — `REQ-LYR-001`
  * [x] Highlight the current line of timed lyrics — `REQ-LYR-002`
  * [x] Edit a song's lyrics (paste LRC, links to external tools) — `REQ-LYR-003`

### Audio processing
* [x] Equalizer (bass, treble…) — `REQ-AUD-001`
* [x] Sound effects (lo-fi, reverb…) — `REQ-AUD-002`
* [x] Sound button in the player bar — `REQ-AUD-003`

### Quality — see [`nfr.md`](./nfr.md)
* [ ] Browser compatibility & unsupported-browser message — `REQ-NFR-001`
* [ ] Fully local / privacy — `REQ-NFR-002`
* [ ] Large-library performance — `REQ-NFR-003`
* [x] Published on GitHub Pages — `REQ-NFR-004`

## Out of Scope

_Proposed, needs confirmation — draft.md doesn't cover this._

- Streaming services or any remote / cloud music source
- Account system, cloud sync of favorites/playlists across devices
- Native mobile or desktop apps (browser only)
- Firefox and Safari support (decided 2026-10-11; Chromium-only for now)
- Audio formats other than mp3, m4a, wav, flac (e.g. ogg, opus, wma)
- Transcoding
- Fetching lyrics online, creating or adjusting lyrics timings, writing `.lrc` files
- Interface languages other than English (decided 2026-11-07; `REQ-UI-010` was withdrawn and its number is not reused)
- Drag-and-drop reordering on touch screens (decided 2026-11-07, `REQ-UI-012`)

## Open Questions

1. ~~**Browsers:** Chromium-only, or a Firefox/Safari fallback?~~ **Decided 2026-10-11: Chromium-only
   for now.** Firefox/Safari get the unsupported-browser screen. A fallback can be added later as a new
   requirement. See `REQ-NFR-001`.
2. ~~**WAV tag editing:** WAV has weak, inconsistent tag support (RIFF INFO / ID3 chunk). Should tag editing
   cover WAV, or only mp3, m4a and flac?~~ **Default chosen 2026-10-18: only mp3, m4a and flac** (change if needed);
   WAV tags show read-only, with the reason. See `REQ-TAG-002`.
   *Spike S2 (2026-10-11):* writing WAV works and audio is unchanged, but the RIFF INFO chunk gets garbled
   non-Latin text, which apps like Windows Explorer show.
3. ~~**Favorites vs playlists:** Is "Favorites" a separate list (current assumption) or a built-in playlist?~~
   **Default chosen 2026-10-13: a separate list** (change if needed). See `REQ-FAV-001`.
4. ~~**Remove / rescan source** (`REQ-SRC-004`, `REQ-SRC-005`) are inferred from "music source management",
   not stated in the draft — confirm.~~ **Defaults chosen 2026-10-14** (change if needed): both are in v1. Removing a
   folder also deletes its favorites and playlist entries. A file deleted on disk keeps them, shown as "not in your
   library", so they come back if the file does. See `REQ-SRC-004`, `REQ-SRC-005`.
5. **Performance targets** in `REQ-NFR-003` are proposed numbers — confirm or adjust.
6. ~~**Sidebar auto-collapse:** should the sidebar collapse on its own in narrow windows, or only when the
   user toggles it?~~ **Decided 2026-10-14: it collapses on its own** (≤ 900px). See `REQ-UI-001`.
7. ~~**Library search** (`REQ-LIB-007`)~~ **Decided and approved 2026-10-15 (user):** the top search bar filters the current
   view, keeps its text across sidebar views, and searches different fields per view. Defaults accepted:
   no search bar on Sources; Playlists searches playlist names; album / artist / playlist pages aren't filtered;
   the search starts empty after a reload.
8. ~~**Cover art editing** (`REQ-TAG-003`)~~ **Approved 2026-10-18 (user) with the proposed defaults:** per song only (a whole-album cover goes with
   batch editing); JPEG/PNG up to 5 MB, embedded as-is without resizing; only the front cover is replaced or removed;
   folder images like `cover.jpg` are ignored.
9. ~~**New Drafts of 2026-11-05**~~ **Approved 2026-11-07 (user)** with their proposed defaults: `REQ-PLAY-014`,
   `REQ-PL-004`, `REQ-PL-005`, `REQ-UI-004` to `REQ-UI-009`, `REQ-UI-011`, `REQ-UI-012`. Decisions: no interface languages
   (`REQ-UI-010` withdrawn); skins cover the whole app (`REQ-UI-008`); no touch drag-and-drop (`REQ-UI-012`); the app keeps a
   single music folder, so m3u paths share one root (`REQ-SRC-007`, `REQ-PL-004`).
10. ~~**New Drafts of 2026-11-25**~~ **Approved 2026-11-25 (user):** `REQ-LYR-001`–`003`, `REQ-AUD-001`–`002`, `REQ-UI-013`; tested 2026-11-26.

## Modules

| Module | File | ID prefix | Status |
|---|---|---|---|
| Music Source | `01-source.md` | `REQ-SRC-*` | active |
| Library | `02-library.md` | `REQ-LIB-*` | active |
| Playback | `03-playback.md` | `REQ-PLAY-*` | active |
| Favorites | `04-favorites.md` | `REQ-FAV-*` | active |
| Playlists | `05-playlists.md` | `REQ-PL-*` | active |
| Tag Editor | `06-tags.md` | `REQ-TAG-*` | active |
| App Shell & UI | `07-ui.md` | `REQ-UI-*` | active |
| Lyrics | `08-lyrics.md` | `REQ-LYR-*` | active |
| Audio Processing | `09-audio.md` | `REQ-AUD-*` | active |

A `planned` module has no file yet — create it from the module template when writing its first requirement.

## Links

- Traceability matrix: [`traceability-matrix.md`](./traceability-matrix.md)
- Non-functional requirements: [`nfr.md`](./nfr.md)
