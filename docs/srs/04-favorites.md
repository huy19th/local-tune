# Favorites — Software Requirements

Prefix ID: `REQ-FAV-*`

---

### REQ-FAV-001: Mark a song as favorite

**Status:** Tested
**Implementation:** `src/features/favorites/store.ts → createFavoritesStore(), useIsFavorite()`, `src/features/favorites/FavoriteButton.tsx → FavoriteButton`, `src/features/song-list/SongList.tsx → SongActions`, `src/features/library/SongsView.tsx → SongsView`, `src/features/player/PlayerBar.tsx → PlayerBar`
**Tests:** `src/features/favorites/store.test.ts`, `e2e/favorites.spec.ts`

**As a** listener
**I want** to mark songs I like as favorites
**So that** I can find them quickly later

**Acceptance Criteria:**
- [x] A favorite (heart) toggle is on each song row and in the player bar.
- [x] Toggling updates the song everywhere it is shown, right away.
- [x] Favorites are stored in IndexedDB by song identity (`REQ-LIB-001`) and survive a reload.
- [x] Editing a song's tags does not remove it from favorites.

**Notes:** **Decided 2026-10-13 (open question 3, default — change if needed):** favorites are a separate list, not a built-in playlist. The heart is on every song list (Songs, album, artist, favorites and playlist pages) and in the player bar; on rows it shows on hover, and always once the song is a favorite. The state changes before the IndexedDB write, so every heart updates at once. Favorites are keyed by song ID (source + path), which tag edits don't change — checked with a real tag edit in `e2e/tags.spec.ts` (2026-10-18).

---

### REQ-FAV-002: Favorites view

**Status:** Tested
**Implementation:** `src/features/favorites/FavoritesView.tsx → FavoritesView`, `src/features/song-list/SongTable.tsx → SongTable`
**Tests:** `e2e/favorites.spec.ts`

**As a** listener
**I want** a page listing all my favorite songs
**So that** I can play just the songs I like

**Acceptance Criteria:**
- [x] Lists all favorite songs in the same list as the Songs view (`REQ-LIB-004`): same columns, sorting, selection and row actions.
- [x] Playing a favorite plays the favorites as a queue, in the shown order, from that song on (`REQ-PLAY-002`).
- [x] Unfavoriting a song removes it from this list.
- [x] Favorites whose file is unavailable (no permission, source removed, file deleted) are shown as unavailable instead of silently disappearing.
- [x] When there are no favorites, the page explains how to add them.

**Notes:** Changed 2026-10-14 at the user's request: the list is the Songs view's list (`SongTable`), sorted the same way (by title by default, column headers to change it) — replacing "most recently favorited first", the sort menu and the "Play all" button. Songs whose folder lacks access stay in the list, marked like elsewhere (playing one asks for access). Songs no longer in the library (source removed, file gone after a rescan) are named by file name in a notice above the list, with a button to remove them from favorites. A file deleted on disk but still in the index shows as normal until a rescan (`REQ-SRC-005`); playing it reports the error and skips it (`REQ-PLAY-001`). Tested by writing a favorite for a song that isn't in the library, since removing a source arrives in phase 6.

---
