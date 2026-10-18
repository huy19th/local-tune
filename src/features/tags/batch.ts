import type { CoverImage } from './cover'
import { changesOf, problemsOf, TAG_FIELDS, type TagChanges, type TagValues } from './form'

/**
 * Form logic for editing several songs at once: the fields shown, values shared by every song, and the
 * changes a save makes. Pure, so it is unit-tested without taglib or a file.
 */

/** Title and track number are per song, so batch editing leaves them out. */
export const BATCH_FIELDS = TAG_FIELDS.filter((f) => f.key !== 'title' && f.key !== 'track')

export type BatchField = (typeof BATCH_FIELDS)[number]['key']

/** The form's values, as typed. */
export type BatchValues = Record<BatchField, string>

/** Each field's value when it is the same in every song; null when the songs differ ("Multiple values"). */
export type SharedValues = Record<BatchField, string | null>

/**
 * The values the songs share. `values` are each song's form values (`valuesOf()`); at least one.
 *
 * @requirement REQ-TAG-004
 * @see docs/srs/06-tags.md
 */
export function sharedValuesOf(values: readonly TagValues[]): SharedValues {
  const shared = {} as SharedValues
  for (const { key } of BATCH_FIELDS) {
    const first = values[0]?.[key].trim() ?? ''
    shared[key] = values.every((v) => v[key].trim() === first) ? first : null
  }
  return shared
}

/** The form's starting values: a shared value, or empty for "Multiple values". */
export const batchValuesOf = (shared: SharedValues): BatchValues =>
  Object.fromEntries(BATCH_FIELDS.map(({ key }) => [key, shared[key] ?? ''])) as BatchValues

/** The batch values as a whole form, so the one-song logic applies; title and track stay empty. */
const asTagValues = (values: Record<BatchField, string>): TagValues => ({ title: '', track: '', ...values })

/**
 * Problems to show next to the fields; empty when the values can be saved. Same rules as one song.
 *
 * @requirement REQ-TAG-004
 * @see docs/srs/06-tags.md
 */
export const batchProblemsOf = (values: BatchValues) =>
  problemsOf(asTagValues(values)) as Partial<Record<BatchField, string>>

/**
 * The tags to write into every song: only the fields the user changed. A field left at "Multiple values"
 * (still empty) changes nothing; emptying a shared value removes the tag from every song.
 *
 * @requirement REQ-TAG-004
 * @see docs/srs/06-tags.md
 */
export function batchChangesOf(shared: SharedValues, values: BatchValues): TagChanges {
  return changesOf(asTagValues(batchValuesOf(shared)), asTagValues(values))
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, i) => byte === b[i])

/**
 * Folds one more song's cover into the shared one: the cover when every song so far has the same one (byte
 * for byte, or all none), 'multiple' once two differ. Start from `undefined` (no songs yet).
 *
 * @requirement REQ-TAG-004
 * @see docs/srs/06-tags.md
 */
export function sharedCoverOf(
  shared: CoverImage | null | 'multiple' | undefined,
  cover: CoverImage | null,
): CoverImage | null | 'multiple' {
  if (shared === undefined) return cover
  if (shared === 'multiple') return 'multiple'
  if (shared === null || cover === null) return shared === cover ? null : 'multiple'
  return sameBytes(shared.data, cover.data) ? shared : 'multiple'
}

/** "1 song" / "12 songs". */
export const songCount = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'song' : 'songs'}`

/** What a batch save did, for the message after it. */
export interface BatchResult {
  saved: number
  /** Songs whose format can't be written (WAV). */
  readOnly: number
  /** Songs in folders the user didn't let Local Tune change. */
  refused: number
  /** Songs not reached because the user stopped the save. */
  stopped: number
  failed: { title: string; reason: string }[]
}

/**
 * The message after a batch save, e.g. "Saved tags of 12 songs. 1 WAV song was skipped."
 *
 * @requirement REQ-TAG-004
 * @see docs/srs/06-tags.md
 */
export function batchSummaryOf(result: BatchResult): string {
  const parts = [`Saved tags of ${songCount(result.saved)}.`]
  const was = (n: number) => (n === 1 ? 'was' : 'were')
  if (result.failed.length) parts.push(`${songCount(result.failed.length)} couldn't be saved.`)
  if (result.refused) parts.push(`${songCount(result.refused)} in folders Local Tune may not change ${was(result.refused)} skipped.`)
  if (result.readOnly) {
    parts.push(`${result.readOnly.toLocaleString()} WAV ${result.readOnly === 1 ? 'song' : 'songs'} ${was(result.readOnly)} skipped.`)
  }
  if (result.stopped) parts.push(`Stopped before the last ${songCount(result.stopped)}.`)
  return parts.join(' ')
}
