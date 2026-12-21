/**
 * Settings → About: credits for third-party artwork, as their licenses require. The app icon is "Wave sound" from
 * Flaticon, redrawn by scripts/make-icons.mjs (see docs/credits.md).
 *
 * @requirement REQ-UI-023
 * @see docs/srs/07-ui.md
 */
export function CreditsOption() {
  return (
    <div className="option">
      <div className="option-label">Credits</div>
      <p className="option-description muted">
        App icon: “Wave sound” from{' '}
        <a href="https://www.flaticon.com/free-icon/wave-sound_6707113" target="_blank" rel="noreferrer">
          Flaticon
        </a>
        .
      </p>
    </div>
  )
}
