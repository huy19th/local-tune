/**
 * The animated "playing" indicator: three bars moving in the accent color (still with reduced motion). Marks the
 * song that is playing in song lists and the queue.
 *
 * @requirement REQ-UI-014
 * @requirement REQ-PLAY-016
 * @see docs/srs/07-ui.md
 * @see docs/srs/03-playback.md
 */
export function EqualizerIcon() {
  return (
    <span className="equalizer" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  )
}
