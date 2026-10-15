import Dexie, { type EntityTable } from 'dexie'

export type AudioFormat = 'mp3' | 'm4a' | 'wav' | 'flac'

export interface SourceRecord {
  id: string
  name: string
  handle: FileSystemDirectoryHandle
  order: number
  addedAt: number
  lastScanAt?: number
}

export interface SongRecord {
  /** `${sourceId}:${relPath}` — stable across tag edits (REQ-LIB-001). */
  id: string
  sourceId: string
  relPath: string
  format: AudioFormat
  size: number
  lastModified: number
  title: string
  artist: string
  /** Each artist when the file's tags name several (shown joined with ", "); absent for one artist. */
  artists?: string[]
  album: string
  albumArtist?: string
  /** Normalised album + (albumArtist ?? artist), used for album grouping (REQ-LIB-005). */
  albumKey: string
  track?: number
  disc?: number
  year?: number
  genre?: string
  duration?: number
  coverId?: string
  addedAt: number
}

export interface CoverRecord {
  /** SHA-256 of the image bytes, so each image is stored once (REQ-LIB-003). */
  id: string
  blob: Blob
  mime: string
}

export interface FavoriteRecord {
  songId: string
  addedAt: number
}

export interface PlaylistRecord {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  songIds: string[]
}

export interface SettingRecord {
  key: string
  value: unknown
}

export type LocalTuneDb = Dexie & {
  sources: EntityTable<SourceRecord, 'id'>
  songs: EntityTable<SongRecord, 'id'>
  covers: EntityTable<CoverRecord, 'id'>
  favorites: EntityTable<FavoriteRecord, 'songId'>
  playlists: EntityTable<PlaylistRecord, 'id'>
  settings: EntityTable<SettingRecord, 'key'>
}

export function createDb(name = 'local-tune'): LocalTuneDb {
  const db = new Dexie(name) as LocalTuneDb
  db.version(1).stores({
    sources: 'id, order',
    songs: 'id, sourceId, albumKey, artist, addedAt',
    covers: 'id',
    favorites: 'songId, addedAt',
    playlists: 'id, name',
    settings: 'key',
  })
  // v2: songs.coverId index, to find covers no song uses any more (REQ-SRC-004, REQ-SRC-005).
  db.version(2).stores({
    songs: 'id, sourceId, albumKey, artist, addedAt, coverId',
  })
  return db
}

export const db = createDb()
