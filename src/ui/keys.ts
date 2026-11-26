import type { KeyboardEvent } from 'react'

/**
 * For sliders outside the player: arrow, Page and Home/End keys move the slider instead of seeking or changing the
 * volume (REQ-PLAY-010, REQ-PLAY-011).
 */
export function keepArrowKeys(e: KeyboardEvent) {
  if (e.key.startsWith('Arrow') || e.key === 'PageUp' || e.key === 'PageDown' || e.key === 'Home' || e.key === 'End') e.stopPropagation()
}
