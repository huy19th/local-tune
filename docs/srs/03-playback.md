# Playback — Software Requirements

Prefix ID: `REQ-PLAY-*`

draft.md doesn't list playback features, but a player has to play music. These are the minimum needed;
extras (shuffle, repeat, media keys) are ideas in the Feature Tracker.

---

### REQ-PLAY-001: Play a song

**Status:** Draft
**Implementation:** _(none yet)_
**Tests:** _(none yet)_

**As a** listener
**I want** to play, pause and seek in a song
**So that** I can listen to my music

**Acceptance Criteria:**
- [ ] Selecting a song plays it; mp3, m4a, wav and flac all play.
- [ ] A player bar is always visible with play/pause, a seek bar, elapsed / total time, volume, and the current song's title, artist and cover.
- [ ] Volume is remembered between sessions.
- [ ] If the file can't be read (moved, deleted, no permission), the player shows an error and moves to the next song in the queue.

**Notes:** Files play from `File` objects through object URLs; revoke each URL when it is no longer needed to avoid memory leaks.

---

### REQ-PLAY-002: Play queue

**Status:** Draft
**Implementation:** _(none yet)_
**Tests:** _(none yet)_

**As a** listener
**I want** songs to keep playing one after another
**So that** I can listen without picking each song

**Acceptance Criteria:**
- [ ] Playing a song from a list (songs, album, artist, favorites, playlist) puts that list in the queue, starting at the chosen song.
- [ ] When a song ends, the next one starts automatically; playback stops after the last song.
- [ ] "Next" and "Previous" buttons work; "Previous" restarts the current song if more than 3 seconds of it have played.
- [ ] The user can see the queue.

**Notes:** —

---
