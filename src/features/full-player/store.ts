import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import { setLyricsExpanded } from '../lyrics/store'

/**
 * The full-screen player: whether it is open and what its middle shows. Not remembered: it opens on Cover.
 *
 * @requirement REQ-UI-026
 * @see docs/srs/07-ui.md
 */

export type FullPlayerView = 'cover' | 'lyrics' | 'visualizer'

export interface FullPlayerState {
  open: boolean
  view: FullPlayerView
}

export const fullPlayerStore = createStore<FullPlayerState>()(() => ({ open: false, view: 'cover' }))

export function useFullPlayer<T>(selector: (state: FullPlayerState) => T): T {
  return useStore(fullPlayerStore, selector)
}

/** Opens the full-screen player on `view` (Cover by default; the lyrics panel's Expand opens it on Lyrics). */
export function openFullPlayer(view: FullPlayerView = 'cover') {
  fullPlayerStore.setState({ open: true, view })
  setLyricsExpanded(view === 'lyrics')
}

export function setFullPlayerView(view: FullPlayerView) {
  fullPlayerStore.setState({ view })
  setLyricsExpanded(view === 'lyrics')
}

export function closeFullPlayer() {
  fullPlayerStore.setState({ open: false, view: 'cover' })
  setLyricsExpanded(false)
}
