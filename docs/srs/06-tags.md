# Tag Editor — Software Requirements

Prefix ID: `REQ-TAG-*`

---

### REQ-TAG-001: Edit a song's tags

**Status:** Draft
**Implementation:** _(none yet)_
**Tests:** _(none yet)_

**As a** listener
**I want** to fix a song's title, artist, album and other tags
**So that** my library is organised correctly

**Acceptance Criteria:**
- [ ] An "Edit tags" form opens from a song and shows the current title, artist, album, album artist, track number, disc number, year and genre.
- [ ] Saving writes the new tags into the audio file on disk (`REQ-TAG-002`).
- [ ] Before the first write to a folder, the app asks for `readwrite` permission on it; if refused, nothing is written and the user is told why.
- [ ] After saving, the library, album/artist grouping and player bar update without a full rescan.
- [ ] Cancel discards changes; invalid values (e.g. a non-numeric track number) are rejected with a message.
- [ ] The song stays in favorites and playlists after editing.

**Notes:** Cover art editing and batch editing are ideas in the Feature Tracker, not part of this requirement.

---

### REQ-TAG-002: Safe write-back of tags

**Status:** Draft
**Implementation:** _(none yet)_
**Tests:** _(none yet)_

**As a** listener
**I want** tag editing to never damage my music files
**So that** I don't lose any of my collection

**Acceptance Criteria:**
- [ ] Tags are written in the file's own format: ID3v2 (mp3), MP4 atoms (m4a), Vorbis comments (flac).
- [ ] Audio data is unchanged: after saving, the song still plays and has the same duration.
- [ ] Tags the form doesn't show (e.g. lyrics, comments, cover art, ReplayGain) are kept.
- [ ] Writing uses `createWritable()`, which writes to a temporary file and only replaces the original on `close()`, so a failed or interrupted write leaves the original file intact.
- [ ] For formats where editing isn't supported, the form is read-only and explains why.

**Notes:** WAV support is an open question (`00-overview.md`, question 2). Writer: `taglib-wasm`, chosen in spike S2 — results and per-format quirks in `docs/implementation-plan.md` §8; the spike test `e2e/spike-tag-write.spec.ts` is the starting point for this requirement's tests.

---
