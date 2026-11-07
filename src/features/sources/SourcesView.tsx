import { useState } from 'react'
import { ViewHeading } from '../../app/ViewHeading'
import type { AccessState } from '../../platform/permissions'
import { ConfirmDialog } from '../../ui/Dialog'
import { showToast } from '../../ui/toastStore'
import { libraryStore, useLibrary, type SourceLibrary } from '../library/store'
import { sourcesStore, useSources, type Source } from './store'
import { Welcome } from './Welcome'

const ACCESS_LABEL: Record<AccessState, string> = {
  granted: 'Available',
  prompt: 'Needs access',
  denied: 'Access denied',
}

/**
 * @requirement REQ-SRC-001
 * @requirement REQ-SRC-003
 * @requirement REQ-SRC-004
 * @requirement REQ-SRC-005
 * @requirement REQ-SRC-007
 * @see docs/srs/01-source.md
 */
export function SourcesView() {
  const status = useSources((s) => s.status)
  const sources = useSources((s) => s.sources)
  const pendingFolder = useSources((s) => s.pendingFolder)
  const library = useLibrary((s) => s.bySource)
  const { chooseFolder, restoreAccess } = sourcesStore.getState()
  const [removing, setRemoving] = useState<Source | null>(null)

  if (status === 'ready' && sources.length === 0) return <Welcome onChooseFolder={() => void chooseFolder()} />

  const current = sources[0]

  return (
    <section aria-labelledby="sources-heading">
      <header className="view-header">
        <ViewHeading view="Sources" id="sources-heading" />
        <div className="view-actions">
          <button type="button" className="primary" onClick={() => void chooseFolder()}>
            Change folder
          </button>
        </div>
      </header>

      <ul className="source-list" aria-label="Music sources">
        {sources.map((source) => (
          <li key={source.id} className="source-item">
            <span className="source-main">
              <span className="source-name">{source.name}</span>
              <span className="source-detail muted">{libraryDetail(library[source.id])}</span>
            </span>
            <span className={`badge badge-${source.access}`}>{ACCESS_LABEL[source.access]}</span>
            {source.access === 'granted' ? (
              <button
                type="button"
                aria-label={`Rescan ${source.name}`}
                disabled={Boolean(library[source.id]?.scanning)}
                onClick={() => void libraryStore.getState().scanSource(source.id, source.handle)}
              >
                Rescan
              </button>
            ) : (
              <button type="button" onClick={() => void restoreAccess([source.id])}>
                {source.access === 'denied' ? 'Try again' : 'Allow access'}
              </button>
            )}
            <button type="button" aria-label={`Remove ${source.name}`} onClick={() => setRemoving(source)}>
              Remove
            </button>
          </li>
        ))}
      </ul>

      {removing && (
        <ConfirmDialog
          title={`Remove “${removing.name}”?`}
          message={removeMessage(library[removing.id]?.songCount ?? 0)}
          confirmLabel="Remove"
          onConfirm={async () => {
            if (await sourcesStore.getState().removeSource(removing.id)) showToast(`Removed “${removing.name}”.`)
          }}
          onClose={() => setRemoving(null)}
        />
      )}

      {pendingFolder && current && (
        <ConfirmDialog
          title={`Change the music folder to “${pendingFolder.name}”?`}
          message={changeMessage(current.name, pendingFolder.name)}
          confirmLabel="Change folder"
          onConfirm={async () => {
            if (await sourcesStore.getState().confirmChangeFolder()) showToast(`Music folder changed to “${pendingFolder.name}”.`)
          }}
          onClose={() => sourcesStore.getState().cancelChangeFolder()}
        />
      )}
    </section>
  )
}

function changeMessage(from: string, to: string): string {
  return (
    `Songs at the same place inside “${to}” keep their favorites and playlist entries. ` +
    `The other songs of “${from}” leave your library; their favorites and playlist entries are kept. ` +
    'The files on your computer are not changed.'
  )
}

const plural = (n: number, word: string) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`

function removeMessage(songCount: number): string {
  const unchanged = 'The files on your computer are not changed.'
  if (songCount === 0) return `It has no songs in your library. ${unchanged}`
  const songs = songCount === 1 ? 'Its song leaves' : `Its ${plural(songCount, 'song')} leave`
  return `${songs} your library and ${songCount === 1 ? 'is' : 'are'} taken out of your favorites and playlists. ${unchanged}`
}

/**
 * Song count from the cached index, or scan progress while scanning; after a rescan, what changed.
 *
 * @requirement REQ-LIB-003
 * @requirement REQ-SRC-005
 * @see docs/srs/02-library.md
 */
function libraryDetail(library: SourceLibrary | undefined): string {
  if (!library) return plural(0, 'song')
  const { scanning, lastScan, error, songCount } = library
  if (scanning) return `Scanning… ${plural(scanning.filesSeen, 'file')} scanned · ${plural(scanning.songsFound, 'song')} found`
  const parts = [plural(songCount, 'song')]
  if (lastScan?.skipped) parts.push(`${plural(lastScan.skipped, 'file')} couldn't be read`)
  if (error) parts.push(`scan failed: ${error}`)
  else if (lastScan?.rescan) parts.push(`rescanned: ${changes(lastScan)}`)
  return parts.join(' · ')
}

function changes({ added, updated, removed }: { added: number; updated: number; removed: number }): string {
  const parts = [
    added && `${added.toLocaleString()} new`,
    updated && `${updated.toLocaleString()} changed`,
    removed && `${removed.toLocaleString()} removed`,
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : 'no changes'
}
