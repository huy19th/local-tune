import { useState } from 'react'
import { PlayerBar } from '../ui/PlayerBar'

const VIEWS = ['Songs', 'Albums', 'Artists', 'Favorites', 'Playlists', 'Sources'] as const
type View = (typeof VIEWS)[number]

export function Shell() {
  const [view, setView] = useState<View>('Songs')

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
        <h1>{view}</h1>
        <p className="muted">Coming soon.</p>
      </main>
      <PlayerBar />
    </div>
  )
}
