import { sourcesStore, useSources } from './store'

/**
 * Shown on every page while any folder needs its permission granted again. The browser only allows
 * `requestPermission` inside a click, so access can't be restored automatically on load.
 *
 * @requirement REQ-SRC-003
 * @see docs/srs/01-source.md
 */
export function AccessBanner() {
  const pending = useSources((s) => s.sources.filter((source) => source.access === 'prompt').length)
  if (pending === 0) return null

  return (
    <div className="banner" role="region" aria-label="Folder access">
      <span>
        Local Tune needs your permission again to read {pending === 1 ? '1 music folder' : `${pending} music folders`}.
      </span>
      <button type="button" className="primary" onClick={() => void sourcesStore.getState().restoreAccess()}>
        Restore access
      </button>
    </div>
  )
}

export function NoticeBar() {
  const notice = useSources((s) => s.notice)
  if (!notice) return null

  return (
    <div className={`notice notice-${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
      <span>{notice.text}</span>
      <button type="button" aria-label="Dismiss" onClick={() => sourcesStore.getState().dismissNotice()}>
        ×
      </button>
    </div>
  )
}
