/**
 * Builds the queue for a list that may hold unavailable songs (no folder access, or no longer in the
 * library): those are left out, except the one the user clicked — playing it asks to restore access.
 * When nothing is available, the whole list is queued, so playing it asks for access instead of doing nothing.
 *
 * @requirement REQ-PL-003
 * @requirement REQ-FAV-002
 * @see docs/srs/05-playlists.md
 */
export function queueSkippingUnavailable(
  songIds: readonly string[],
  isUnavailable: (songId: string) => boolean,
  start?: number,
): { songIds: string[]; start: number } {
  const kept: string[] = []
  let startAt = 0
  songIds.forEach((id, index) => {
    if (index === start) startAt = kept.length
    if (index === start || !isUnavailable(id)) kept.push(id)
  })
  if (kept.length === 0) return { songIds: [...songIds], start: 0 }
  return { songIds: kept, start: startAt }
}
