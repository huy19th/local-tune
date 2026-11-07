import { choicePreference } from '../../app/preferences'

/**
 * The app skin (Settings → Appearance → Skin). The skin in use is set as `data-skin` on `<html>`, and
 * `src/features/skin/skins.css` overrides the color and surface tokens of `src/ui/styles.css` for it — never the
 * layout — so it combines with every theme, text size, density and accent color.
 *
 * @requirement REQ-UI-008
 * @see docs/srs/07-ui.md
 */

export const SKINS = ['plain', 'tinted', 'glass', 'cover'] as const
export type Skin = (typeof SKINS)[number]

export const SKIN = choicePreference('skin', SKINS, 'plain')

/** Media queries under which the see-through skins (Glass, Cover) fall back to Plain. */
export const REDUCED_TRANSPARENCY_QUERY = '(prefers-reduced-transparency: reduce)'
export const FORCED_COLORS_QUERY = '(forced-colors: active)'

export interface SkinConditions {
  /** The current song's cover art is loaded and can be shown. */
  hasCover: boolean
  reducedTransparency: boolean
  forcedColors: boolean
}

/** The skin to show for the user's choice: Glass and Cover need transparency, and Cover needs a cover. */
export function effectiveSkin(choice: Skin, { hasCover, reducedTransparency, forcedColors }: SkinConditions): Skin {
  if ((choice === 'glass' || choice === 'cover') && (reducedTransparency || forcedColors)) return 'plain'
  if (choice === 'cover' && !hasCover) return 'tinted'
  return choice
}

/** Puts the skin on the page. Plain, today's look, is the absence of the attribute's overrides. */
export function applySkin(skin: Skin, root: HTMLElement = document.documentElement) {
  root.dataset.skin = skin
}
