# Library — Software Requirements

Prefix ID: `REQ-LIB-*`

The library is the index of all songs found in the music sources (`01-source.md`), with their metadata.

---

### REQ-LIB-001: Detect supported audio files

**Status:** Draft
**Implementation:** _(none yet)_
**Tests:** _(none yet)_

**As a** listener
**I want** the app to find every supported audio file in my music folders
**So that** my whole collection is in the library

**Acceptance Criteria:**
- [ ] Scanning covers the folder and all of its subfolders.
- [ ] Files with the extensions `.mp3`, `.m4a`, `.wav` and `.flac` are added, ignoring case (e.g. `.MP3`).
- [ ] All other files are ignored without error.
- [ ] A file that can't be read or parsed is skipped and logged, and does not stop the scan.
- [ ] Each song has a stable identity: source ID + relative path.

**Notes:** The format list comes from draft.md. To decide: skip hidden/system folders (e.g. `.git`, `$RECYCLE.BIN`)?

---

### REQ-LIB-002: Read song metadata

**Status:** Draft
**Implementation:** _(none yet)_
**Tests:** _(none yet)_

**As a** listener
**I want** each song to show its title, artist, album and cover art from its tags
**So that** I can browse my music by what it is, not by file name

**Acceptance Criteria:**
- [ ] Reads tags from ID3v2 / ID3v1 (mp3), MP4 atoms (m4a), Vorbis comments (flac) and RIFF INFO / ID3 chunk (wav).
- [ ] Fields read: title, artist, album, album artist, track number, disc number, year, genre, duration, embedded cover art.
- [ ] Missing title → file name without extension; missing artist → "Unknown Artist"; missing album → "Unknown Album".
- [ ] Duration is shown even when the tags have no duration field.
- [ ] Non-ASCII text (e.g. Vietnamese, Japanese) displays correctly.

**Notes:** Likely uses a parsing library (e.g. `music-metadata`); decide during design.

---

### REQ-LIB-003: Cache the library index

**Status:** Draft
**Implementation:** _(none yet)_
**Tests:** _(none yet)_

**As a** listener
**I want** my library to appear immediately when I open the app
**So that** I don't wait for a full scan every time

**Acceptance Criteria:**
- [ ] The song index (metadata, identity, size, last-modified time) is stored in IndexedDB.
- [ ] On startup, the library is shown from the cache before any rescan.
- [ ] Each cover image is stored once (not once per song) to limit storage.
- [ ] Removing a source removes its entries from the cache (`REQ-SRC-004`).

**Notes:** —

---

### REQ-LIB-004: Songs view

**Status:** Draft
**Implementation:** _(none yet)_
**Tests:** _(none yet)_

**As a** listener
**I want** a list of all my songs
**So that** I can find and play any song

**Acceptance Criteria:**
- [ ] Lists every song in the library with title, artist, album and duration.
- [ ] Can sort by title, artist, album, duration and date added.
- [ ] Playing a song from this list puts the list in the queue in its current order (`REQ-PLAY-002`).
- [ ] The song that is playing is highlighted.
- [ ] Each row offers: favorite toggle (`REQ-FAV-001`), add to playlist (`REQ-PL-002`), edit tags (`REQ-TAG-001`).
- [ ] When there are no sources, the view asks the user to add a folder.

**Notes:** Must stay smooth with large libraries — see `REQ-NFR-003`.

---

### REQ-LIB-005: Albums view

**Status:** Draft
**Implementation:** _(none yet)_
**Tests:** _(none yet)_

**As a** listener
**I want** to browse my music by album
**So that** I can listen to whole albums

**Acceptance Criteria:**
- [ ] Shows a grid of albums with cover art, album name and album artist.
- [ ] Songs are grouped into an album by album name + album artist (artist when album artist is missing), so two different albums with the same name don't merge.
- [ ] Albums without cover art show a placeholder.
- [ ] Opening an album shows its songs ordered by disc number, then track number.
- [ ] The album page has a "Play album" action.

**Notes:** —

---

### REQ-LIB-006: Artists view

**Status:** Draft
**Implementation:** _(none yet)_
**Tests:** _(none yet)_

**As a** listener
**I want** to browse my music by artist
**So that** I can find everything by an artist I like

**Acceptance Criteria:**
- [ ] Lists all artists alphabetically, with their album and song counts.
- [ ] Opening an artist shows their albums and songs.
- [ ] The artist page has a "Play all" action.

**Notes:** Open questions: group by artist or by album artist? How to handle several artists in one tag ("A feat. B", "A; B")?

---
