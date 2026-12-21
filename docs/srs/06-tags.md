# Tag Editor — Software Requirements

Prefix ID: `REQ-TAG-*`

---

### REQ-TAG-001: Edit a song's tags

**Status:** Tested
**Implementation:** `src/features/tags/TagEditor.tsx → TagEditor`, `src/features/tags/editor.ts → openTagEditor(), loadSongTags(), saveSongTags(), tagEditorStore`, `src/features/tags/form.ts → valuesOf(), problemsOf(), changesOf(), withChanges()`, `src/features/tags/tagFile.ts → readFileTags()`, `src/platform/permissions.ts → ensureWriteAccess()`, `src/features/library/store.ts → updateSong()`, `src/features/player/store.ts → reloadSong()`, `src/features/song-list/SongMenu.tsx → SongMenu`, `src/app/Shell.tsx → Shell`, `src/ui/Dialog.tsx → Dialog`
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

**Notes:** Cover art is edited in the same form (`REQ-TAG-003`); batch editing is `REQ-TAG-004`.
"Edit tags" is in the "More options" menu of every song row (Songs, Favorites, album and artist pages; a pencil
button until 2026-10-18); a folder without read access is asked for first. The form reads the tags from the file itself (not the index, which
fills in "Unknown Artist" and file-name titles). A tag with several values shows them joined with "; ". Track, disc and
year take a whole number (track 1–9999, disc 1–999, year 1–9999) or nothing. Only the fields the user changed are
written; an emptied field removes its tag. A new track or disc number keeps the stored total ("3/12" → "5/12").
After saving, the file is read again with the scanner's own reader and its index entry replaced (same ID and date added,
new size and date, so a rescan skips it); if the song is playing, the player reopens the file at the same position.
A scan running at the same moment could still write the file's old tags back to the index — not handled. *Changed 2026-10-18 at the user's request:* the Title field is no longer focused when the form opens; artist + album and album artist + genre share a row (genre moved up, before track/disc/year); the page behind the form is blurred. Same day: a × button in the corner and a click outside the form also close it without saving (a press that starts inside, e.g. selecting text, doesn't count).

---

### REQ-TAG-002: Safe write-back of tags

**Status:** Tested
**Implementation:** `src/features/tags/tagFile.ts → writeFileTags()`, `src/features/tags/form.ts → withChanges(), mismatchOf(), EDITABLE_FORMATS`, `src/platform/fs.ts → getFileHandleAt()`, `src/features/tags/TagEditor.tsx → TagEditor`, `src/features/tags/editor.ts → writeAndIndex()`, `src/features/player/store.ts → releaseSong(), reloadSong()`
**Tests:** `src/features/tags/form.test.ts`, `src/features/player/store.test.ts`, `e2e/tags.spec.ts`, `e2e/spike-tag-write.spec.ts`, `e2e/lyrics.spec.ts`

**As a** listener
**I want** tag editing to never damage my music files
**So that** I don't lose any of my collection

**Acceptance Criteria:**
- [x] Tags are written in the file's own format: ID3v2 (mp3), MP4 atoms (m4a), Vorbis comments (flac).
- [x] Audio data is unchanged: after saving, the song still plays and has the same duration.
- [x] Tags the form doesn't show (e.g. lyrics, comments, cover art, ReplayGain) are kept.
- [x] The song that is playing can be edited: the player lets go of its file just for the write, then carries on from the same position (or stays paused).
- [x] Writing uses `createWritable()`, which writes to a temporary file and only replaces the original on `close()`, so a failed or interrupted write leaves the original file intact.
- [x] For formats where editing isn't supported, the form is read-only and explains why.

**Notes:** **WAV: default chosen 2026-10-18 (open question 2, change if needed) — read-only.** taglib also rewrites the
RIFF INFO chunk, garbling non-Latin text for apps that read only that chunk (spike S2); allowing WAV is one line in
`EDITABLE_FORMATS`. Before anything is written, the new file is built in memory and checked: still audio, same
duration (±0.05 s), and every changed tag reads back as written with `music-metadata`; otherwise nothing is written
and the user sees why. The file's tags are edited as taglib's property map and written back whole: a removed tag is
left out of the map, because `applyTags()` writes an empty value or a 0 as an empty frame or "0" (found while testing).
mp3 files are saved as ID3v2.4 with an ID3v1 tag (spike S2). The E2E tests compare tags with `music-metadata` and the
audio packets' MD5 with ffmpeg, for mp3, m4a and flac. Writer: `taglib-wasm`, chosen in spike S2 — results and per-format quirks in `docs/implementation-plan.md` §8; the spike test `e2e/spike-tag-write.spec.ts` is the starting point for this requirement's tests. *Fixed 2026-11-30:* saving the song that was playing failed on Windows ("…the state had changed since it was read from disk"), as a file in use can't be replaced; the player now lets go of it during the write (`releaseSong()`).

---

### REQ-TAG-003: Edit a song's cover art

**Status:** Tested
**Implementation:** `src/features/tags/cover.ts → coverIndexOf(), imageTypeOf(), coverProblemOf(), withCover(), coverMismatch()`, `src/features/tags/tagFile.ts → readFileTags(), writeFileTags()`, `src/features/tags/editor.ts → saveSongTags()`, `src/features/tags/coverInput.ts → coverImageOf()`, `src/features/tags/CoverField.tsx → CoverField`, `src/features/tags/TagEditor.tsx → TagEditorDialog`, `src/features/library/cleanup.ts → replaceSong()`
**Tests:** `src/features/tags/cover.test.ts`, `src/features/library/cleanup.test.ts`, `e2e/tags.spec.ts`

**As a** listener
**I want** to add, replace or remove the cover art embedded in a song
**So that** my albums show the right picture instead of a placeholder or a wrong one

**Acceptance Criteria:**
- [x] The "Edit tags" form (`REQ-TAG-001`) shows the song's current embedded cover, or a placeholder when it has none.
- [x] The user can pick a JPEG or PNG image from disk to replace the cover; the form previews it before saving.
- [x] The user can remove the cover.
- [x] Images over 5 MB, or files that aren't a readable JPEG/PNG, are rejected with a message and nothing changes.
- [x] Saving writes the cover into the file in its own format — ID3v2 `APIC` front cover (mp3), `covr` atom (m4a), `METADATA_BLOCK_PICTURE` front cover (flac) — with the same safety guarantees as `REQ-TAG-002` (audio unchanged, write via `createWritable()`, verified in memory before writing).
- [x] Other tags and other embedded pictures (e.g. back cover) are kept; only the front cover is replaced or removed.
- [x] After saving, the song's cover updates in every view (song rows, album and artist cards and pages, playlist mosaics, player bar) without a rescan; the cover cache stores the new image once and deletes the old one if no other song uses it (`REQ-LIB-003`).
- [x] Cancel discards a picked or removed cover along with the other changes.
- [x] For formats where tag editing isn't supported (WAV), the cover is read-only, like the other fields.

**Notes:** **Approved 2026-10-18 (user) with the proposed defaults** (open question 8): per song only — an album's
cover comes from its first song that has one (`REQ-LIB-005`), so changing a single song may not change the album
card; applying a cover to a whole album belongs with batch editing (`REQ-TAG-004`). The picked image is
embedded as-is (no resizing or re-encoding). Cover files in the folder (e.g. `cover.jpg`) are not read or written.
"The cover" is the front-cover picture, else the first picture (`coverIndexOf()`). A new cover is written first in
the list, as a front cover, because the library shows the first picture (`readSong()`); removing it leaves any other
pictures, so the first of those then becomes the song's cover in the library. The image type comes from the file's
first bytes, not its name; only the first 5 MB + 1 byte are read to reject a large file, and the image must decode
(`createImageBitmap`). The written file is checked like a tag save (`REQ-TAG-002`) plus: same number of pictures as
written and the same first picture, byte for byte. Pictures are written with taglib-wasm's `setPictures()`; the E2E
tests check mp3 (replace, remove), m4a (remove, add to a file without tags) and flac (remove) with `music-metadata`
and ffmpeg's audio MD5. *Changed 2026-10-18 at the user's request:* the cover moved to a column on the left of the form (a 200px square labelled "Front cover"; above the fields in windows ≤ 640px), with icon buttons under it — change (add when there is none) and remove — and a "JPEG or PNG, up to 5 MB" hint above them; they replaced the "Change cover…" and "Remove cover" text buttons.

---

### REQ-TAG-004: Batch-edit tags for several songs

**Status:** Tested
**Implementation:** `src/features/tags/batch.ts → sharedValuesOf(), batchValuesOf(), batchProblemsOf(), batchChangesOf(), sharedCoverOf(), batchSummaryOf()`, `src/features/tags/editor.ts → openBatchTagEditor(), loadSharedTags(), saveBatchTags()`, `src/features/tags/BatchTagEditor.tsx → BatchTagEditorDialog`, `src/features/tags/CoverField.tsx → CoverField`, `src/features/tags/TagEditor.tsx → TagEditor`, `src/features/song-list/SongTable.tsx → SongTable`, `src/features/library/AlbumPage.tsx → AlbumPage`, `src/features/library/ArtistPage.tsx → ArtistPage`
**Tests:** `src/features/tags/batch.test.ts`, `e2e/tags.spec.ts`

**As a** listener
**I want** to change the same tags, or the cover, on several songs at once
**So that** I can fix a whole album or artist without editing each song one by one

**Acceptance Criteria:**
- [x] An "Edit tags" button is in the selection toolbar of every song list (next to "Add to playlist"); with several songs selected it opens this editor, with one the one-song editor (`REQ-LIB-010`, changed 2026-12-22). Album and artist pages offer "Edit tags" for all their songs.
- [x] The form has the fields of `REQ-TAG-001` except title and track number (which are per song): artist, album, album artist, disc number, year and genre, plus the front cover (`REQ-TAG-003`). The heading says how many songs are being edited.
- [x] A field shows its value when it's the same in every selected song; otherwise it's empty with a "Multiple values" placeholder. The cover shows when every song has the same one (byte for byte); otherwise a "Multiple covers" placeholder.
- [x] Only the fields the user changes are written; every other tag of each song stays as it is (including fields left at "Multiple values"). Emptying a field that had a value removes that tag from every selected song. The same validation as `REQ-TAG-001` applies.
- [x] The user can pick one JPEG or PNG to set as the front cover of every selected song, or remove the front cover from all of them, with the same rules as `REQ-TAG-003` (5 MB limit, other pictures kept).
- [x] Each file is written safely, as in `REQ-TAG-002`. Songs whose format can't be edited (WAV) are skipped; the form says how many before saving.
- [x] `readwrite` permission is asked once per folder before the first write; songs in a refused folder are skipped and the user is told.
- [x] While saving, progress is shown ("Saving 12 of 40…"). If some files fail, the others are still saved, and the user sees which songs failed and why.
- [x] After saving, the library, album/artist grouping, covers and player bar update without a full rescan, and the songs stay in favorites and playlists (as in `REQ-TAG-001`, `REQ-TAG-003`).

**Notes:** **Approved 2026-10-18 (user) with the proposed defaults:**
- *Title and track number are not editable in batch mode*, because the same value on every song is almost never wanted. Auto-numbering tracks is a separate idea.
- *No undo*: files are written in place. Cancelling while saving stops before the next file, but files already saved stay saved.
- *Selecting a single song* keeps using the one-song editor (`REQ-TAG-001`).
- *No limit* on the number of songs. Files are read, checked and written one at a time, so a large selection doesn't load every file into memory.
- Reuses the one-song logic per file (`changesOf()`, `withChanges()`, `withCover()`), so a new disc number keeps each file's stored total and a shared cover is written as each file's first, front-cover picture. The cover cache stores the shared image once (`REQ-LIB-003`).
- *Opening:* folders without read access are asked for first (one click); songs still without access are left out with a notice. Only the songs that will be written are read (WAV songs aren't), one file at a time, with "Reading tags (3 of 40)…".
- A field at "Multiple values" can't be cleared for every song (an empty field means "leave alone"); type a value instead, or edit songs one by one.
- While saving, Cancel becomes "Stop". All folder permissions are asked before the first write; if every folder is refused nothing is written and the form says so, so the user can try again. When files fail, the form is replaced by the summary and a list of the songs that failed with the reason; songs already saved stay saved and are updated in the library. Otherwise the editor closes with a summary toast ("Saved tags of 3 songs. 1 WAV song was skipped.").
- The selection's "Edit tags" button shows from 2 selected songs (*since 2026-12-22, `REQ-LIB-010`: always shown while selecting, enabled from 1 song*); album pages have an "Edit album tags" icon button (pencil) and artist pages an "Edit tags" button. An album or artist with one song opens the one-song editor.

---
