# Traceability Matrix

Source of truth for where each requirement is implemented, where it is tested, and its status.
Always update it together with the matching SRS module file — the two must never disagree.

| Req ID | Summary | File/Module | Method/Function | Test file | Status |
|---|---|---|---|---|---|
| REQ-SRC-001 | Add a folder as music source | `src/platform/fs.ts`, `src/features/sources/store.ts`, `src/features/sources/SourcesView.tsx` | `pickDirectory()`, `addFolder()`, `SourcesView` | `src/features/sources/store.test.ts`, `e2e/sources.spec.ts`, `e2e/library.spec.ts` | Tested |
| REQ-SRC-002 | Remember the list of added folders | `src/features/sources/repo.ts`, `src/features/sources/store.ts` | `dexieSourceRepo()`, `load()` | `src/features/sources/repo.test.ts`, `src/features/sources/store.test.ts`, `e2e/sources.spec.ts` | Tested |
| REQ-SRC-003 | Restore folder permission | `src/platform/permissions.ts`, `src/features/sources/store.ts`, `src/features/sources/AccessBanner.tsx` | `queryReadAccess()`, `requestReadAccess()`, `restoreAccess()`, `AccessBanner`, `ensureAccess()` | `src/features/sources/store.test.ts`, `e2e/sources.spec.ts`, `src/features/player/store.test.ts`, `e2e/player.spec.ts` | In Progress |
| REQ-SRC-004 | Remove a music source | | | | Draft |
| REQ-SRC-005 | Rescan a music source | | | | Draft |
| REQ-SRC-006 | Welcome screen when there are no music sources | `src/features/sources/Welcome.tsx`, `src/features/sources/SourcesView.tsx`, `src/app/Shell.tsx` | `Welcome`, `SourcesView`, `Shell` | `e2e/welcome.spec.ts`, `src/app/App.test.tsx` | Tested |
| REQ-LIB-001 | Detect supported audio files (mp3, m4a, wav, flac) | `src/features/library/scanner.ts`, `src/workers/scan.worker.ts`, `src/features/library/store.ts` | `audioFormatOf()`, `walkAudioFiles()`, `scanSource()` | `src/features/library/scanner.test.ts`, `src/features/library/store.test.ts`, `e2e/library.spec.ts` | Tested |
| REQ-LIB-002 | Read song metadata | `src/features/library/scanner.ts` | `readSong()` | `src/features/library/scanner.test.ts`, `e2e/library.spec.ts` | Tested |
| REQ-LIB-003 | Cache the library index | `src/features/library/scanner.ts`, `src/features/library/store.ts` | `scanSource()`, `loadCounts()`, `scanUnscanned()` | `src/features/library/scanner.test.ts`, `src/features/library/store.test.ts`, `e2e/library.spec.ts` | In Progress |
| REQ-LIB-004 | Songs view | `src/features/library/SongsView.tsx`, `src/features/library/sort.ts`, `src/features/library/store.ts`, `src/features/library/TrackList.tsx` | `SongsView`, `sortSongs()`, `loadSongs()`, `SongActions` | `src/features/library/sort.test.ts`, `e2e/player.spec.ts`, `e2e/favorites.spec.ts`, `e2e/playlists.spec.ts` | In Progress |
| REQ-LIB-005 | Albums view | `src/features/library/grouping.ts`, `src/features/library/store.ts`, `src/features/library/AlbumsView.tsx`, `src/features/library/AlbumPage.tsx`, `src/features/library/TrackList.tsx`, `src/app/navigation.ts` | `groupAlbums()`, `useAlbums()`, `AlbumsView`, `AlbumCard`, `AlbumPage`, `TrackList`, `navigationStore` | `src/features/library/grouping.test.ts`, `e2e/albums-artists.spec.ts` | Tested |
| REQ-LIB-006 | Artists view | `src/features/library/grouping.ts`, `src/features/library/store.ts`, `src/features/library/ArtistsView.tsx`, `src/features/library/ArtistPage.tsx`, `src/features/library/TrackList.tsx` | `groupArtists()`, `useArtists()`, `ArtistsView`, `ArtistPage`, `TrackList` | `src/features/library/grouping.test.ts`, `e2e/albums-artists.spec.ts` | Tested |
| REQ-PLAY-001 | Play a song | `src/features/player/store.ts`, `src/features/player/player.ts`, `src/features/player/PlayerBar.tsx`, `src/platform/fs.ts` | `createPlayerStore()`, `playerStore`, `PlayerBar`, `getFileAt()` | `src/features/player/store.test.ts`, `e2e/player.spec.ts` | Tested |
| REQ-PLAY-002 | Play queue | `src/features/player/store.ts`, `src/features/player/PlayerBar.tsx` | `playList()`, `next()`, `previous()`, `jumpTo()`, `QueuePanel` | `src/features/player/store.test.ts`, `e2e/player.spec.ts` | Tested |
| REQ-FAV-001 | Mark a song as favorite | `src/features/favorites/store.ts`, `src/features/favorites/FavoriteButton.tsx`, `src/features/library/TrackList.tsx`, `src/features/library/SongsView.tsx`, `src/features/player/PlayerBar.tsx` | `createFavoritesStore()`, `useIsFavorite()`, `FavoriteButton`, `SongActions`, `SongsView`, `PlayerBar` | `src/features/favorites/store.test.ts`, `e2e/favorites.spec.ts` | Tested |
| REQ-FAV-002 | Favorites view | `src/features/favorites/FavoritesView.tsx`, `src/features/player/queue.ts`, `src/features/library/helpers.ts` | `FavoritesView`, `queueSkippingUnavailable()`, `playSkippingUnavailable()`, `useIsIdUnavailable()` | `src/features/player/queue.test.ts`, `e2e/favorites.spec.ts` | Tested |
| REQ-PL-001 | Create, rename and delete playlists | `src/features/playlists/store.ts`, `src/features/playlists/PlaylistsView.tsx`, `src/features/playlists/PlaylistPage.tsx`, `src/app/Shell.tsx`, `src/app/navigation.ts`, `src/ui/Dialog.tsx` | `createPlaylistsStore()`, `nameProblem()`, `PlaylistsView`, `NewPlaylistButton`, `PlaylistPage`, `Shell`, `navigationStore`, `NameDialog`, `ConfirmDialog` | `src/features/playlists/store.test.ts`, `e2e/playlists.spec.ts` | Tested |
| REQ-PL-002 | Add, remove and reorder songs in a playlist | `src/features/playlists/store.ts`, `src/features/playlists/AddToPlaylistMenu.tsx`, `src/features/library/TrackList.tsx`, `src/features/library/SongsView.tsx`, `src/features/library/AlbumPage.tsx`, `src/features/library/ArtistPage.tsx`, `src/features/playlists/PlaylistPage.tsx`, `src/ui/toastStore.ts` | `addSongs()`, `removeSong()`, `move()`, `addedMessage()`, `AddToPlaylistMenu`, `SongActions`, `SongsView`, `PlaylistRow`, `showToast()` | `src/features/playlists/store.test.ts`, `e2e/playlists.spec.ts` | Tested |
| REQ-PL-003 | Play a playlist | `src/features/playlists/PlaylistPage.tsx`, `src/features/playlists/store.ts`, `src/features/player/queue.ts`, `src/features/library/helpers.ts` | `PlaylistPage`, `playlistSummary()`, `queueSkippingUnavailable()`, `playSkippingUnavailable()`, `useIsIdUnavailable()` | `src/features/player/queue.test.ts`, `e2e/playlists.spec.ts` | Tested |
| REQ-TAG-001 | Edit a song's tags | | | | Draft |
| REQ-TAG-002 | Safe write-back of tags | | | | Draft |
| REQ-NFR-001 | Browser compatibility | `src/platform/support.ts`, `src/ui/UnsupportedBrowser.tsx` | `getMissingFeatures()`, `UnsupportedBrowser` | `src/platform/support.test.ts`, `src/app/App.test.tsx`, `e2e/unsupported-browser.spec.ts` | In Progress |
| REQ-NFR-002 | Fully local and private | | | | Draft |
| REQ-NFR-003 | Large-library performance | | | | Draft |

<!--
Valid statuses: Draft | Approved | In Progress | Implemented | Tested
Rule: whenever a requirement is added or changed in a module file, add or change its row here.
-->
