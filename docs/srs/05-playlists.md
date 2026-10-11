# Playlists — Software Requirements

Prefix ID: `REQ-PL-*`

---

### REQ-PL-001: Create, rename and delete playlists

**Status:** Draft
**Implementation:** _(none yet)_
**Tests:** _(none yet)_

**As a** listener
**I want** to make my own playlists
**So that** I can group songs for different moods or occasions

**Acceptance Criteria:**
- [ ] The user can create a playlist with a name; an empty name is not allowed.
- [ ] The user can rename and delete a playlist; deleting asks for confirmation.
- [ ] Deleting a playlist never deletes song files.
- [ ] Playlists are stored in IndexedDB and survive a reload.
- [ ] All playlists are listed in the navigation.

**Notes:** To decide: allow two playlists with the same name?

---

### REQ-PL-002: Add, remove and reorder songs in a playlist

**Status:** Draft
**Implementation:** _(none yet)_
**Tests:** _(none yet)_

**As a** listener
**I want** to add songs to a playlist, take them out, and change their order
**So that** the playlist plays the way I want

**Acceptance Criteria:**
- [ ] "Add to playlist" is available on a song, an album and a selection of several songs, and can also create a new playlist.
- [ ] When a song is already in the playlist, the app says so (whether duplicates are allowed is to decide).
- [ ] Songs can be removed from a playlist.
- [ ] Songs can be reordered by drag and drop.
- [ ] Entries are stored by song identity, so tag edits don't break them.

**Notes:** —

---

### REQ-PL-003: Play a playlist

**Status:** Draft
**Implementation:** _(none yet)_
**Tests:** _(none yet)_

**As a** listener
**I want** to play a playlist from start to end
**So that** I can listen to my selection

**Acceptance Criteria:**
- [ ] The playlist page shows its songs, song count and total duration.
- [ ] "Play" puts the playlist in the queue in its order (`REQ-PLAY-002`).
- [ ] Unavailable songs are marked unavailable and skipped during playback.

**Notes:** —

---
