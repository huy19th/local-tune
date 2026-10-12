import type { AccessState } from '../../platform/permissions'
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
            <span className="source-name">{source.name}</span>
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
