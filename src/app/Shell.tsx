import { useEffect, useState } from 'react'
import { SongsView } from '../features/library/SongsView'
import { libraryStore } from '../features/library/store'
import { PlayerBar } from '../features/player/PlayerBar'
import { AccessBanner, NoticeBar } from '../features/sources/AccessBanner'
import { SourcesView } from '../features/sources/SourcesView'
import { sourcesStore, useSources } from '../features/sources/store'

const VIEWS = ['Songs', 'Albums', 'Artists', 'Favorites', 'Playlists', 'Sources'] as const
type View = (typeof VIEWS)[number]

export function Shell() {
  const [chosenView, setView] = useState<View | null>(null)
  const sourcesStatus = useSources((s) => s.status)
  const hasSources = useSources((s) => s.sources.length > 0)

  useEffect(() => {
    void sourcesStore.getState().load()
    void libraryStore.getState().loadCounts()
    void libraryStore.getState().loadSongs()
    // Catch-up scans for folders that never finished one — on startup and when access is restored.
    return sourcesStore.subscribe(({ sources }) => libraryStore.getState().scanUnscanned(sources))
  }, [])

  // Once sources have loaded, start on Songs — or on Sources (welcome screen) when there are no music
  // sources yet (REQ-SRC-006). Chosen once, so adding the first folder keeps the user on Sources.
  const [startView, setStartView] = useState<View | null>(null)
  if (startView === null && sourcesStatus === 'ready') setStartView(hasSources ? 'Songs' : 'Sources')
  const view = chosenView ?? startView

  return (
    <div className="shell">
      <nav className="nav" aria-label="Main">
        <div className="brand">Local Tune</div>
        <ul>
          {VIEWS.map((v) => (
            <li key={v}>
              <button type="button" aria-current={v === view ? 'page' : undefined} onClick={() => setView(v)}>
                {v}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <main className="main">
        <AccessBanner />
        <NoticeBar />
        {view === null ? null : view === 'Sources' ? (
          <SourcesView />
        ) : view === 'Songs' ? (
          <SongsView />
        ) : (
          <>
            <h1>{view}</h1>
            <p className="muted">Coming soon.</p>
          </>
        )}
      </main>
      <PlayerBar />
    </div>
  )
}
