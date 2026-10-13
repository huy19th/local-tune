import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { db, type LocalTuneDb, type PlaylistRecord, type SongRecord } from '../../db/schema'
import { formatDuration } from '../../ui/format'
import type { Album } from '../library/grouping'

export interface AddResult {
  /** Songs added to the end of the playlist. */
  added: number
  /** Songs skipped because the playlist already had them. */
  alreadyIn: number
}

export type Result = { ok: true; id: string } | { ok: false; error: string }

export interface PlaylistsState {
  /** Every playlist, sorted by name. */
  playlists: PlaylistRecord[]
  load(): Promise<void>
  /** Creates an empty playlist (REQ-PL-001). */
  create(name: string): Promise<Result>
  rename(id: string, name: string): Promise<Result>
  /** Deletes the playlist — never the song files. */
  remove(id: string): Promise<void>
  /** Adds songs to the end, skipping ones already in the playlist (REQ-PL-002). */
  addSongs(id: string, songIds: readonly string[]): Promise<AddResult>
  removeSong(id: string, songId: string): Promise<void>
  /** Moves the entry at `from` to `to`. */
  move(id: string, from: number, to: number): Promise<void>
}

export interface PlaylistsDeps {
  db: LocalTuneDb
  newId: () => string
  now: () => number
}

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })
const byName = (a: PlaylistRecord, b: PlaylistRecord) => collator.compare(a.name, b.name) || a.createdAt - b.createdAt

/**
 * Checks a playlist name: not empty, and not the name of another playlist (ignoring case and surrounding
 * spaces). Returns the problem, or null when the name is fine.
 */
export function nameProblem(name: string, playlists: readonly PlaylistRecord[], exceptId?: string): string | null {
  const trimmed = name.trim()
  if (!trimmed) return 'Enter a name.'
  const key = trimmed.toLocaleLowerCase()
  if (playlists.some((p) => p.id !== exceptId && p.name.trim().toLocaleLowerCase() === key)) {
    return `There is already a playlist called “${trimmed}”.`
  }
  return null
}

/**
 * @requirement REQ-PL-001
 * @requirement REQ-PL-002
 * @see docs/srs/05-playlists.md
 */
export function createPlaylistsStore(deps: PlaylistsDeps) {
  return createStore<PlaylistsState>()((set, get) => {
    const find = (id: string) => get().playlists.find((p) => p.id === id)

    /** Saves a changed playlist and puts it in the state. */
    const save = async (playlist: PlaylistRecord) => {
      const updated = { ...playlist, updatedAt: deps.now() }
      set({ playlists: get().playlists.map((p) => (p.id === updated.id ? updated : p)).sort(byName) })
      await deps.db.playlists.put(updated)
    }

    return {
      playlists: [],

      async load() {
        set({ playlists: (await deps.db.playlists.toArray()).sort(byName) })
      },

      async create(name) {
        const error = nameProblem(name, get().playlists)
        if (error) return { ok: false, error }
        const now = deps.now()
        const playlist: PlaylistRecord = { id: deps.newId(), name: name.trim(), createdAt: now, updatedAt: now, songIds: [] }
        await deps.db.playlists.add(playlist)
        set({ playlists: [...get().playlists, playlist].sort(byName) })
        return { ok: true, id: playlist.id }
      },

      async rename(id, name) {
        const playlist = find(id)
        if (!playlist) return { ok: false, error: 'This playlist no longer exists.' }
        const error = nameProblem(name, get().playlists, id)
        if (error) return { ok: false, error }
        await save({ ...playlist, name: name.trim() })
        return { ok: true, id }
      },

      async remove(id) {
        set({ playlists: get().playlists.filter((p) => p.id !== id) })
        await deps.db.playlists.delete(id)
      },

      async addSongs(id, songIds) {
        const playlist = find(id)
        if (!playlist) return { added: 0, alreadyIn: 0 }
        const present = new Set(playlist.songIds)
        const toAdd: string[] = []
        for (const songId of songIds) {
          if (present.has(songId)) continue
          present.add(songId)
          toAdd.push(songId)
        }
        if (toAdd.length) await save({ ...playlist, songIds: [...playlist.songIds, ...toAdd] })
        return { added: toAdd.length, alreadyIn: songIds.length - toAdd.length }
      },

      async removeSong(id, songId) {
        const playlist = find(id)
        if (!playlist?.songIds.includes(songId)) return
        await save({ ...playlist, songIds: playlist.songIds.filter((s) => s !== songId) })
      },

      async move(id, from, to) {
        const playlist = find(id)
        if (!playlist || from === to) return
        const songIds = [...playlist.songIds]
        const [moved] = songIds.splice(from, 1)
        if (moved === undefined) return
        songIds.splice(to, 0, moved)
        await save({ ...playlist, songIds })
      },
    }
  })
}

/**
 * What to tell the user after adding songs to a playlist (REQ-PL-002: the app says when a song is already in it).
 * `title` is the song's title when exactly one song was offered.
 */
export function addedMessage(playlistName: string, result: AddResult, title?: string): string {
  const { added, alreadyIn } = result
  const total = added + alreadyIn
  const songs = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'song' : 'songs'}`
  if (total === 1 && title !== undefined) {
    return added ? `Added “${title}” to “${playlistName}”.` : `“${title}” is already in “${playlistName}”.`
  }
  if (added === 0) return `${total === 1 ? 'That song is' : `All ${songs(total)} are`} already in “${playlistName}”.`
  if (alreadyIn === 0) return `Added ${songs(added)} to “${playlistName}”.`
  return `Added ${songs(added)} to “${playlistName}” (${alreadyIn.toLocaleString()} already in it).`
}

/**
 * "3 songs · 12:40" — the count includes songs no longer in the library; the duration counts those still in it.
 *
 * @requirement REQ-PL-003
 * @see docs/srs/05-playlists.md
 */
export function playlistSummary(playlist: PlaylistRecord, songById: ReadonlyMap<string, SongRecord>): string {
  const count = playlist.songIds.length
  const duration = playlist.songIds.reduce((total, id) => total + (songById.get(id)?.duration ?? 0), 0)
  return `${count.toLocaleString()} ${count === 1 ? 'song' : 'songs'} · ${formatDuration(duration)}`
}

/**
 * The album covers a playlist's card shows: the albums of its songs still in the library, in playlist order.
 * With 4 albums or more, the covers of the first 4 (a 2×2 mosaic); with fewer, only the first song's album
 * cover; none for a playlist with no song in the library. An album without cover art gives `undefined`.
 *
 * @requirement REQ-PL-001
 * @see docs/srs/05-playlists.md
 */
export function playlistCoverIds(
  playlist: PlaylistRecord,
  songById: ReadonlyMap<string, SongRecord>,
  albumByKey: ReadonlyMap<string, Album>,
): (string | undefined)[] {
  const albumKeys = new Set<string>()
  for (const id of playlist.songIds) {
    const song = songById.get(id)
    if (song) albumKeys.add(song.albumKey)
    if (albumKeys.size === 4) break
  }
  const keys = [...albumKeys]
  return (keys.length < 4 ? keys.slice(0, 1) : keys).map((key) => albumByKey.get(key)?.coverId)
}

export const playlistsStore = createPlaylistsStore({ db, newId: () => crypto.randomUUID(), now: () => Date.now() })

export function usePlaylists<T>(selector: (state: PlaylistsState) => T): T {
  return useStore(playlistsStore, selector)
}
