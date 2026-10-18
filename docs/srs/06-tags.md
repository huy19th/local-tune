# Tag Editor — Software Requirements

Prefix ID: `REQ-TAG-*`

---

### REQ-TAG-001: Edit a song's tags

**Status:** Tested
**Implementation:** `src/features/tags/TagEditor.tsx → TagEditor`, `src/features/tags/editor.ts → openTagEditor(), loadSongTags(), saveSongTags(), tagEditorStore`, `src/features/tags/form.ts → valuesOf(), problemsOf(), changesOf(), withChanges()`, `src/features/tags/tagFile.ts → readFileTags()`, `src/platform/permissions.ts → ensureWriteAccess()`, `src/features/library/store.ts → updateSong()`, `src/features/player/store.ts → reloadSong()`, `src/features/library/SongMenu.tsx → SongMenu`, `src/app/Shell.tsx → Shell`
**Tests:** `src/features/tags/form.test.ts`, `src/features/library/store.test.ts`, `src/features/player/store.test.ts`, `e2e/tags.spec.ts`

**As a** listener
**I want** to fix a song's title, artist, album and other tags
**So that** my library is organised correctly

**Acceptance Criteria:**
- [x] An "Edit tags" form opens from a song and shows the current title, artist, album, album artist, track number, disc number, year and genre.
- [x] Saving writes the new tags into the audio file on disk (`REQ-TAG-002`).
- [x] Before the first write to a folder, the app asks for `readwrite` permission on it; if refused, nothing is written and the user is told why.
- [x] After saving, the library, album/artist grouping and player bar update without a full rescan.
- [x] Cancel discards changes; invalid values (e.g. a non-numeric track number) are rejected with a message.
- [x] The song stays in favorites and playlists after editing.

**Notes:** Cover art editing and batch editing are ideas in the Feature Tracker, not part of this requirement.
"Edit tags" is in the "More options" menu of every song row (Songs, Favorites, album and artist pages; a pencil
button until 2026-10-18); a folder without read access is asked for first. The form reads the tags from the file itself (not the index, which
fills in "Unknown Artist" and file-name titles). A tag with several values shows them joined with "; ". Track, disc and
year take a whole number (track 1–9999, disc 1–999, year 1–9999) or nothing. Only the fields the user changed are
written; an emptied field removes its tag. A new track or disc number keeps the stored total ("3/12" → "5/12").
After saving, the file is read again with the scanner's own reader and its index entry replaced (same ID and date added,
new size and date, so a rescan skips it); if the song is playing, the player reopens the file at the same position.
A scan running at the same moment could still write the file's old tags back to the index — not handled.

---

### REQ-TAG-002: Safe write-back of tags

**Status:** Tested
**Implementation:** `src/features/tags/tagFile.ts → writeFileTags()`, `src/features/tags/form.ts → withChanges(), mismatchOf(), EDITABLE_FORMATS`, `src/platform/fs.ts → getFileHandleAt()`, `src/features/tags/TagEditor.tsx → TagEditor`
**Tests:** `src/features/tags/form.test.ts`, `e2e/tags.spec.ts`, `e2e/spike-tag-write.spec.ts`

**As a** listener
**I want** tag editing to never damage my music files
**So that** I don't lose any of my collection

**Acceptance Criteria:**
- [x] Tags are written in the file's own format: ID3v2 (mp3), MP4 atoms (m4a), Vorbis comments (flac).
- [x] Audio data is unchanged: after saving, the song still plays and has the same duration.
- [x] Tags the form doesn't show (e.g. lyrics, comments, cover art, ReplayGain) are kept.
- [x] Writing uses `createWritable()`, which writes to a temporary file and only replaces the original on `close()`, so a failed or interrupted write leaves the original file intact.
- [x] For formats where editing isn't supported, the form is read-only and explains why.

**Notes:** **WAV: default chosen 2026-10-18 (open question 2, change if needed) — read-only.** taglib also rewrites the
RIFF INFO chunk, garbling non-Latin text for apps that read only that chunk (spike S2); allowing WAV is one line in
`EDITABLE_FORMATS`. Before anything is written, the new file is built in memory and checked: still audio, same
duration (±0.05 s), and every changed tag reads back as written with `music-metadata`; otherwise nothing is written
and the user sees why. The file's tags are edited as taglib's property map and written back whole: a removed tag is
left out of the map, because `applyTags()` writes an empty value or a 0 as an empty frame or "0" (found while testing).
mp3 files are saved as ID3v2.4 with an ID3v1 tag (spike S2). The E2E tests compare tags with `music-metadata` and the
audio packets' MD5 with ffmpeg, for mp3, m4a and flac. Writer: `taglib-wasm`, chosen in spike S2 — results and per-format quirks in `docs/implementation-plan.md` §8; the spike test `e2e/spike-tag-write.spec.ts` is the starting point for this requirement's tests.

---
