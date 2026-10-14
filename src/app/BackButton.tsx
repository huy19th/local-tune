import { navigationStore, useNavigation } from './navigation'

/** Returns to the page this one was opened from. */
export function BackButton() {
  const canGoBack = useNavigation((s) => s.history.length > 0)
  if (!canGoBack) return null
  return (
    <button type="button" className="back-button" onClick={() => navigationStore.getState().back()}>
      ← Back
    </button>
  )
}
