# Library — Software Requirements

Prefix ID: `REQ-LIB-*`

The library is the index of all songs found in the music sources (`01-source.md`), with their metadata.

---

### REQ-LIB-001: Detect supported audio files

**Status:** Tested
**Implementation:** `src/features/library/scanner.ts → audioFormatOf(), walkAudioFiles(), scanSource()`, `src/workers/scan.worker.ts`, `src/features/library/store.ts → scanSource()`
**Tests:** `src/features/library/scanner.test.ts`, `src/features/library/store.test.ts`, `e2e/library.spec.ts`

**As a** listener
**I want** the app to find every supported audio file in my music folders
**So that** my whole collection is in the library

**Acceptance Criteria:**
- [x] Scanning covers the folder and all of its subfolders.
- [x] Files with the extensions `.mp3`, `.m4a`, `.wav` and `.flac` are added, ignoring case (e.g. `.MP3`).
- [x] All other files are ignored without error.
- [x] A file that can't be read or parsed is skipped and logged, and does not stop the scan.
- [x] Each song has a stable identity: source ID + relative path.

**Notes:** The format list comes from draft.md. Hidden folders (name starts with `.`) and Windows system folders (`$RECYCLE.BIN`, `System Volume Information`) are skipped — default chosen 2026-10-12, change if needed. A file counts as unreadable when parsing throws *or* finds no audio stream (browsers type files by extension, so a junk `.mp3` otherwise "parses").

---

### REQ-LIB-002: Read song metadata

**Status:** Tested
**Implementation:** `src/features/library/scanner.ts → readSong()`
**Tests:** `src/features/library/scanner.test.ts`, `e2e/library.spec.ts`

**As a** listener
**I want** each song to show its title, artist, album and cover art from its tags
**So that** I can browse my music by what it is, not by file name

**Acceptance Criteria:**
- [x] Reads tags from ID3v2 / ID3v1 (mp3), MP4 atoms (m4a), Vorbis comments (flac) and RIFF INFO / ID3 chunk (wav).
- [x] Fields read: title, artist, album, album artist, track number, disc number, year, genre, duration, embedded cover art.
- [x] Missing title → file name without extension; missing artist → "Unknown Artist"; missing album → "Unknown Album".
- [x] Duration is shown even when the tags have no duration field.
- [x] Non-ASCII text (e.g. Vietnamese, Japanese) displays correctly.

**Notes:** Uses `music-metadata` (`parseBlob`). Duration comes from the audio headers, not tags. Values are read and stored correctly (tested against `tests/fixtures/expected.json`); showing them is covered by the views (`REQ-LIB-004` onwards).

---

### REQ-LIB-003: Cache the library index

**Status:** Tested
**Implementation:** `src/features/library/scanner.ts → scanSource()` (batched writes, skips unchanged files, records `lastScanAt`), `src/features/library/store.ts → loadCounts(), scanUnscanned(), forgetSource()`, `src/features/sources/repo.ts → remove()`, `src/features/library/cleanup.ts → deleteSongs(), replaceSong()`
**Tests:** `src/features/library/scanner.test.ts`, `src/features/library/store.test.ts`, `src/features/sources/repo.test.ts`, `src/features/library/cleanup.test.ts`, `e2e/library.spec.ts`, `e2e/source-maintenance.spec.ts`

**As a** listener
**I want** my library to appear immediately when I open the app
**So that** I don't wait for a full scan every time

**Acceptance Criteria:**
- [x] The song index (metadata, identity, size, last-modified time) is stored in IndexedDB.
- [x] On startup, the library is shown from the cache before any rescan.
- [x] Each cover image is stored once (not once per song) to limit storage.
- [x] A folder that has never finished a scan (added before scanning existed, or the page was closed mid-scan) is scanned on startup, or as soon as its access is restored.
- [x] Removing a source removes its entries from the cache (`REQ-SRC-004`), including covers no other song uses.

**Notes:** Rescans (`REQ-SRC-005`) also delete covers that lost their last song. Until the Songs view exists (phase 3), "shown from the cache" means the per-folder song counts on the Sources page.

---

### REQ-LIB-004: Songs view

**Status:** Tested
**Implementation:** `src/features/library/SongsView.tsx → SongsView`, `src/features/song-list/SongTable.tsx → SongTable`, `src/features/library/sort.ts → sortSongs()`, `src/features/library/store.ts → loadSongs()`, `src/features/song-list/SongList.tsx → SongActions`, `src/features/song-list/SongMenu.tsx → SongMenu`, `src/ui/Menu.tsx → PopupMenu`
**Tests:** `src/features/library/sort.test.ts`, `e2e/player.spec.ts`, `e2e/favorites.spec.ts`, `e2e/playlists.spec.ts`, `e2e/tags.spec.ts`

**As a** listener
**I want** a list of all my songs
**So that** I can find and play any song

**Acceptance Criteria:**
- [x] Lists every song in the library with title, artist, album and duration; the artist shows under the title (several artists separated by ", ").
- [x] Clicking a song's artist opens the artist page (`REQ-LIB-006`); clicking its album opens the album page (`REQ-LIB-005`).
- [x] Can sort by title, album and duration (the column headers, in sentence case: "Title", "Album", and a clock icon with a "Duration" tooltip).
- [x] The song count is under the page heading (*changed 2026-12-23 by `REQ-UI-029`:* right after the title), with an outline "Select" button to its right that turns on row selection; the row checkboxes show only while selection is on ("Done" turns it off and clears the selection).
- [x] Sorted by title, A→Z, by default.
- [x] When sorted by another column, songs with the same value are sorted by title, A→Z (also when that column is reversed).
- [x] Playing a song from this list puts the list in the queue in its current order (`REQ-PLAY-002`).
- [x] The song that is playing is highlighted.
- [x] Each row offers a favorite toggle (`REQ-FAV-001`) and a "More options" button (three horizontal dots) whose menu has: Play next (`REQ-PLAY-006`), Add to queue (`REQ-PLAY-005`), Add to playlist (`REQ-PL-002`; turns the menu into the playlist menu) and Edit tags (`REQ-TAG-001`).
- [x] When there are no sources, the view asks the user to add a folder.

**Notes:** Must stay smooth with large libraries — see `REQ-NFR-003`; the list is virtualised (`@tanstack/react-virtual`). Favorite and add to playlist are on every row since phase 5 (shown on hover, a favorite heart always), plus row selection for adding several songs to a playlist; edit tags (a pencil button) joined them in phase 7 (2026-10-18), widening the actions column from 76px to 108px. Play with the row's play button or a double-click. *Changed 2026-12-23 by `REQ-LIB-013` / `REQ-LIB-014`:* the play button is on the cover, and one click on a row plays it. Ties sort by title (A→Z), then artist, album, disc, track (decided 2026-10-14; was artist, album, disc, track — so sorting by artist or album no longer keeps albums in track order; the Albums view does that). The same tie-break applies to Favorites' title/artist/album sorts. *Changed 2026-10-15 at the user's request:* the Artist and Added columns, the "Select all" checkbox and the checkboxes shown on hover were removed; the artist moved under the title, the song count under the heading, and selection is turned on with a "Select" button. A song stores `artists` when its tags name several (`music-metadata` `common.artists`, which `common.artist` joins with " & "); songs scanned before this keep showing `artist` until rescanned with a changed file. Sorting by artist and date added remains in `sortSongs()` but has no column. Same day: 45px covers, 22px checkboxes, a green tick on the "Select" button, and the list's scrollbar at the right edge of the page on the page background. *Changed 2026-10-18 at the user's request:* the add-to-playlist and edit-tags buttons were replaced by a "More options" menu (also on the Favorites, album and artist pages, which share the row actions; the playlist page keeps its own remove button), narrowing the actions column back to 76px; its button stays visible while its menu is open. *Changed 2026-10-28:* the list is the shared `SongList` component, used by every page with a song list (see `REQ-LIB-005`). *Changed 2026-10-31 at the user's request (users mostly use the mouse):* the "More options" menu no longer takes focus, so focus stays on its button, and its items are chosen with the mouse or by touch only. Tab closes the menu and moves on to the element after its button; `Escape` closes the menu and returns focus to its button.

---

### REQ-LIB-005: Albums view

**Status:** Tested
**Implementation:** `src/features/library/grouping.ts → groupAlbums()`, `src/features/library/store.ts → useAlbums(), useAlbumByKey()`, `src/features/library/AlbumsView.tsx → AlbumsView, AlbumCard`, `src/ui/CardGrid.tsx → CardGrid, Card`, `src/features/library/AlbumPage.tsx → AlbumPage`, `src/features/song-list/SongList.tsx → SongList`, `src/app/navigation.ts → navigationStore`
**Tests:** `src/features/library/grouping.test.ts`, `e2e/albums-artists.spec.ts`

**As a** listener
**I want** to browse my music by album
**So that** I can listen to whole albums

**Acceptance Criteria:**
- [x] Shows a grid of albums with cover art, album name and album artist.
- [x] Songs are grouped into an album by album name + album artist (artist when album artist is missing), so two different albums with the same name don't merge.
- [x] Albums without cover art show a placeholder.
- [x] Opening an album shows its songs ordered by disc number, then track number.
- [x] Under the album name, the album page has icon buttons: Play / Pause, Add to playlist (`REQ-PL-002`) and Add to queue (`REQ-PLAY-005`).
- [x] The Play button shows a play icon unless one of the album's songs is playing, when it shows a pause icon and pauses it; with one of the album's songs paused, it resumes that song instead of restarting the album.

**Notes:** Names are compared ignoring case and surrounding spaces. Albums sort by name, then artist, with "Unknown Album" last. A missing disc number counts as disc 1; a missing track number sorts first. The album's cover and year come from the first song (in disc + track order) that has them. The album page lists its songs in the same table form as the Songs view (`REQ-LIB-004`) with track number, title, track artist, disc (only on multi-disc albums) and time; the artist name opens the artist page (`REQ-LIB-006`). The grid is virtualised by row (`REQ-NFR-003`). *Changed 2026-10-14 at the user's request:* the album page's "Play album" and "Add to playlist" text buttons became icon buttons, with a pause state and an "Add to queue" button. *Changed 2026-10-28 at the user's request:* every song list (Songs, Favorites, album, artist and playlist pages) is one component, `SongList`, in the Songs view's form: cover, title with the artists under it (linked), per-page columns (album pages: disc on multi-disc albums; artist and playlist pages: album), clock-icon duration, column headers no longer upper-cased. Sorting by the headers and selection ("Select") work on every page; on detail pages the "Select" button and the selection toolbar sit with the page's action buttons. Album, artist and playlist pages start in their own order, and a third click on a header goes back to it. The album page keeps its track numbers.

---

### REQ-LIB-006: Artists view

**Status:** Tested
**Implementation:** `src/features/library/grouping.ts → groupArtists()`, `src/features/library/store.ts → useArtists()`, `src/features/library/ArtistsView.tsx → ArtistsView`, `src/ui/CardGrid.tsx → CardGrid, Card`, `src/features/library/ArtistPage.tsx → ArtistPage`, `src/features/song-list/SongList.tsx → SongList`
**Tests:** `src/features/library/grouping.test.ts`, `e2e/albums-artists.spec.ts`

**As a** listener
**I want** to browse my music by artist
**So that** I can find everything by an artist I like

**Acceptance Criteria:**
- [x] Shows all artists alphabetically in a grid, each with a cover, name, and album and song counts.
- [x] Opening an artist shows their albums and songs.
- [x] The artist page has a "Play all" action.

**Notes:** Defaults chosen 2026-10-13 for the open questions, revised 2026-10-14 — change if needed:
- **Artist vs album artist:** a song belongs only to the artist in its *artist* tag; the *album artist* tag is ignored here (it still groups albums, `REQ-LIB-005`). A compilation tagged "Various Artists" shows under each track artist with only their songs, and there is no "Various Artists" entry; a band's album with a guest track ("Band feat. X") shows under the band without that track. *Revised 2026-10-14:* counting the album artist too listed one artist twice when the two tags spell the name differently (e.g. artist "지다", album artist "JIDA"). The album page shows the album artist as a link only when an artist of that name exists.
- **Several artists in one tag** ("A feat. B", "A; B", "A & B"): not split — the tag is one artist. Splitting would break names like "AC/DC" or "Simon & Garfunkel"; can be revisited later. *Changed 2026-12-23 by `REQ-LIB-011`:* "A; B" and tags with several values are split; the others still are not.

Counts are the albums and songs the artist appears on by this rule. Names are compared ignoring case and surrounding spaces; "Unknown Artist" sorts last. The artist page lists albums oldest first (undated last); "Play all" plays the artist's songs album by album, in disc + track order. *Changed 2026-10-14 at the user's request:* the artists were a list of rows; now they are a grid like the Albums view, each card with a round cover (the first of the artist's albums that has cover art) above the name and counts. The artist grid is virtualised by row (`REQ-NFR-003`); the artist page's song list is not — to check with the large-library benchmark in phase 8.

---

### REQ-LIB-007: Library search

**Status:** Tested
**Implementation:** `src/features/search/match.ts → filterBySearch(), normalize(), songFields, albumFields, artistFields, playlistFields`, `src/features/search/store.ts → searchStore, setSearchText(), clearSearch(), useSearchResults()`, `src/features/search/SearchBar.tsx → SearchBar`, `src/features/search/NoResults.tsx → NoResults`, `src/app/Shell.tsx → Shell`, `src/features/library/SongsView.tsx → SongsView`, `src/features/library/AlbumsView.tsx → AlbumsView`, `src/features/library/ArtistsView.tsx → ArtistsView`, `src/features/favorites/FavoritesView.tsx → FavoritesView`, `src/features/playlists/PlaylistsView.tsx → PlaylistsView`, `src/features/song-list/SongTable.tsx → SongTable`, `src/ui/CardGrid.tsx → CardGrid`
**Tests:** `src/features/search/match.test.ts`, `src/features/search/store.test.ts`, `e2e/search.spec.ts`

**As a** listener
**I want** a search bar at the top of the screen that filters the view I'm on as I type
**So that** I can find a song, album or artist in a large library without scrolling

**Acceptance Criteria:**
- [x] A search bar sits at the top of the main area, above the page content, on the Songs, Albums, Artists, Favorites and Playlists views and their album / artist / playlist pages. It is not shown on the Sources page or the welcome screen (`REQ-SRC-006`). It stays in place when the page scrolls.
- [x] The field has a search icon, the accessible name "Search", and a placeholder naming what the current view searches ("Search songs", "Search albums", "Search artists", "Search favorites", "Search playlists").
- [x] Typing filters the current view's list in place, at most ~150 ms after the last keystroke, with no "Search" button. An empty field shows the full list.
- [x] What is searched depends on the view:
  - **Songs:** title, contributing artist (the *artist* tag), album artist.
  - **Albums:** album title.
  - **Artists:** contributing artist name (the artists listed in the view, `REQ-LIB-006`).
  - **Favorites:** the same as Songs.
  - **Playlists:** playlist name.
- [x] Matching ignores case, accents/diacritics (e.g. "beyonce" finds "Beyoncé") and surrounding spaces. Every word of the query must match one of the view's fields, in any order ("adele hello" finds "Hello" by Adele in Songs).
- [x] The search text is **kept when switching sidebar views**; the new view is filtered with the same text, using its own fields. After a reload the search starts empty.
- [x] The filtered list keeps the view's current sort, columns, selection and row actions (`REQ-LIB-004`, `REQ-FAV-002`). Playing a song from a filtered list queues the filtered songs in the shown order (`REQ-PLAY-002`).
- [x] When nothing matches, the view shows "No results for "<query>"" with a button to clear the search, instead of its empty-library state.
- [x] On album, artist and playlist pages the bar shows the current text but does not filter the page; typing in it returns to the parent view (Albums, Artists, Playlists) filtered by the new text.
- [x] A clear (×) button and `Escape` empty the field; focus stays in the field. `Escape` on an empty field does nothing.
- [x] Songs whose folder lacks access still match and are marked as elsewhere (`REQ-SRC-003`).
- [x] Search runs locally on the cached index (`REQ-LIB-003`, `REQ-NFR-002`) with no visible typing lag on a 20,000-song library (`REQ-NFR-003`).

**Notes:** Requested 2026-10-15 ("music search bar on top of the screen"). **Revised 2026-10-15 (user):** the
search filters the current view instead of opening a global results page; the text is kept when switching
sidebar views; fields per view as listed (Songs and Favorites: title, contributing artist, album artist — not the
album name; Albums: album title; Artists: contributing artist). **Approved 2026-10-15 (user)** with these defaults:
- **Sources page:** no search bar — it lists only a handful of folders, and the search text wouldn't mean anything
  there. The text is kept and applies again when the user goes back to a library view.
- **Playlists view:** searches playlist names (not the songs inside them).
- **Album / artist / playlist pages:** the bar doesn't filter the page's own songs (see criteria).
- **Reload:** the search starts empty after a reload.
- **No keyboard shortcut** focuses the field. *Changed 2026-10-15 at the user's request:* `Ctrl+K` / `Cmd+K` and `/` were removed. *Changed 2026-10-31 at the user's request:* `Escape` no longer moves focus out of an empty field.

The bar sits level with the sidebar's brand, so page headings line up with the first sidebar item. "No results"
keeps the view's heading, with a count of 0. Changing the search starts a list or grid at the top; going back from
an album / artist / playlist page with the same search restores the grid's scroll position. The selection in a
song list keeps songs the search hides, and they come back with them. Measured 2026-10-15: filtering 20,000 songs
takes ~6 ms per keystroke (~37 ms the first time, while the normalised text is cached) — no lag; the full
large-library benchmark is phase 8 (`REQ-NFR-003`).

---

### REQ-LIB-008: Select songs with Ctrl and Shift

**Status:** Tested
**Implementation:** `src/features/song-list/SongList.tsx → SongList (onRowClick, Escape handler), SongRow`
**Tests:** `e2e/selection.spec.ts`

**As a** listener
**I want** to select songs by Ctrl-clicking and Shift-clicking rows, as in a file manager
**So that** I can pick several songs quickly without turning on selection first

**Acceptance Criteria:**
- [x] `Ctrl+click` (`Cmd+click` on macOS) on a row selects or unselects that song and turns selection on (checkboxes
      and the selection toolbar appear, as with the "Select" button of `REQ-LIB-004`).
- [x] `Shift+click` selects every song between the last clicked row and this one, in the list's current order.
- [x] While selection is on, a plain click on a row (not on a link or button) selects or unselects it, like its
      checkbox.
- [x] `Escape`, "Done" or "Clear selection" end selection as today.
- [x] Clicks on a row's links (artist, album) and buttons (play, favorite, More options) keep their own action.
- [x] Double-clicking a row still plays it.
- [x] Works on every song list (`SongList`). On phones selection stays with the "Select" button only.

**Notes:** Proposed 2026-12-14 from the Spotify comparison. Keeps the 2026-10-15 decision (`REQ-LIB-004`): checkboxes
show only while selection is on. *Open:* should a plain click select a row even when selection is off, as on Spotify?
Not by default: a single click would then show the checkboxes and the toolbar every time. **Approved 2026-12-14 (user)** with the proposed defaults.
*Implemented 2026-12-16:* `Escape` ending selection is new (it did not exist before); a menu, popup, open dialog or text field takes `Escape` first. Shift+click with no earlier click selects just that row. Clicks on links, buttons, inputs and labels inside a row are left alone.

---

### REQ-LIB-009: Right-click menu on songs and albums

**Status:** Tested
**Implementation:** `src/ui/contextMenu.ts → contextMenuPoint()`, `src/ui/Menu.tsx → PopupMenu (at)`, `src/features/song-list/ActionMenu.tsx → ActionMenu`, `src/features/song-list/songActions.tsx → songActions()`, `src/features/song-list/SongList.tsx → SongList, SongRow`, `src/features/song-list/SongMenu.tsx → SongMenu`, `src/features/library/AlbumsView.tsx → AlbumCard`, `src/ui/CardGrid.tsx → Card`, `src/features/player/PlayerBar.tsx → QueueEntry`, `src/ui/styles.css → .menu-open`
**Tests:** `e2e/context-menu.spec.ts`

**As a** listener
**I want** to right-click a song or an album to get its menu
**So that** I don't have to aim at the small "More options" button, which shows only on hover

**Acceptance Criteria:**
- [x] Right-clicking anywhere on a song row (every `SongList`) opens the same menu as its "More options" button
      (`REQ-LIB-004`): Play next, Add to queue, Add to playlist, Edit tags. The menu opens at the pointer.
- [x] Right-clicking a row that is part of a selection of several songs opens the selection's menu: Play next, Add
      to queue, Add to playlist and Edit tags (`REQ-TAG-004`) for all the selected songs. Right-clicking a row outside
      the selection opens that row's menu and leaves the selection as it is.
- [x] Right-clicking an album card (`REQ-LIB-005`) opens a menu with Play, Play next, Add to queue and Add to playlist
      for the album's songs in disc + track order.
- [x] Right-clicking a song in the queue panel opens a menu with Play next, Remove from queue (`REQ-PLAY-008`) and
      Add to playlist.
- [x] While the menu is open, its row or card keeps its hover look.
- [x] The menu behaves like today's "More options" menu: chosen with the mouse, closed with `Escape`, a click
      outside or `Tab`; it stays inside the window.
- [x] Desktop only: on phones and touch screens a long press does nothing new (the "More options" button stays).
- [x] Elsewhere (empty space, text fields, the player bar), the browser's own right-click menu stays.
- [x] The "More options" button stays on every row.

**Notes:** Requested by the user on 2026-12-14 after the Spotify comparison. *Cost:* on rows and cards the browser's
own menu (copy, inspect) is replaced. No keyboard-shortcut hints in the menu: the app has no shortcuts for these
actions.
*Implemented 2026-12-16:* the "More options" menu and the right-click menus share `ActionMenu`. The menu opens with its top-left corner at the pointer, flipped left or up where the window has no room. In the queue, "Play next" moves the entry right after the current song (disabled on the current song). Album cards also get the menu on artist pages, which reuse `AlbumCard`. Phone-sized windows and touch or pen long presses keep the browser's behavior.

---

### REQ-LIB-010: Selection toolbar

**Status:** Tested
**Implementation:** `src/features/song-list/SongList.tsx → SongList (selectionControls)`, `src/features/playlists/AddToPlaylistMenu.tsx → AddToPlaylistMenu`, `src/ui/styles.css → .selection-bar, .selection-count, .select-button, .text-button`
**Tests:** `e2e/selection.spec.ts`, `e2e/tags.spec.ts`, `e2e/list-scroll.spec.ts`

**As a** listener
**I want** the selection's actions to show as soon as I turn selection on, with icons
**So that** I can see what I can do with the selected songs before I pick them

**Acceptance Criteria:**
- [x] As soon as selection is on ("Select", or Ctrl / Shift+click, `REQ-LIB-008`), the toolbar shows the number
      selected ("0 selected") and every action: Add to playlist, Edit tags and Clear selection.
- [x] With no song selected, the actions are disabled (Clear included).
- [x] Edit tags works from one selected song (it opens the one-song editor, `REQ-TAG-001`).
- [x] Each action is a button with its icon (16px) before its label, the same height as the "Select" / "Done"
      button. In narrow windows the labels are hidden and the icons keep the names as tooltips and accessible names.
- [x] The same toolbar on every song list (`SongList`: Songs, Favorites, album, artist and playlist pages).

**Notes:** Proposed and **approved 2026-12-21 (user)**: of the two rules offered ("a": show every action at once,
disabled until a song is selected; "b": show them only once a song is selected), "a" was picked, so the actions are
discoverable and the toolbar doesn't shift when the first song is picked; from "b" it keeps Edit tags for one song.
Changes `REQ-TAG-004` ("Edit tags" from 2 songs).
*Implemented 2026-12-22:* "Select" / "Done" is a text button too, filled while selection is on. Labels hide at 900px and narrower.

---

### REQ-LIB-011: Several artists in one tag

**Status:** Tested
**Implementation:** `src/features/library/grouping.ts → splitArtists(), songArtists(), groupArtists()`, `src/features/library/ArtistLinks.tsx → ArtistLinks`, `src/features/song-list/SongList.tsx → SongRow`, `src/features/full-player/FullPlayer.tsx → SongNames`, `src/features/library/AlbumPage.tsx → AlbumPage`
**Tests:** `src/features/library/grouping.test.ts`, `e2e/album-card.spec.ts`

**As a** listener
**I want** a song tagged "A; B" to show under artist A and under artist B
**So that** each artist's page has all of their songs

**Acceptance Criteria:**
- [x] A song's artists are the values of its artist tag (several values in ID3v2.4 / Vorbis comments, as already
      read into `artists`), each split at ";" and trimmed; empty parts and repeats (ignoring case) are dropped.
- [x] The Artists view lists each of them as its own artist, with the song counted under each (`REQ-LIB-006`).
- [x] Song rows, the full-screen player and the album page show the artists one by one, separated by ", ", and each
      name opens its own artist page.
- [x] An album artist written "A; B" is split the same way where it is shown (album page, album card).
- [x] Nothing else is split: "&", ",", "/", "feat." stay part of the name ("Simon & Garfunkel", "AC/DC").
- [x] Songs scanned before this change are split too, without a rescan.

**Notes:** Requested 2026-12-23 (user, `task.md`). Findings: ";" is in no tag standard (ID3v2.4 separates values
with a null character, ID3v2.3 with "/" which `music-metadata` already splits, Vorbis comments repeat the field), but
it is what Windows Explorer shows and accepts between several artists, and one of Jellyfin's default artist
separators. **Decided 2026-12-23 (user):** split at ";" only. Changes `REQ-LIB-006` ("A; B" was one artist). Search
(`REQ-LIB-007`) keeps matching the tag as written.

---

### REQ-LIB-012: Album card with year, artist link and Play

**Status:** Tested
**Implementation:** `src/features/library/AlbumsView.tsx → AlbumCard`, `src/features/library/albumPlayback.ts → useAlbumPlayback(), playFromAlbum()`, `src/ui/CardGrid.tsx → Card (coverAction)`, `src/ui/styles.css → .card-play`
**Tests:** `e2e/album-card.spec.ts`, `e2e/albums-artists.spec.ts`

**As a** listener
**I want** an album card to show its year and artist, open the artist from it, and play the album from it
**So that** I can start an album without opening its page

**Acceptance Criteria:**
- [x] The card's second line is "year • artist" (only the artist when the year is unknown). The artist is the album
      artist (`REQ-LIB-005`), split as in `REQ-LIB-011`.
- [x] An artist name with an artist page looks and hovers like the artist links in song rows, and opens that page;
      a name without one (e.g. "Various Artists") is plain text. Clicking it doesn't open the album.
- [x] Hovering the card (or focusing inside it) shows a round Play button at the bottom right of the cover. It plays
      the album from its first song, in disc + track order.
- [x] While the album is playing (`REQ-PLAY-017`) the button shows Pause and stays visible without hovering; it
      pauses, and Play then resumes the same song.
- [x] The Play button and the artist links are reachable with the keyboard and have an `aria-label` and a `title`.

**Notes:** Requested 2026-12-23 (user, `task.md`). On touch screens (no hover) the Play button shows only while the
album plays. Artist cards and the albums on an artist page are cards too and get `REQ-UI-030`; the albums on an
artist page show the year, and "• artist" only when the album is credited to someone else.

---

### REQ-LIB-013: Play button on a song's cover

**Status:** Tested
**Implementation:** `src/features/song-list/SongList.tsx → SongRow, PlayButton, SongList (hasLead)`, `src/ui/styles.css → .song-cover`, `src/ui/mobile.css`
**Tests:** `e2e/song-rows.spec.ts`, `e2e/mobile.spec.ts`, `e2e/highlight.spec.ts`

**As a** listener
**I want** a song row's Play button to sit on its cover
**So that** the row is quieter and the button is where I look

**Acceptance Criteria:**
- [x] Hovering a song row (or focusing it with the keyboard) shows a Play icon over its cover, on a dark scrim, in
      every song list (Songs, Favorites, album, artist and playlist pages). There is no play column left of the cover.
- [x] The playing song shows the equalizer over its cover, and Pause on hover; a paused current song resumes from
      it. A song whose folder needs access shows a lock over its cover at all times.
- [x] The column left of the cover stays, so the list keeps its room on the left and turning selection on moves
      nothing: it shows the track number on album pages, the checkbox while selecting (`REQ-LIB-008`), and is empty
      otherwise. *Changed 2026-12-23 (user review):* it was there only when needed, so rows sat close to the left
      edge and shifted when selection was turned on. On phones it still shows only while selecting, for room.
- [x] The button keeps its name ("Play {title}", "Pause {title}") and stays reachable with the keyboard.

**Notes:** Requested 2026-12-23 (user, `task.md`). Same look as the queue panel's covers (`REQ-PLAY-016`). On
phones, which can't hover, the cover shows only the equalizer or the lock; a tap on the row plays (`REQ-LIB-014`).
*Implemented 2026-12-23:* a cover without art hides its note icon while the button shows, so the icons don't overlap
(the queue panel's covers too).

---

### REQ-LIB-014: One click plays a song

**Status:** Tested
**Implementation:** `src/features/song-list/SongList.tsx → SongList (onRowClick, playRow), SongRow`, `src/ui/mobile.css`
**Tests:** `e2e/song-rows.spec.ts`, `e2e/selection.spec.ts`, `e2e/mobile.spec.ts`

**As a** listener
**I want** one click on a song row to play it
**So that** I don't have to double-click

**Acceptance Criteria:**
- [x] A click on a song row plays it, the same as its Play button (`REQ-LIB-013`): the list becomes the queue
      (`REQ-PLAY-002`). A click on the playing song pauses it, and on the paused current song resumes it.
- [x] A double-click plays the song once (it doesn't pause it again).
- [x] Clicks on the row's buttons and links (artist, album, favorite, More options, checkbox, drag handle) do only
      their own action.
- [x] Ctrl/⌘+click and Shift+click still select (`REQ-LIB-008`); while selecting, a click selects instead of playing.
- [x] A song no longer in the library doesn't play.

**Notes:** Requested 2026-12-23 (user, `task.md`). Phones already played on one tap (an invisible button over the
row); now every screen uses the row's click. Changes `REQ-LIB-004` (play with a double-click).
*Implemented 2026-12-23:* while selecting, a double-click still plays (its two clicks select and unselect). On
phones the artist names in a row are not links, as before: a tap anywhere but the row's buttons plays it.

---
