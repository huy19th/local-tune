import { useSources } from '../sources/store'
import { SongTable } from './SongTable'
import { useLibrary } from './store'
import { AddFolderPrompt } from './TrackList'

/**
 * Every song in the library.
 *
 * @requirement REQ-LIB-004
 * @see docs/srs/02-library.md
 */
export function SongsView() {
  const songs = useLibrary((s) => s.songs)
  const hasSources = useSources((s) => s.sources.length > 0)
  const scanning = useLibrary((s) => Object.values(s.bySource).some((l) => l.scanning))

  if (!hasSources) return <AddFolderPrompt headingId="songs-heading" title="Songs" what="songs" />

  return (
    <SongTable
      songs={songs}
      title="Songs"
      headingId="songs-heading"
      listLabel="Songs"
      status={scanning ? ' · scanning…' : undefined}
      empty={<p className="muted">{scanning ? 'Scanning your music…' : 'No songs found in your music folders.'}</p>}
    />
  )
}
