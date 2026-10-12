import type { AccessState } from '../../platform/permissions'
import { useLibrary, type SourceLibrary } from '../library/store'
import { sourcesStore, useSources } from './store'
import { Welcome } from './Welcome'

const ACCESS_LABEL: Record<AccessState, string> = {
  granted: 'Available',
  prompt: 'Needs access',
  denied: 'Access denied',
}

/**
 * @requirement REQ-SRC-001
 * @requirement REQ-SRC-003
 * @see docs/srs/01-source.md
 */
export function SourcesView() {
  const status = useSources((s) => s.status)
  const sources = useSources((s) => s.sources)
  const library = useLibrary((s) => s.bySource)
  const { addFolder, restoreAccess } = sourcesStore.getState()

  if (status === 'ready' && sources.length === 0) return <Welcome onChooseFolder={() => void addFolder()} />

  return (
    <section aria-labelledby="sources-heading">
      <header className="view-header">
        <h1 id="sources-heading">Sources</h1>
        <button type="button" className="primary" onClick={() => void addFolder()}>
          Add folder
        </button>
      </header>

      <ul className="source-list" aria-label="Music sources">
        {sources.map((source) => (
          <li key={source.id} className="source-item">
            <span className="source-main">
              <span className="source-name">{source.name}</span>
              <span className="source-detail muted">{libraryDetail(library[source.id])}</span>
            </span>
            <span className={`badge badge-${source.access}`}>{ACCESS_LABEL[source.access]}</span>
            {source.access !== 'granted' && (
              <button type="button" onClick={() => void restoreAccess([source.id])}>
                {source.access === 'denied' ? 'Try again' : 'Allow access'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`

/**
 * Song count from the cached index, or scan progress while scanning.
 *
 * @requirement REQ-LIB-003
 * @see docs/srs/02-library.md
 */
function libraryDetail(library: SourceLibrary | undefined): string {
  if (!library) return plural(0, 'song')
  const { scanning, lastScan, error, songCount } = library
  if (scanning) return `Scanning… ${plural(scanning.songsFound, 'song')} found`
  const parts = [plural(songCount, 'song')]
  if (lastScan?.skipped) parts.push(`${plural(lastScan.skipped, 'file')} couldn't be read`)
  if (error) parts.push(`scan failed: ${error}`)
  return parts.join(' · ')
}
