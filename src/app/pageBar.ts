import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

/**
 * Where a page can show a slim bar of its own, just under the top bar (REQ-UI-019): the element the top bar keeps
 * for it, null until the top bar is on screen.
 */
export const pageBarStore = createStore<{ slot: HTMLElement | null }>(() => ({ slot: null }))

export const setPageBarSlot = (slot: HTMLElement | null) => pageBarStore.setState({ slot })

export const usePageBarSlot = () => useStore(pageBarStore, (s) => s.slot)
