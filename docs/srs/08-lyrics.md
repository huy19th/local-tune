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

### REQ-LYR-004: Large lyrics view

**Status:** Tested
**Implementation:** `src/features/lyrics/LyricsStage.tsx → LyricsStage`, `src/features/lyrics/LyricsPanel.tsx → LyricsPanel (Expand), LyricsContent, TimedLyrics (large)`, `src/features/lyrics/store.ts → expanded, setLyricsExpanded()`, `src/features/lyrics/lyrics.css → .lyrics-stage`, `src/app/Shell.tsx → Shell (inert main)`, `src/ui/icons.tsx → ExpandIcon, ShrinkIcon`
**Tests:** `e2e/lyrics-large.spec.ts`

**As a** listener
**I want** to show the lyrics large, in the middle of the window or full screen
**So that** I can read and sing along from a distance

**Acceptance Criteria:**
- [x] The lyrics panel (`REQ-LYR-001`) has an "Expand" button that shows the lyrics in the main area instead of the
      current page; a "Full screen" button there uses the whole screen. `Escape` or the close button goes back to
      the page the user was on, at the same scroll position.
- [x] Large type (about 32px on desktop, bold), comfortable line spacing, left-aligned.
- [x] Timed lyrics (`REQ-LYR-002`): the current line in the main text color, the others muted; the current line
      stays at about 40% of the height and scrolls smoothly (no animation with reduced motion).
- [x] Every line keeps ≥ 4.5:1 against the background, in both themes and with the cover-art accent.
- [x] The background uses the theme's surface color, tinted with the accent when "Accent from cover art" is on
      (`REQ-UI-007`).
- [x] It follows the player to the next song; a song without lyrics shows "No lyrics found" as in the panel.
- [x] The player bar stays visible in the expanded view (not in full screen).

**Notes:** Proposed 2026-12-14 from the Spotify comparison (lyrics 48px bold over the cover's color). *Open:* click a
timed line to seek to it? Not by default. **Approved 2026-12-14 (user)** with the proposed defaults.
*Implemented 2026-12-16:* the large view lies over the main area, and the page stays mounted under it (made `inert`), so going back keeps its scroll position. The lyrics panel hides while the large view is shown and comes back with it. When "Accent from cover art" is on, the tint is the cover's color made readable for the main and muted text (`headerTint()`, as for `REQ-UI-019`), not a mix with the accent: a mix could not keep 4.5:1 for the muted lines in the light theme. Lines are not clickable here (the default). The Expand button is not shown on phones, where the panel already fills the screen. Escape in full screen first leaves full screen (the browser handles it).

---
