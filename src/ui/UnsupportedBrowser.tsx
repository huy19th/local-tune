import { BRAVE_FLAG, SUPPORTED_BROWSERS } from '../platform/support'

/**
 * @requirement REQ-NFR-001
 * @see docs/srs/nfr.md
 */
export function UnsupportedBrowser({ missing, brave = false }: { missing: string[]; brave?: boolean }) {
  return (
    <main className="unsupported" role="alert">
      {brave ? (
        <>
          <h1>Brave needs one setting turned on</h1>
          <p>
            Local Tune plays music straight from folders on your computer, using the File System Access API.
            Brave supports it but turns it off by default.
          </p>
          <ol>
            <li>
              Copy this address into a new tab: <code className="copyable">{BRAVE_FLAG}</code>
            </li>
            <li>
              Set <strong>File System Access API</strong> to <strong>Enabled</strong>.
            </li>
            <li>Click <strong>Relaunch</strong>, then open Local Tune again.</li>
          </ol>
          <p>Or open Local Tune in {SUPPORTED_BROWSERS.join(', ')}.</p>
        </>
      ) : (
        <>
          <h1>This browser isn't supported</h1>
          <p>
            Local Tune plays music straight from folders on your computer. That needs the File System Access API,
            which only desktop Chromium-based browsers have.
          </p>
          <p>Please open Local Tune in one of these browsers:</p>
          <ul>
            {SUPPORTED_BROWSERS.map((name) => (
              <li key={name}>{name}</li>
            ))}
          </ul>
        </>
      )}
      <details>
        <summary>Missing features</summary>
        <ul>
          {missing.map((name) => (
            <li key={name}>
              <code>{name}</code>
            </li>
          ))}
        </ul>
      </details>
    </main>
  )
}
