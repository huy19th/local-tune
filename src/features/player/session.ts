/** The queue as saved between sessions. The playing position is saved apart, so saving it stays cheap. */
export interface SavedSession {
  /** The list as it was given, before shuffling. */
  list: string[]
  /** For each queue position, the song's position in `list`. */
  positions: number[]
  /** Position of the current song in the queue. */
  index: number
  /** Positions in `list` of the songs added with Play next or Add to queue that haven't played (REQ-PLAY-015). */
  added: number[]
}

const isSongId = (value: unknown) => typeof value === 'string'

/**
 * Reads a saved session; null when there is none or it is unreadable.
 *
 * @requirement REQ-PLAY-009
 * @requirement REQ-PLAY-015
 * @see docs/srs/03-playback.md
 */
export function parseSession(value: unknown): SavedSession | null {
  if (typeof value !== 'object' || value === null) return null
  const { list, positions, index, added } = value as Partial<SavedSession>
  if (!Array.isArray(list) || !list.every(isSongId)) return null
  if (!Array.isArray(positions) || positions.length !== list.length) return null
  if (!positions.every((p) => Number.isInteger(p) && p >= 0 && p < list.length)) return null
  if (!Number.isInteger(index) || index! < 0 || index! >= positions.length) return null
  // Sessions saved before REQ-PLAY-015 have no labels.
  const labels = Array.isArray(added) ? added.filter((p) => Number.isInteger(p) && p >= 0 && p < list.length) : []
  return { list, positions, index: index!, added: labels }
}

/**
 * Leaves out songs that are no longer in the library. Null when the current song is one of them: that
 * session is not resumed.
 *
 * @requirement REQ-PLAY-009
 * @see docs/srs/03-playback.md
 */
export function keepSongsInLibrary(session: SavedSession, inLibrary: ReadonlySet<string>): SavedSession | null {
  const { list, positions, index, added } = session
  if (!inLibrary.has(list[positions[index]!]!)) return null
  let kept = 0
  const moved = list.map((id) => (inLibrary.has(id) ? kept++ : -1))
  return {
    list: list.filter((id) => inLibrary.has(id)),
    positions: positions.map((p) => moved[p]!).filter((p) => p >= 0),
    index: positions.slice(0, index).filter((p) => moved[p]! >= 0).length,
    added: added.map((p) => moved[p]!).filter((p) => p >= 0),
  }
}
