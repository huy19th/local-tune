# Playback — Software Requirements

Prefix ID: `REQ-PLAY-*`

draft.md doesn't list playback features, but a player has to play music. These are the minimum needed;
extras (shuffle, repeat, media keys) are ideas in the Feature Tracker.

---

### REQ-PLAY-001: Play a song

**Status:** Tested
**Implementation:** `src/features/player/store.ts → createPlayerStore()`, `src/features/player/player.ts → playerStore`, `src/features/player/PlayerBar.tsx → PlayerBar`, `src/platform/fs.ts → getFileAt()`
**Tests:** `src/features/player/store.test.ts`, `e2e/player.spec.ts`

**As a** listener
**I want** to play, pause and seek in a song
**So that** I can listen to my music

**Acceptance Criteria:**
- [x] Selecting a song plays it; mp3, m4a, wav and flac all play.
- [x] A player bar is always visible with play/pause, a seek bar, elapsed / total time, volume, and the current song's title, artist and cover.
- [x] Volume is remembered between sessions.
- [x] If the file can't be read (moved, deleted, no permission), the player shows an error and moves to the next song in the queue.

**Notes:** Files play from `File` objects through object URLs; revoke each URL when it is no longer needed to avoid memory leaks. If every song in the queue fails, playback stops instead of looping. The volume is stored in the `settings` table.

---

### REQ-PLAY-002: Play queue

**Status:** Tested
**Implementation:** `src/features/player/store.ts → playList(), next(), previous(), jumpTo()`, `src/features/player/PlayerBar.tsx → QueuePanel`
**Tests:** `src/features/player/store.test.ts`, `e2e/player.spec.ts`

**As a** listener
**I want** songs to keep playing one after another
**So that** I can listen without picking each song

**Acceptance Criteria:**
- [x] Playing a song from a list (songs, album, artist, favorites, playlist) puts that list in the queue, starting at the chosen song.
- [x] When a song ends, the next one starts automatically; playback stops after the last song.
- [x] "Next" and "Previous" buttons work; one click on "Previous" goes to the previous song, however far into the current song (on the first song it restarts it).
- [x] The user can see the queue.

**Notes:** "Previous" changed 2026-10-13 at the user's request: it used to restart the current song once more than 3 seconds had played, which needed a second click to go back. The queue comes from `playList(songIds, start)`; the album, artist, favorites and playlist views will call the same function in their phases (tested from the Songs view now). Auto-advance never prompts for permission (no click to prompt from): songs from folders without access are skipped with a message.

---
