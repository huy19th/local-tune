# Favorites — Software Requirements

Prefix ID: `REQ-FAV-*`

---

### REQ-FAV-001: Mark a song as favorite

**Status:** Draft
**Implementation:** _(none yet)_
**Tests:** _(none yet)_

**As a** listener
**I want** to mark songs I like as favorites
**So that** I can find them quickly later

**Acceptance Criteria:**
- [ ] A favorite (heart) toggle is on each song row and in the player bar.
- [ ] Toggling updates the song everywhere it is shown, right away.
- [ ] Favorites are stored in IndexedDB by song identity (`REQ-LIB-001`) and survive a reload.
- [ ] Editing a song's tags does not remove it from favorites.

**Notes:** Assumes favorites are separate from playlists — see open question 3 in `00-overview.md`.

---

### REQ-FAV-002: Favorites view

**Status:** Draft
**Implementation:** _(none yet)_
**Tests:** _(none yet)_

**As a** listener
**I want** a page listing all my favorite songs
**So that** I can play just the songs I like

**Acceptance Criteria:**
- [ ] Lists all favorite songs, most recently favorited first by default.
- [ ] "Play all" plays the favorites as a queue (`REQ-PLAY-002`).
- [ ] Unfavoriting a song removes it from this list.
- [ ] Favorites whose file is unavailable (no permission, source removed, file deleted) are shown as unavailable instead of silently disappearing.
- [ ] When there are no favorites, the page explains how to add them.

**Notes:** —

---
