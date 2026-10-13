import type { LocalTuneDb } from '../../db/schema'

/**
 * Start of the ID of every song from a source: song IDs are `${sourceId}:${relPath}` (REQ-LIB-001).
 * Lets favorites and playlist entries be matched to their source even after the song left the index.
 */
export const songIdPrefix = (sourceId: string) => `${sourceId}:`

/**
 * Deletes songs from the library index, plus the covers that no song uses any more. `extraCoverIds` are
 * other covers that may have lost their last song (e.g. a changed file whose cover changed). Joins the
 * caller's transaction if there is one.
 *
 * @requirement REQ-SRC-004
 * @requirement REQ-SRC-005
 * @see docs/srs/01-source.md
 */
export async function deleteSongs(db: LocalTuneDb, ids: readonly string[], extraCoverIds: Iterable<string> = []) {
  await db.transaction('rw', db.songs, db.covers, async () => {
    const songs = await db.songs.bulkGet([...ids])
    await db.songs.bulkDelete([...ids])
    const candidates = new Set(extraCoverIds)
    for (const song of songs) if (song?.coverId) candidates.add(song.coverId)
    for (const coverId of candidates) {
      if (!(await db.songs.where('coverId').equals(coverId).first())) await db.covers.delete(coverId)
    }
  })
}
