import { usePreference } from '../../../app/preferences'
import { SKIN, type Skin } from '../../skin/skin'
import { ChoiceGroup, type Choice } from '../../../ui/OptionControls'

/** A tiny window in the skin: sidebar, page with two rows, player bar (styles in src/features/skin/skins.css). */
function SkinPreview({ skin }: { skin: Skin }) {
  return (
    <span className={`skin-preview skin-preview-${skin}`} aria-hidden="true">
      <span className="skin-preview-nav" />
      <span className="skin-preview-page">
        <span />
        <span />
      </span>
      <span className="skin-preview-bar" />
    </span>
  )
}

const LABELS: Record<Skin, string> = { plain: 'Plain', tinted: 'Tinted', glass: 'Glass', cover: 'Cover' }
const CHOICES: Choice<Skin>[] = (Object.keys(LABELS) as Skin[]).map((skin) => ({
  value: skin,
  label: LABELS[skin],
  preview: <SkinPreview skin={skin} />,
}))

/**
 * Settings → Appearance → Skin: Plain, Tinted, Glass or Cover, each with a small preview.
 *
 * @requirement REQ-UI-008
 * @see docs/srs/07-ui.md
 */
export function SkinOption() {
  const [skin, setSkin] = usePreference(SKIN)
  return (
    <ChoiceGroup
      label="Skin"
      description="Glass and Cover show as Plain when your system asks for less transparency. Cover shows the playing song's cover art, or Tinted when it has none."
      choices={CHOICES}
      value={skin}
      onChange={setSkin}
    />
  )
}
