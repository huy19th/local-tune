# Lyrics — Software Requirements

Prefix ID: `REQ-LYR-*`

Showing, highlighting and editing the lyrics stored in the file. Not included: fetching lyrics online, creating or
adjusting timings, writing `.lrc` files.

---

### REQ-LYR-001: Show a song's lyrics

**Status:** Tested
**Implementation:** `src/features/lyrics/source.ts → readSongLyrics(), readTagLyrics(), readSidecarLyrics(), lyricsFromNativeTags()`, `src/features/lyrics/store.ts → lyricsStore, toggleLyrics(), reloadLyrics(), startLyrics(), LYRICS_OPEN`, `src/features/lyrics/LyricsPanel.tsx → LyricsPanel, LyricsButton`, `src/features/lyrics/lyrics.css`, `src/features/player/PlayerBar.tsx`, `src/ui/icons.tsx → LyricsIcon`, `src/main.tsx`
**Tests:** `src/features/lyrics/source.test.ts`, `e2e/lyrics.spec.ts`

**As a** listener
**I want** to read the lyrics of the song that is playing
**So that** I can follow or sing along without leaving the player

**Acceptance Criteria:**
- [x] A "Lyrics" button in the player bar (and in the phone player sheet) opens and closes a lyrics panel, like the queue panel; it remembers whether it was open.
- [x] The panel shows the lyrics of the song that is playing and follows the player to the next song.
- [x] Lyrics come from the file's lyrics tag: `USLT` (mp3), `©lyr` (m4a), `LYRICS` or `UNSYNCEDLYRICS` (flac); with several, the first one.
- [x] If the tag is empty, a UTF-8 `.lrc` file with the same name in the same folder is used (`Song.mp3` → `Song.lrc`, case-insensitive).
- [x] Lyrics without timestamps are shown as plain, scrollable text.
- [x] A song without lyrics shows "No lyrics found", with a shortcut to add them (`REQ-LYR-003`).
- [x] Nothing is sent over the network.

**Notes:** Lyrics are read from the file when needed, not stored in the library index. The panel takes the queue panel's place: opening one closes the other.

---

### REQ-LYR-002: Highlight the current line of timed lyrics

**Status:** Tested
**Implementation:** `src/features/lyrics/lrc.ts → parseLyrics(), isTimed(), currentLineIndex()`, `src/features/lyrics/LyricsPanel.tsx → TimedLyrics`
**Tests:** `src/features/lyrics/lrc.test.ts`, `e2e/lyrics.spec.ts`

**As a** listener
**I want** the line being sung to be highlighted and kept in view
**So that** I can follow the song like in a streaming app

**Acceptance Criteria:**
- [x] Lyrics in LRC format (`[mm:ss.xx] line`) are shown as timed lyrics, without the timestamps.
- [x] The line being sung is highlighted in the accent color; the panel scrolls smoothly to keep it near the middle (jumps instead with reduced motion).
- [x] Clicking a line seeks the song to that line.
- [x] Scrolling the panel by hand pauses auto-scroll for a few seconds.
- [x] The highlight stays correct after seeking, pausing and at every playback speed.
- [x] Handled: several timestamps on one line, lines out of order, `[offset:]`, header tags ignored, empty lines kept.

**Notes:** Line by line only; word timings (enhanced LRC) are ignored.

---

### REQ-LYR-003: Edit a song's lyrics

**Status:** Tested
**Implementation:** `src/features/lyrics/LyricsField.tsx → LyricsField`, `src/features/lyrics/links.ts → lyricsToolLinks(), lyricsKindOf()`, `src/features/tags/TagEditor.tsx → TagEditorDialog`, `src/features/tags/tagFile.ts → readFileTags(), writeFileTags()`, `src/features/tags/form.ts → TagChanges, mismatchOf()`, `src/features/tags/editor.ts → writeAndIndex()`
**Tests:** `src/features/lyrics/source.test.ts`, `e2e/lyrics.spec.ts`

**As a** listener
**I want** to add or fix a song's lyrics, including timed lyrics I got elsewhere
**So that** they show in the player and stay with the file

**Acceptance Criteria:**
- [x] The "Edit tags" form (`REQ-TAG-001`) has a multi-line "Lyrics" field.
- [x] The user can type plain lyrics or paste LRC text; the form says whether it is timed (e.g. "Timed lyrics: 42 lines").
- [x] Saving writes the text as-is into the file's lyrics tag, safely (`REQ-TAG-002`); an empty field removes the tag.
- [x] A "Where to get timed lyrics?" link lists [LRCLIB](https://lrclib.net) and [SpotScribe](https://spotscribe.io/spotify-transcript-generator), opening in a new tab already searching for the song's artist and title (the home page if the site has no search link).
- [x] After saving, the lyrics panel shows the new lyrics without reloading the song.
- [x] Lyrics aren't part of batch editing (`REQ-TAG-004`).

**Notes:** The app never calls these sites itself (LRCLIB's API is rate limited per app); only the user's click opens them. LRCLIB opens at `lrclib.net/search/{artist title}`; SpotScribe only takes a Spotify link, so it opens its own page.

---

_`REQ-LYR-004` (large lyrics over the main area, or full screen) was replaced on 2026-12-22 by the Lyrics view of
`REQ-UI-026` (the full-screen player); the lyrics panel's Expand button opens it. Its number is not reused._
---
