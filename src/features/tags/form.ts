import type { AudioFormat } from '../../db/schema'

/**
 * Form logic for the tag editor: the fields it shows, validation, and how a save changes the file's tags.
 * Pure, so it is unit-tested without taglib or a file.
 */

export const TAG_FIELDS = [
  { key: 'title', label: 'Title' },
  { key: 'artist', label: 'Artist' },
  { key: 'album', label: 'Album' },
  { key: 'albumArtist', label: 'Album artist' },
  { key: 'genre', label: 'Genre' },
  { key: 'track', label: 'Track', max: 9999 },
  { key: 'disc', label: 'Disc', max: 999 },
  { key: 'year', label: 'Year', max: 9999 },
] as const

export type TagField = (typeof TAG_FIELDS)[number]['key']

/** The form's values, as typed. */
export type TagValues = Record<TagField, string>

/**
 * A file's tags as taglib's property map: format-independent keys (`title`, `albumArtist`, `trackNumber`,
 * `date`…), each with its values. Writing the map back replaces the file's tags: a key left out is removed.
 */
export type PropertyMap = Record<string, string[] | undefined>

/** Property keys of the text fields (the same names as the fields). */
const TEXT_KEYS = ['title', 'artist', 'album', 'albumArtist', 'genre'] as const

/** Property keys of the number fields; track and disc may hold a total too ("3/12"). */
const NUMBER_KEYS = { track: 'trackNumber', disc: 'discNumber', year: 'date' } as const

/**
 * The tags a save changes. An empty string or 0 removes the tag. `lyrics` is written apart from the property map
 * (REQ-LYR-003).
 */
export type TagChanges = Partial<Record<(typeof TEXT_KEYS)[number] | 'lyrics', string> & Record<keyof typeof NUMBER_KEYS, number>>

/**
 * Formats the editor can write. WAV is read-only: taglib also rewrites its RIFF INFO chunk, which garbles
 * non-Latin text in apps that read only that chunk (spike S2, open question 2).
 *
 * @requirement REQ-TAG-002
 * @see docs/srs/06-tags.md
 */
export const EDITABLE_FORMATS: ReadonlySet<AudioFormat> = new Set(['mp3', 'm4a', 'flac'])

/** The leading number of "3", "3/12" or "2021-05-01"; '' when there is none. */
const leadingNumber = (value: string | undefined) => {
  const n = parseInt(value ?? '', 10)
  return n > 0 ? String(n) : ''
}

/** The form's starting values. A tag with several values (e.g. two artists) shows them joined with "; ". */
export function valuesOf(props: PropertyMap): TagValues {
  const values = {} as TagValues
  for (const key of TEXT_KEYS) values[key] = (props[key] ?? []).filter((v) => v.trim()).join('; ')
  for (const [field, key] of Object.entries(NUMBER_KEYS)) values[field as keyof typeof NUMBER_KEYS] = leadingNumber(props[key]?.[0])
  return values
}

/**
 * Problems to show next to the fields; empty when the values can be saved.
 *
 * @requirement REQ-TAG-001
 * @see docs/srs/06-tags.md
 */
export function problemsOf(values: TagValues): Partial<Record<TagField, string>> {
  const problems: Partial<Record<TagField, string>> = {}
  for (const field of TAG_FIELDS) {
    if (!('max' in field)) continue
    const value = values[field.key].trim()
    if (value === '') continue
    if (!/^\d+$/.test(value) || Number(value) < 1 || Number(value) > field.max) {
      problems[field.key] = `${field.label} must be a whole number from 1 to ${field.max}, or empty.`
    }
  }
  return problems
}

/**
 * The tags to write: only those the user changed, so tags the form leaves alone keep their exact stored
 * form (several values, padding, a full date…).
 *
 * @requirement REQ-TAG-001
 * @see docs/srs/06-tags.md
 */
export function changesOf(initial: TagValues, values: TagValues): TagChanges {
  const changes: TagChanges = {}
  for (const field of TAG_FIELDS) {
    const value = values[field.key].trim()
    if (value === initial[field.key].trim()) continue
    if (field.key in NUMBER_KEYS) changes[field.key as keyof typeof NUMBER_KEYS] = value === '' ? 0 : Number(value)
    else changes[field.key as (typeof TEXT_KEYS)[number]] = value
  }
  return changes
}

/**
 * The file's property map with the changes made. Every other tag is passed on as it is. A removed tag is
 * left out of the map — the only way TagLib drops it in every format (an empty value leaves an empty ID3v2
 * frame). A new track or disc number keeps the stored total ("3/12" → "5/12"); removing it removes the total.
 *
 * @requirement REQ-TAG-001
 * @requirement REQ-TAG-002
 * @see docs/srs/06-tags.md
 */
export function withChanges(props: PropertyMap, changes: TagChanges): PropertyMap {
  const next = { ...props }
  for (const key of TEXT_KEYS) {
    const value = changes[key]
    if (value === undefined) continue
    if (value === '') delete next[key]
    else next[key] = [value]
  }
  for (const [field, key] of Object.entries(NUMBER_KEYS)) {
    const value = changes[field as keyof typeof NUMBER_KEYS]
    if (value === undefined) continue
    const total = key === 'trackNumber' ? 'totalTracks' : key === 'discNumber' ? 'totalDiscs' : undefined
    if (value === 0) {
      delete next[key]
      if (total) delete next[total]
      continue
    }
    const stored = next[key]?.[0] ?? ''
    next[key] = [total && stored.includes('/') ? `${value}${stored.slice(stored.indexOf('/'))}` : String(value)]
  }
  return next
}

/** What a tag reader found in the written file, in the shape of music-metadata's `common`. */
export interface ReadBack {
  title?: string
  artist?: string
  album?: string
  albumartist?: string
  genre?: string[]
  year?: number
  track: { no: number | null }
  disk: { no: number | null }
  lyrics?: unknown[]
}

/**
 * The first changed tag that doesn't read back as written, or null when all of them do.
 *
 * @requirement REQ-TAG-002
 * @see docs/srs/06-tags.md
 */
export function mismatchOf(changes: TagChanges, read: ReadBack): string | null {
  const expected: [string, string | number | undefined, unknown][] = [
    ['title', changes.title, read.title],
    ['artist', changes.artist, read.artist],
    ['album', changes.album, read.album],
    ['album artist', changes.albumArtist, read.albumartist],
    ['genre', changes.genre, read.genre?.[0]],
    ['year', changes.year, read.year],
    ['track', changes.track, read.track.no],
    ['disc', changes.disc, read.disk.no],
  ]
  // Lyrics: only whether they are there, as the reader reshapes LRC text.
  if (changes.lyrics !== undefined && (changes.lyrics === '') !== !read.lyrics?.length) return 'lyrics'
  for (const [name, written, found] of expected) {
    if (written === undefined) continue
    const removed = written === '' || written === 0
    if (removed ? found != null : found !== written) return name
  }
  return null
}
