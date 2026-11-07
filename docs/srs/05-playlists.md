# Playlists — Software Requirements

Prefix ID: `REQ-PL-*`

---

### REQ-PL-001: Create, rename and delete playlists

**Status:** Tested
**Implementation:** `src/features/playlists/store.ts → createPlaylistsStore(), nameProblem(), playlistCoverIds()`, `src/features/playlists/PlaylistsView.tsx → PlaylistsView, NewPlaylistButton`, `src/ui/CardGrid.tsx → CardGrid, Card`, `src/ui/Cover.tsx → CoverMosaic`, `src/features/library/store.ts → useAlbumByKey()`, `src/features/playlists/PlaylistPage.tsx → PlaylistPage`, `src/app/Shell.tsx → Shell`, `src/app/navigation.ts → navigationStore`, `src/ui/Dialog.tsx → NameDialog, ConfirmDialog`
**Tests:** `src/features/playlists/store.test.ts`, `e2e/playlists.spec.ts`

**As a** listener
**I want** to make my own playlists
**So that** I can group songs for different moods or occasions

**Acceptance Criteria:**
- [x] The user can create a playlist with a name; an empty name is not allowed.
- [x] The user can rename and delete a playlist; deleting asks for confirmation.
- [x] Deleting a playlist never deletes song files.
- [x] Playlists are stored in IndexedDB and survive a reload.
- [x] All playlists are listed on the Playlists page (opened from the navigation); the navigation itself doesn't list them.
- [x] The Playlists page shows the playlists as a grid; each card's picture is made of the album covers in the playlist.
- [x] A playlist's page shows the same picture as its card, on the same row as the "Playlist" label, name, summary and actions.

**Notes:** **Decided 2026-10-13 (default — change if needed):** two playlists can't have the same name, compared ignoring case and surrounding spaces ("Road trip" and " road TRIP" clash); renaming a playlist to a different case of its own name is fine. Names are trimmed. Playlists are sorted by name on the Playlists page, which also shows each one's song count and length. Creating a playlist from the Playlists page opens it. *Changed 2026-10-14 at the user's request:* playlists were also listed in the navigation under "Playlists"; now the user goes to the Playlists page to see them, and "Playlists" stays highlighted in the navigation while a playlist is open. *Changed 2026-10-14 at the user's request:* the Playlists page is a grid of cards (like the Albums view) instead of a list. A card's picture comes from the albums of the playlist's songs still in the library, in playlist order: with fewer than 4 different albums, the first song's album cover; with 4 or more, the covers of the first 4 different albums, in a 2×2 square. Albums without cover art show the placeholder in their spot; a playlist with no song in the library shows only the placeholder. *Changed 2026-10-14 at the user's request:* the playlist page shows that picture in its header (like an album page's cover). *Changed 2026-10-14 at the user's request:* the playlist page's "Back" button was removed, then restored.

---

### REQ-PL-002: Add, remove and reorder songs in a playlist

**Status:** Tested
**Implementation:** `src/features/playlists/store.ts → addSongs(), removeSong(), move(), addedMessage()`, `src/features/playlists/AddToPlaylistMenu.tsx → AddToPlaylistMenu, PlaylistMenuItems, NewPlaylistDialog`, `src/features/song-list/SongMenu.tsx → SongMenu`, `src/features/song-list/SongList.tsx → SongList` (selection, drag to reorder), `src/features/library/AlbumPage.tsx`, `src/features/library/ArtistPage.tsx`, `src/features/playlists/PlaylistPage.tsx → PlaylistPage`, `src/ui/toastStore.ts → showToast()`
**Tests:** `src/features/playlists/store.test.ts`, `e2e/playlists.spec.ts`

**As a** listener
**I want** to add songs to a playlist, take them out, and change their order
**So that** the playlist plays the way I want

**Acceptance Criteria:**
- [x] "Add to playlist" is available on a song, an album and a selection of several songs, and can also create a new playlist.
- [x] When a song is already in the playlist, the app says so (whether duplicates are allowed is to decide).
- [x] Songs can be removed from a playlist.
- [x] Songs can be reordered by drag and drop.
- [x] Entries are stored by song identity, so tag edits don't break them.

**Notes:** **Decided 2026-10-13 (default — change if needed):** a song appears in a playlist at most once. Adding songs skips those already in it and says so: "“Sunrise” is already in “Road trip”." for one song, "Added 2 songs to “Road trip” (1 already in it)." for several. "Add to playlist" is in every song row's "More options" menu (a + button until 2026-10-18), on album and artist pages, and on a selection in the Songs and Favorites views (turned on with the "Select" button, then a checkbox per row, shift-click for a range; "Select all" removed 2026-10-15). Songs are added at the end. Drag and drop uses `@dnd-kit/sortable` with a drag handle per row. *Changed 2026-10-31 at the user's request (users mostly use the mouse):* reordering from the keyboard was removed. *Changed 2026-10-28:* the playlist page uses the shared song list (`SongList`), so its songs can also be sorted and selected; drag handles show only while the list is in the playlist's own order (a third click on a sorted header restores it).

---

### REQ-PL-003: Play a playlist

**Status:** Tested
**Implementation:** `src/features/playlists/PlaylistPage.tsx → PlaylistPage`, `src/features/playlists/store.ts → playlistSummary()`, `src/features/player/queue.ts → queueSkippingUnavailable()`, `src/features/player/player.ts → playSkippingUnavailable()`, `src/features/song-list/availability.ts → useIsIdUnavailable()`
**Tests:** `src/features/player/queue.test.ts`, `e2e/playlists.spec.ts`

**As a** listener
**I want** to play a playlist from start to end
**So that** I can listen to my selection

**Acceptance Criteria:**
- [x] The playlist page shows its songs, song count and total duration.
- [x] "Play" puts the playlist in the queue in its order (`REQ-PLAY-002`).
- [x] Unavailable songs are marked unavailable and skipped during playback.

**Notes:** Unavailable means its folder lacks access, or the song is no longer in the library (shown by file name as "Not in your library", and can't be played). They are left out of the queue. Exception: clicking an unavailable song whose folder lacks access plays it and asks for access, as in other lists (`REQ-SRC-003`); and when nothing in the playlist is available, "Play" queues it all so the access prompt appears instead of nothing happening. The song count includes songs no longer in the library; the total duration counts the songs still in it.

---

### REQ-PL-004: Export a playlist to an m3u file

**Status:** Tested
**Implementation:** `src/features/playlists/m3u.ts → playlistToM3u(), exportFileName()`, `src/features/playlists/m3uFiles.ts → exportPlaylist()`, `src/features/playlists/PlaylistPage.tsx → PlaylistPage`
**Tests:** `src/features/playlists/m3u.test.ts`, `e2e/playlists-m3u.spec.ts`

**As a** listener
**I want** to save a playlist as an `.m3u8` file
**So that** I can keep a copy of it or open it in another music player

**Acceptance Criteria:**
- [x] The playlist page has an "Export" action. It opens the browser's save dialog with the file name `{playlist name}.m3u8`; cancelling the dialog does nothing.
- [x] The file is UTF-8 text in extended m3u format: a first line `#EXTM3U`, then for each song, in playlist order, a line `#EXTINF:{seconds},{artist} - {title}` and a line with the song's path.
- [x] The path is the song's path inside the music folder, with `/` separators (such as `Album/01 Song.mp3`), so other players find the songs when the file is saved in the root of the music folder. The save dialog starts in the music folder when the browser allows it.
- [x] Songs that are no longer in the library are still exported with their last known path; their `#EXTINF` line uses `-1` seconds and the file name as the title.
- [x] An empty playlist exports a file with only `#EXTM3U`.
- [x] A message confirms the export, or says why it failed (such as a write error).

**Notes:** Requested 2026-11-05 (tracker item "Import / export playlists (m3u)"). A web page can't know the full path of a file on disk, so the paths are relative to the music folder. **Decided 2026-11-07 (user):** the app keeps a single music folder (`REQ-SRC-007`), so every song of a playlist shares one root. Uses `showSaveFilePicker()` (Chromium, `REQ-NFR-001`). **Approved 2026-11-07 (user)** with the proposed defaults. *Implementation choices (2026-11-07, change if needed):* "Export" sits beside "Rename" and "Delete" on the playlist page. `{seconds}` is the duration rounded to whole seconds (`-1` when unknown). The "file name" of a song no longer in the library is shown without its extension, as in the playlist (`REQ-PL-003`). Characters file names can't hold (`\ / : * ? " < > |`) become `_` in the suggested name. Lines end with LF; a line break inside a tag becomes a space. The save dialog starts in the first folder of the Sources list (the only one once `REQ-SRC-007` is in place); if the browser refuses, it opens where the browser chooses. Messages: "Exported “Road trip” to Road trip.m3u8." / "Couldn't export “Road trip”: {reason}".

---

### REQ-PL-005: Import a playlist from an m3u file

**Status:** Tested
**Implementation:** `src/features/playlists/m3u.ts → decodeM3u(), m3uEntries(), entryPathParts(), createSongMatcher(), matchM3u(), playlistNameFromFile(), uniquePlaylistName(), importedMessage()`, `src/features/playlists/m3uFiles.ts → importPlaylistFile()`, `src/features/playlists/PlaylistsView.tsx → ImportPlaylistButton, PlaylistsView`
**Tests:** `src/features/playlists/m3u.test.ts`, `e2e/playlists-m3u.spec.ts`

**As a** listener
**I want** to turn an `.m3u` or `.m3u8` file into a playlist
**So that** I can reuse playlists made in another player or exported earlier (`REQ-PL-004`)

**Acceptance Criteria:**
- [x] The Playlists page has an "Import" action that opens a file picker for `.m3u` and `.m3u8` files.
- [x] Importing creates a new playlist named after the file (without its extension). If that name is taken, a number is added, such as `Road trip (2)`; existing playlists are never changed.
- [x] Each path line is matched with a song in the library; lines starting with `#` and empty lines are ignored. Paths may be relative or absolute, use `/` or `\`, start with `./`, or be `file:///` URLs with escaped characters.
- [x] An entry matches the library song whose path ends with the most of the entry's trailing path parts, with at least the file name matching (compared without case). On a tie, the song whose path comes first in alphabetical order wins.
- [x] Entries that match no song are left out. A message says how many songs were imported and how many weren't found (such as "Imported 18 of 20 songs"); when none were found, no playlist is created and the message says so.
- [x] The songs keep the file's order; a song listed more than once is added once, at its first place, since a song appears in a playlist at most once (`REQ-PL-002`).
- [x] `.m3u8` files are read as UTF-8. `.m3u` files are read as UTF-8, and as Windows-1252 when they aren't valid UTF-8.
- [x] Web URLs (`http://`, `https://`) are not supported and count as not found.
- [x] After the import, the new playlist's page opens.

**Notes:** Requested 2026-11-05 (tracker item "Import / export playlists (m3u)"). Matching by trailing path parts means the folder layout above the music folder doesn't matter, so files from other players and other computers work as long as the songs sit in the same subfolders. *Defaults:* one file per import; songs that weren't found are not listed by name; no matching by tags (title/artist) as a fallback. **Approved 2026-11-07 (user)** with the proposed defaults. *Changed 2026-11-07 during implementation, confirmed by the user the same day:* the approved text said "the same song can appear more than once, as in any playlist (`REQ-PL-002`)", but `REQ-PL-002` decided that a song appears in a playlist at most once (the playlist page and drag-to-reorder rely on it), so repeats are added once and the message says so: "Imported 4 of 5 songs into “Mix”. 1 song was listed more than once and added once." The "Imported N of M" count includes such repeats. *Implementation choices (2026-11-07, change if needed):* the picker is an `<input type="file">` (works in every browser and tests can drive it). Matching also treats composed and decomposed Unicode names (as macOS writes them) as equal; `..` parts remove the part before them; any other URL with `://` (such as `ftp://`) counts as not found too. When two music folders hold the same path, the tie goes to the smaller song ID, so the result is always the same. A file named only `.m3u` becomes "Imported playlist". Messages when nothing is created: "None of the 3 songs in “Mix.m3u” were found in your library. No playlist was created." (one song: "The song in “Mix.m3u” wasn't found…"; no path lines: "“Mix.m3u” lists no songs. No playlist was created.").

---
