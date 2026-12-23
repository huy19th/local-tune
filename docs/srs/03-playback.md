# Playback — Software Requirements

Prefix ID: `REQ-PLAY-*`

draft.md doesn't list playback features, but a player has to play music. REQ-PLAY-001 and -002 are the
minimum needed; shuffle and loop (REQ-PLAY-003, -004) were requested by the user on 2026-10-14. Media keys
are still an idea in the Feature Tracker.

---

### REQ-PLAY-001: Play a song

**Status:** Tested
**Implementation:** `src/features/player/store.ts → createPlayerStore()`, `src/features/player/player.ts → playerStore`, `src/features/player/PlayerBar.tsx → PlayerBar`, `src/platform/fs.ts → getFileAt()`, `src/features/song-list/SongList.tsx → PlayButton`
**Tests:** `src/features/player/store.test.ts`, `e2e/player.spec.ts`

**As a** listener
**I want** to play, pause and seek in a song
**So that** I can listen to my music

**Acceptance Criteria:**
- [x] Selecting a song plays it; mp3, m4a, wav and flac all play.
- [x] A player bar is always visible with play/pause, a seek bar, elapsed / total time, volume, and the current song's title, artist and cover.
- [x] On song lists (songs, album, artist, favorites, playlist) a row's play button shows only on hover or keyboard focus. While the row's song plays it shows an equalizer, and a pause button on hover that pauses it; a paused song's button hides again, and its play button resumes the song.
- [x] Volume is remembered between sessions.
- [x] If the file can't be read (moved, deleted, no permission), the player shows an error and moves to the next song in the queue.

**Notes:** Row play/pause behavior requested by the user on 2026-10-14. Files play from `File` objects through object URLs; revoke each URL when it is no longer needed to avoid memory leaks. If every song in the queue fails, playback stops instead of looping. The volume is stored in the `settings` table.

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
- [x] When a song ends, the next one starts automatically; playback stops after the last song (unless looping, see REQ-PLAY-004).
- [x] "Next" and "Previous" buttons work; one click on "Previous" goes to the previous song, however far into the current song (on the first song it restarts it).
- [x] The user can see the queue: the queue button opens a full-height panel that slides in from the right, listing
  each song with its cover, title and artist.

**Notes:** "Previous" changed 2026-10-13 at the user's request: it used to restart the current song once more than 3 seconds had played, which needed a second click to go back. The queue comes from `playList(songIds, start)`; the album, artist, favorites and playlist views will call the same function in their phases (tested from the Songs view now). Auto-advance never prompts for permission (no click to prompt from): songs from folders without access are skipped with a message.

---

### REQ-PLAY-003: Shuffle

**Status:** Tested
**Implementation:** `src/features/player/store.ts → toggleShuffle(), playList(), shuffledOrder()`, `src/features/player/PlayerBar.tsx → PlayerBar`
**Tests:** `src/features/player/store.test.ts`, `e2e/player.spec.ts`

**As a** listener
**I want** to play the queue in a random order
**So that** I hear my music in a different order each time

**Acceptance Criteria:**
- [x] The player bar has a Shuffle button that turns shuffle on and off and shows whether it is on.
- [x] With shuffle on, playing a song from a list plays that song first, then every other song of the list once, in a random order.
- [x] Turning shuffle on while a song plays keeps that song playing and shuffles the songs after it.
- [x] Turning shuffle off goes back to the list order and keeps the current song playing; playback goes on from its place in the list.
- [x] The queue panel shows the songs in the order they will play.
- [x] Shuffle is remembered between sessions.

**Notes:** Defaults chosen 2026-10-14 (the user's request was "play queue in random order when enabled"; change if
needed): the current song is never interrupted by toggling shuffle, and the setting is remembered like the volume.
With loop list on, the queue starts again in the same shuffled order (it is not reshuffled). The setting is stored
in the `settings` table under `shuffle`.

---

### REQ-PLAY-004: Loop

**Status:** Tested
**Implementation:** `src/features/player/store.ts → cycleLoop(), next(), previous()`, `src/features/player/PlayerBar.tsx → PlayerBar`, `src/ui/icons.tsx → LoopIcon`
**Tests:** `src/features/player/store.test.ts`, `e2e/player.spec.ts`

**As a** listener
**I want** to loop the queue or the current song
**So that** music keeps playing without me starting it again

**Acceptance Criteria:**
- [x] One Loop button in the player bar cycles through: off → loop list → loop one song → off. It shows the current mode.
- [x] Loop list: after the last song of the queue, the first one plays; "Next" on the last song goes to the first, and "Previous" on the first song goes to the last.
- [x] Loop one song: when the current song ends, it plays again from the start.
- [x] With loop one song, "Next" and "Previous" still change the song.
- [x] Off: playback stops after the last song (REQ-PLAY-002).
- [x] The loop mode is remembered between sessions.

**Notes:** Defaults chosen 2026-10-14 (change if needed): skipping with Next/Previous while looping one song moves to
the other song (and keeps looping that one); "Previous" wrapping to the last song with loop list on. A song that
fails to play is skipped as in REQ-PLAY-001, wrapping round with loop list on; if every song in the queue fails,
playback stops instead of looping forever. The mode is stored in the `settings` table under `loop`.

---

### REQ-PLAY-005: Add to queue

**Status:** Tested
**Implementation:** `src/features/player/store.ts → addToQueue()`, `src/features/library/AlbumPage.tsx → AlbumPage`, `src/features/song-list/SongMenu.tsx → SongMenu`, `src/ui/icons.tsx → AddToQueueIcon`
**Tests:** `src/features/player/store.test.ts`, `e2e/albums-artists.spec.ts`, `e2e/player.spec.ts`

**As a** listener
**I want** to add an album or a song to the end of the queue
**So that** it plays after what I'm listening to, without interrupting it

**Acceptance Criteria:**
- [x] The album page has an "Add to queue" button that adds the album's songs, in disc + track order, to the end of the queue and says so.
- [x] Every song row's "More options" menu (`REQ-LIB-004`) has "Add to queue", which adds that song to the end of the queue and says so.
- [x] The current song keeps playing; the queue panel shows the added songs.
- [x] With shuffle on, the added songs still go at the end; turning shuffle off keeps them after the songs that were already queued.
- [x] With nothing queued yet, the first added song becomes the current song, paused, and the player's Play button starts it.

**Notes:** Requested by the user on 2026-10-14 for the album page; for a single song (row menu) on 2026-10-18. Defaults
chosen (change if needed): songs already in the queue are added again (no de-duplication), and adding never starts
playback.

---

### REQ-PLAY-006: Play next

**Status:** Tested
**Implementation:** `src/features/player/store.ts → playNext()`, `src/features/song-list/SongMenu.tsx → SongMenu`, `src/ui/icons.tsx → PlayNextIcon`
**Tests:** `src/features/player/store.test.ts`, `e2e/player.spec.ts`

**As a** listener
**I want** to make a song play right after the current one
**So that** I hear it next without giving up the rest of the queue

**Acceptance Criteria:**
- [x] Every song row's "More options" menu (`REQ-LIB-004`) has "Play next", which puts that song right after the current song in the queue and says so.
- [x] The current song keeps playing; "Next" (or the end of the current song) plays the inserted song.
- [x] With shuffle on, the song still goes right after the current one; turning shuffle off keeps it there.
- [x] With nothing queued yet, the song becomes the current song, paused, as with "Add to queue" (`REQ-PLAY-005`).

**Notes:** Requested by the user on 2026-10-18 with the row "More options" menu. Defaults chosen (change if needed):
several "Play next" in a row each go straight after the current song (the last one chosen plays first); a song already
in the queue is inserted again (no de-duplication); it never starts playback.

---

### REQ-PLAY-007: Reorder the queue

**Status:** Tested
**Implementation:** `src/features/player/store.ts → moveInQueue()`, `src/features/player/PlayerBar.tsx → QueuePanel, QueueEntry`
**Tests:** `src/features/player/store.test.ts`, `e2e/player.spec.ts`

**As a** listener
**I want** to drag songs in the queue panel into a different order
**So that** they play in the order I want

**Acceptance Criteria:**
- [x] Each song in the queue panel has a drag handle; dragging it with the mouse or by touch moves the song to a new place.
- [x] The current song keeps playing, and "Next" follows the new order.
- [x] With shuffle off, the new order stays when shuffle is turned on and off again; with shuffle on, turning shuffle
  off goes back to the list order.

**Notes:** Requested by the user on 2026-10-28. Same drag handle as playlist songs (`REQ-PL-002`). *Changed 2026-10-31 at the user's request (users mostly use the mouse):* reordering from the keyboard was removed.

---

### REQ-PLAY-008: Remove a song from the queue

**Status:** Tested
**Implementation:** `src/features/player/store.ts → removeFromQueue()`, `src/features/player/PlayerBar.tsx → QueueEntry`
**Tests:** `src/features/player/store.test.ts`, `e2e/player.spec.ts`

**As a** listener
**I want** to remove a song from the queue
**So that** it doesn't play

**Acceptance Criteria:**
- [x] Each song in the queue panel has a remove (×) button that takes that entry out of the queue.
- [x] Removing another song leaves the current song playing.
- [x] Removing the current song moves on to the song after it — playing if the removed one was playing, paused
  otherwise. With no song after it (and the queue not looping), the song before it becomes current, paused.
- [x] Removing the only song left empties the queue: nothing is playing and the queue panel closes.

**Notes:** Requested by the user on 2026-10-28. Defaults chosen (change if needed): no confirmation and no undo; when
a song is queued more than once, only the clicked entry is removed.

---

### REQ-PLAY-009: Resume the previous listening session

**Status:** Tested
**Implementation:** `src/features/player/session.ts → parseSession(), keepSongsInLibrary()`, `src/features/player/store.ts → init(), load(), togglePlay(), seek()`, `src/features/player/player.ts → songsInLibrary(), onPageHide()`
**Tests:** `src/features/player/store.test.ts`, `e2e/player.spec.ts`

**As a** listener
**I want** the player to come back with the queue, song and position I left off at
**So that** I can carry on listening after closing or reloading the app, without finding my place again

**Acceptance Criteria:**
- [x] After a reload or reopening the app, the queue is back in the same order, with the same current song and the same position in that song; the player bar and the queue panel show them.
- [x] The restored song is paused: opening the app never starts playback or asks for folder permission.
- [x] The player's Play button continues from the saved position. If the folder needs permission, Play asks for it (`REQ-SRC-003`); if that is refused, the song stays paused with the usual message.
- [x] "Next", "Previous" and choosing a song in the queue panel work on the restored queue as usual.
- [x] With shuffle on, the same shuffled order comes back, and turning shuffle off goes back to the list order with songs added, moved or removed before the reload kept as they were.
- [x] The position is saved while a song plays and whenever the user seeks. It is kept to within about 5 seconds, even when the tab or browser is closed without warning.
- [x] If the saved current song is no longer in the library (its folder was removed, or a rescan found the file gone), the session is not resumed: the player starts empty, with no error.
- [x] If the current song is still in the library, other queued songs that are no longer in it are left out of the restored queue.
- [x] If the queue was empty when the app closed, or the saved data is unreadable, the player starts empty, with no error.
- [x] If the saved position is past the end of the song (the file changed), the song starts from 0:00.
- [x] A session that wasn't resumed because its current song is gone stays saved until something new plays, so it comes back if the file does.
- [x] The session is always restored, with no setting to turn it off and no "Resume?" prompt.
- [x] Only the latest session is kept; songs don't keep their own saved positions.
- [x] The exact position is restored, even if the song was almost over.
- [x] A queue that played to its end comes back as it was left: stopped at 0:00 on the last song.
- [x] The queue panel always starts closed.
- [x] With the app open in two tabs, the tab that saved last wins.

**Notes:** Requested by the user on 2026-10-31. Not resuming when the current song is gone was the user's decision; the
other behaviors are defaults chosen (change if needed). Stored in the `settings` table: the queue under `session`, saved
on queue and song changes, and the position under `sessionTime`, saved on pause and seek, about every 5 seconds while
playing, and on `pagehide`. They are apart because a queue can hold a whole library, too much to rewrite with every
position. The list order is saved too, because the shuffled queue alone can't bring it back (`REQ-PLAY-003`).

---

### REQ-PLAY-010: Keyboard controls for the player

**Status:** Tested
**Implementation:** `src/features/player/keyboard.ts → handlePlayerKey()`, `src/features/player/PlayerBar.tsx → PlayerBar`, `src/features/player/player.ts → currentSongDuration()`, `src/features/player/store.ts → endSong()`
**Tests:** `src/features/player/keyboard.test.ts`, `src/features/player/store.test.ts`, `e2e/player.spec.ts`

**As a** listener
**I want** to play, pause and seek from the keyboard, wherever I am in the app
**So that** I can control the current song without reaching for the player bar

**Acceptance Criteria:**
- [x] `Space` plays or pauses the current song, like the player's Play/Pause button, including asking for folder permission when a restored song needs it (`REQ-PLAY-009`, `REQ-SRC-003`).
- [x] `ArrowLeft` seeks back 5 seconds and `ArrowRight` seeks forward 5 seconds, whether the song is playing or paused. The song stays playing or paused, and the position is saved as with any seek (`REQ-PLAY-009`).
- [x] Seeking back within the first 5 seconds goes to 0:00.
- [x] Seeking forward within the last 5 seconds ends the song as usual, also when it is paused: the queue moves on and the next song plays, or it stops according to loop (`REQ-PLAY-002`, `REQ-PLAY-004`).
- [x] The keys work everywhere in the app, including while a dialog or a menu is open, and on a button, a link, a checkbox or a slider: `Space` doesn't press the focused button or tick the focused checkbox, and the arrow keys don't move the focused slider (`ArrowUp` and `ArrowDown` change the volume, `REQ-PLAY-011`).
- [x] The only exception is typing in a text field (the search bar, the tag editors, the playlist name), where the keys keep their usual behavior: `Space` types a space, and the arrow keys move the cursor.
- [x] With a modifier (`Ctrl`, `Alt`, `Shift`, `Meta`), the app leaves the keys to the browser, so browser shortcuts such as `Alt+ArrowLeft` keep working.
- [x] With no song loaded, or while a song is loading (the player's Play button is disabled), `Space` does nothing and shows no error. The arrow keys do nothing until the song's duration is known (the seek bar is disabled).
- [x] Holding `Space` toggles only once; holding an arrow key keeps seeking.
- [x] The keys don't scroll the page or the song lists.

**Notes:** Requested by the user on 2026-10-31: `Space` plays or pauses, `ArrowLeft` / `ArrowRight` seek back or forward 5 seconds. These are the app's first keys that work anywhere; other shortcuts stay removed at the user's request (`REQ-LIB-007`, `REQ-PLAY-007`, `REQ-PL-002`). The user asked for the keys to stop working only during search; the other text fields were added to the exception because otherwise `Space` couldn't be typed in a song title or a playlist name. The other behaviors are defaults chosen (change if needed). The main one: the app is mouse-first, and a clicked button or slider keeps focus, so the keys take priority over the focused control. Otherwise, `Space` after clicking "Next" would skip another song, and an arrow key after dragging the volume would change the volume. The cost is that `Space` no longer presses a focused button; `Enter` still does. A focused checkbox in selection mode loses its only key, since `Enter` doesn't toggle a checkbox. A paused song reaching its end calls `endSong()` rather than seeking there: Chromium doesn't reliably fire `ended` for a paused audio element (seen 2026-10-31: not on the first seek to the end, but on the second). With a modifier the browser's own behavior stays, so `Shift+Space` still presses a focused button.

---

### REQ-PLAY-011: Keyboard control for the volume

**Status:** Tested
**Implementation:** `src/features/player/keyboard.ts → handlePlayerKey()`, `src/features/player/PlayerBar.tsx → PlayerBar`, `src/features/player/store.ts → setVolume()`
**Tests:** `src/features/player/keyboard.test.ts`, `e2e/player.spec.ts`

**As a** listener
**I want** to change the volume from the keyboard, wherever I am in the app
**So that** I can adjust it without reaching for the volume slider

**Acceptance Criteria:**
- [x] `ArrowUp` raises the volume by 5% and `ArrowDown` lowers it by 5%, stopping at 100% and 0%.
- [x] The volume slider in the player bar shows the new value, and the volume is remembered between sessions, as with the slider (`REQ-PLAY-001`).
- [x] The keys work with or without a song loaded, whether it is playing or paused, and don't interrupt playback.
- [x] The keys work wherever the keys of `REQ-PLAY-010` do, with the same exception: everywhere in the app, including while a dialog or a menu is open and on a focused button, checkbox or slider. On the focused seek bar or volume slider they change the volume by 5%; they don't seek.
- [x] While typing in a text field, the keys keep their usual behavior, such as moving the cursor.
- [x] With a modifier (`Ctrl`, `Alt`, `Shift`, `Meta`), the app leaves the keys to the browser.
- [x] Holding a key keeps changing the volume.
- [x] The keys no longer scroll the page, the song lists or a dialog; `PageUp`, `PageDown`, `Home` and `End` still scroll them.
- [x] From a value that isn't a multiple of 5%, such as 53% set with the slider, the keys move by 5% from that value (58%, 48%).

**Notes:** Requested by the user on 2026-10-31. The keys were the user's choice; the 5% step and the other behaviors are defaults chosen (change if needed). The app is mouse-first, so losing arrow-key scrolling was accepted. There is no on-screen message when the volume changes, as the slider is always visible in the player bar.

---

### REQ-PLAY-012: Playback speed

**Status:** Tested
**Implementation:** `src/features/player/store.ts → PLAYBACK_SPEEDS, setSpeed(), init()`, `src/features/player/controls.tsx → SpeedControl`, `src/ui/Menu.tsx → PopupMenu`, `src/ui/icons.tsx → SpeedIcon`
**Tests:** `src/features/player/store.test.ts`, `e2e/player.spec.ts`

**As a** listener
**I want** to play music slower or faster
**So that** I can follow a song closely, such as when learning it, or get through long recordings in less time

**Acceptance Criteria:**
- [x] The player bar has a speed button with a meter icon; its tooltip shows the current speed (such as `Playback speed: 1x`). It opens a menu with 0.5x, 0.75x, 1x, 1.25x, 1.5x and 2x, each centered in its row, with a check mark at the right end of the current one.
- [x] Choosing a speed applies it at once and closes the menu. A playing song keeps playing from the same position; a paused song stays paused and plays at that speed when started.
- [x] The speed button stands out when the speed isn't 1x, as Shuffle and Loop do when they are on, so a changed speed is easy to notice.
- [x] The default speed is 1x. To go back to normal, the user chooses 1x in the menu.
- [x] Pitch stays the same at every speed.
- [x] The speed stays the same for every song: moving to another song by auto-advance, "Next", "Previous", the queue panel, a song list or loop doesn't change it.
- [x] The speed can be changed with or without a song loaded, and while a song is loading. It applies to the song that plays next.
- [x] The speed is remembered between sessions, and a restored session (`REQ-PLAY-009`) plays at that speed. A saved value that isn't one of the menu's speeds counts as 1x, with no error.
- [x] The seek bar and the elapsed / total time keep showing the song's own time, not the time left at the current speed. The `ArrowLeft` and `ArrowRight` keys still seek 5 seconds of the song (`REQ-PLAY-010`).
- [x] The saved position (`REQ-PLAY-009`) is the position in the song, whatever the speed.

**Notes:** Requested by the user on 2026-10-31; the requirement and its proposed defaults were approved on 2026-11-01: the fixed list of speeds, one speed for all songs rather than one per song, and no keyboard shortcut, as other shortcuts stay removed at the user's request (`REQ-PLAY-010`). *Changed 2026-11-01 at the user's request:* the button shows a meter icon instead of the speed as text, which was too small to read in a button the size of the other icon buttons. Pitch is kept by the browser (`preservesPitch`, on by default), so this adds no audio processing of our own and doesn't conflict with "audio effects" being Out of Scope in the overview. Loading a new file resets an audio element's `playbackRate` to its `defaultPlaybackRate`, so both are set. The speed is stored in the `settings` table under `playbackRate`. The e2e `slowDown()` helpers force the rate to 0.1 on `loadstart`, so the test of the speed staying across songs doesn't use them.

*Changed 2026-12-22 (`REQ-UI-025`):* the speed button is hidden by default and shown from Settings → Player buttons;
hiding it sets the speed back to 1x. The control lives in `src/features/player/controls.tsx`.

---

### REQ-PLAY-013: Sleep timer

**Status:** Tested
**Implementation:** `src/features/player/store.ts → SLEEP_MINUTES, setSleepTimer(), seek(), endSong()`, `src/features/player/player.ts → notify`, `src/features/player/controls.tsx → SleepTimerControl`, `src/ui/icons.tsx → MoonIcon`
**Tests:** `src/features/player/store.test.ts`, `e2e/player.spec.ts`

**As a** listener
**I want** playback to stop by itself after a time I choose or after the current song
**So that** I can fall asleep to music without it playing all night

**Acceptance Criteria:**
- [x] The player bar has a sleep timer button with a moon icon, next to the speed button. It opens a menu with 15, 30, 45, 60 and 90 minutes and "After this song", with a check mark at the right end of the current choice.
- [x] Choosing an option starts the timer at once and closes the menu. Choosing another option replaces the running timer and starts counting again from its full time.
- [x] While the timer is on, the button stands out, as Shuffle and Loop do when they are on, and its tooltip shows the time left (such as `Sleep timer: 12:34 left`) or `Sleep timer: after this song`. With the timer off, the tooltip says `Sleep timer: off`.
- [x] While the timer is on, the menu has a "Turn off timer" item that cancels it; playback carries on. There is no such item while the timer is off.
- [x] When a timed timer runs out, a playing song pauses at once and keeps its position, and a message says that the sleep timer paused playback. The timer turns off. The player's Play button continues from that position, as after any pause.
- [x] If a song is loading when a timed timer runs out, it doesn't start: it ends up paused.
- [x] A timed timer counts real time from the moment it was chosen: pausing doesn't stop the count, and neither do seeking, moving to another song or the playback speed (`REQ-PLAY-012`). If nothing is playing when it runs out, it just turns off, with no message.
- [x] If the computer was asleep past the end of a timed timer, playback pauses as soon as the app is running again.
- [x] "After this song": when the current song ends, the next song in the queue becomes current, paused at 0:00, and doesn't start; a message says so and the timer turns off. After the last song, playback stops as usual (`REQ-PLAY-002`). With loop one song on, the song doesn't play again; it stops at 0:00. With loop list on, the last song leads to the first one, paused.
- [x] "After this song" follows the song that is current when it ends: if the user moves to another song with "Next", "Previous", the queue panel or a song list, the timer stays on and applies to that song. Seeking forward past the end from the keyboard counts as the song ending (`REQ-PLAY-010`).
- [x] The timer can be set with or without a song loaded, and whether a song is playing or paused. Setting it never starts playback.
- [x] The timer isn't remembered between sessions: after a reload or reopening the app it is off, and the menu starts with no choice checked. The saved position (`REQ-PLAY-009`) is the one the pause left.

**Notes:** Requested by the user on 2026-11-01; the requirement and its proposed defaults were approved the same day: no fade-out before pausing (it would need volume changes of our own, and "audio effects" are Out of Scope in the overview), no custom duration, no keyboard shortcut (other shortcuts stay removed at the user's request, `REQ-PLAY-010`), and the count not stopping during a pause. "Turn off" means pausing: a web page can't shut down the computer or the browser. The choices start at 15 minutes and go up to 90, on the assumption that this app is for music rather than audiobooks. The time left isn't shown on the button itself because text was too small to read in a button of that size (`REQ-PLAY-012`). The store keeps the end time and compares the clock with it every second, rather than counting ticks, because timers stop while the computer sleeps. A background tab that is playing audio isn't held back by the browser's heavier timer throttling, and a silent one has nothing to pause. After "After this song", the loaded file is still the song that ended, so `seek()` only moves the position of the next song, which Play then starts from. With the app open in two tabs, each tab has its own timer.

*Changed 2026-12-22 (`REQ-UI-025`):* the sleep timer button is hidden by default and shown from Settings → Player buttons;
hiding it turns a running timer off. The control lives in `src/features/player/controls.tsx`.

---

### REQ-PLAY-014: OS media keys and Media Session

**Status:** Tested
**Implementation:** `src/features/player/mediaSession.ts → connectMediaSession()`, `src/features/player/player.ts → Media Session wiring`
**Tests:** `src/features/player/mediaSession.test.ts`, `e2e/media-session.spec.ts`

**As a** listener
**I want** the keyboard's media keys, headset buttons and the operating system's media controls to drive the player
**So that** I can control playback without switching to the browser tab

**Acceptance Criteria:**
- [x] While a song is loaded, the operating system's media controls (such as the Windows media flyout and the browser's media hub) show its title, artist, album and cover art. A song without cover art shows the app icon.
- [x] They update as soon as another song becomes current, and are cleared when the queue is emptied.
- [x] Play/pause media keys play and pause the player, as the Play/Pause button does (`REQ-PLAY-001`), including asking for folder access when needed (`REQ-SRC-003`).
- [x] "Next track" and "Previous track" keys do what the player's Next and Previous buttons do (`REQ-PLAY-002`), following shuffle and loop (`REQ-PLAY-003`, `REQ-PLAY-004`).
- [x] Seeking from the operating system's controls (where it offers a seek bar) moves the song's position, as the player's seek bar does.
- [x] The operating system's controls show the song's position and duration, kept in step with the playback speed (`REQ-PLAY-012`), and whether it is playing or paused.
- [x] The keys work while the browser tab is in the background or the window is minimized.
- [x] A pause from the sleep timer (`REQ-PLAY-013`) shows as paused in the operating system's controls.

**Notes:** Requested 2026-11-05 (tracker item without a Req ID). Uses the browser's Media Session API (`navigator.mediaSession`: `metadata`, `playbackState`, `setPositionState()` and the `play`, `pause`, `previoustrack`, `nexttrack`, `seekto` action handlers). Cover art is passed as an object URL of the cached cover blob, revoked when the song changes. *Defaults:* no `seekbackward` / `seekforward` handlers (no 10-second skip buttons in the OS controls), as the app has no such buttons either; "Previous track" on the first song restarts it, as the button does. **Approved 2026-11-07 (user)** with the proposed defaults.

Implementation decisions (2026-11-07): the media keys go through the player's own actions (`togglePlay`, `next`, `previous`, `seek`), so they behave exactly as the buttons — "Next track" on the last song without loop does nothing, as the disabled Next button; Play/Pause during a load does nothing, as the button (disabled then). A song being loaded shows as playing. The position is reported on every change other than normal playback (seek, pause/play, another song, a new duration or speed), and again if a playing song drifts more than 0.5 s from where the OS expects it; it is cleared with the queue. The title shows at once and the cover once read from the cache; a cover that loads after the song changed is dropped. The app icon is `public/favicon.svg`. Browsers without the Media Session API just go without this feature. Checked by hand only: real media keys, the Windows media flyout, a background tab and a minimized window (automated tests call the same Media Session handlers the browser calls). A restored session (`REQ-PLAY-009`) that has not played yet may not receive media keys until its first play, as browsers only route them to a page that has played audio.

---

_`REQ-PLAY-015` (queue split under Played / Now playing / Next, with "Added" labels) was replaced on 2026-12-22 by
`REQ-PLAY-016` (user request: one list, the playing song highlighted); its number is not reused._

---

### REQ-PLAY-016: Queue as one list

**Status:** Tested
**Implementation:** `src/features/player/PlayerBar.tsx → QueuePanel, QueueEntry`, `src/ui/EqualizerIcon.tsx → EqualizerIcon`, `src/features/player/store.ts` (`added` removed), `src/features/player/session.ts → parseSession()`, `src/ui/styles.css → .queue-cover, .queue-cover-icon`
**Tests:** `src/features/player/store.test.ts`, `e2e/queue.spec.ts`, `e2e/context-menu.spec.ts`

**As a** listener
**I want** the queue panel to be one plain list with the playing song highlighted
**So that** I can see the whole queue at once without headings in the way

**Acceptance Criteria:**
- [x] The queue panel (`REQ-PLAY-002`) is one list in play order, with no headings. Songs above the playing one are
      the ones already played; they look like the others.
- [x] The playing song is highlighted as in song lists (`REQ-UI-014`): semibold, with the playing indicator.
- [x] The panel opens scrolled so the playing song is near the top.
- [x] Hovering a song (or focusing it with the keyboard) turns its cover into a Play icon, showing that a click plays
      it; on the playing song it shows the playing indicator / Pause instead.
- [x] The "Added" labels of `REQ-PLAY-015` are removed; "Play next" and "Add to queue" keep their behavior.
- [x] Dragging to reorder (`REQ-PLAY-007`) and removing (`REQ-PLAY-008`) work as before.

**Notes:** Replaces `REQ-PLAY-015`. Requested 2026-12-22 (user, `task.md`). **Decided 2026-12-22 (user):** played
songs are not dimmed (their place above the current song says it); no "Added" labels. Sessions saved with an
`added` field still load; the field is ignored.
*Implemented 2026-12-22:* the panel opens with the playing song as the second visible row, so the song before it stays in view. Clicking the playing song pauses or resumes it (it used to restart it). The cover overlay is a dark scrim with a white icon, so it reads on any cover in both themes. The equalizer moved to `src/ui/EqualizerIcon.tsx`, shared with the song lists.

---

### REQ-PLAY-017: Remember where the queue was started

**Status:** Tested
**Implementation:** `src/features/player/store.ts → origin, playList()`, `src/features/player/session.ts → SavedSession.origin, parseSession(), keepSongsInLibrary()`, `src/features/library/albumPlayback.ts → albumOrigin(), playFromAlbum(), useAlbumPlayback()`, `src/features/library/AlbumPage.tsx → AlbumPage`
**Tests:** `src/features/player/store.test.ts`, `e2e/album-card.spec.ts`, `e2e/page-header.spec.ts`

**As a** listener
**I want** an album to count as playing only when I started it from that album
**So that** its Play button shows Pause when it should, and not while I listen to a playlist with one of its songs

**Acceptance Criteria:**
- [x] Starting playback from an album (its card, its page's Play or Shuffle, a song row on its page, its
      right-click "Play") remembers that album as where the queue was started. Starting from anywhere else (Songs,
      Favorites, an artist, a playlist, search) clears it.
- [x] An album is playing when it is where the queue was started, the current song is one of its songs, and the
      player is playing (or loading). Adding to the queue, Play next, reordering, shuffle and loop don't change it.
- [x] The album page's Play button (`REQ-LIB-005`) and the album card (`REQ-LIB-012`) use this rule: while the album
      is where the queue was started and its song is current, they pause / resume; otherwise they start the album.
- [x] It is saved with the listening session (`REQ-PLAY-009`); a session saved before this has none.

**Notes:** Requested 2026-12-23 (user, `task.md`). **Decided 2026-12-23 (user):** "playing" only when started from
that album; playing one of its songs from the Songs page doesn't count (Spotify, which the user compared, plays a
searched song in its album, so it does count there). Changes the album page, which used to show Pause whenever the
current song was on the album.

---
