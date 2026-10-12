// Only list what the app does today (REQ-SRC-006). Add "Works offline" once REQ-NFR-002 is done.
const FACTS = ['No account', 'Nothing uploaded', 'Music stays on this computer']

/**
 * First-run screen, shown on the Sources page while there are no music sources.
 *
 * @requirement REQ-SRC-006
 * @see docs/srs/01-source.md
 */
export function Welcome({ onChooseFolder }: { onChooseFolder: () => void }) {
  return (
    <section className="welcome" aria-labelledby="welcome-heading">
      <div className="welcome-text">
        <h1 id="welcome-heading">Local Tune</h1>
        <p className="welcome-lead">Play the music on your PC, right in your web browser.</p>

        <ul className="welcome-facts" aria-label="About Local Tune">
          {FACTS.map((fact) => (
            <li key={fact}>
              <CheckIcon />
              {fact}
            </li>
          ))}
        </ul>

        <button type="button" className="primary welcome-cta" onClick={onChooseFolder}>
          <FolderIcon />
          Choose music folder
        </button>
        <p className="muted welcome-hint">Supported formats: mp3, m4a, flac, wav</p>
      </div>

      <div className="welcome-preview" aria-hidden="true">
        <div className="preview-window">
          <div className="preview-dots">
            <span />
            <span />
            <span />
          </div>
          <div className="preview-body">
            <div className="preview-nav">
              <span className="preview-logo" />
              <span className="preview-line active" />
              <span className="preview-line" />
              <span className="preview-line" />
              <span className="preview-line" />
            </div>
            <div className="preview-list">
              <span className="preview-title" />
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className={`preview-row${i === 1 ? ' playing' : ''}`}>
                  <span className={`preview-cover c${i}`} />
                  <span className="preview-text">
                    <span />
                    <span />
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="preview-player">
            <span className="preview-cover c1" />
            <span className="preview-progress">
              <span />
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}

function FolderIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <path fill="currentColor" d="M3 6.5A2.5 2.5 0 0 1 5.5 4h4l2 2.5h7A2.5 2.5 0 0 1 21 9v8.5a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z" />
    </svg>
  )
}

