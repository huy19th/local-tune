import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'

const SHOW_FOR_MS = 5000

interface ToastState {
  /** Changes with every toast, so the same text shown twice still restarts the timer. */
  id: number
  text: string | null
}

export const toastStore = createStore<ToastState>()(() => ({ id: 0, text: null }))

let timer: ReturnType<typeof setTimeout> | undefined

/** Shows a short message above the player bar for a few seconds. */
export function showToast(text: string) {
  clearTimeout(timer)
  toastStore.setState((s) => ({ id: s.id + 1, text }))
  timer = setTimeout(() => toastStore.setState({ text: null }), SHOW_FOR_MS)
}

export function useToast<T>(selector: (state: ToastState) => T): T {
  return useStore(toastStore, selector)
}
