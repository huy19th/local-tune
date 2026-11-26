import { usePreference } from '../../../app/preferences'
import { ChoiceGroup, type Choice } from '../../../ui/OptionControls'
import { useMediaQuery } from '../../../ui/useMediaQuery'
import { audioElement } from '../../player/player'
import { connectAnalyser } from '../../visualizer/audioGraph'
import { REDUCED_MOTION_QUERY, VISUALIZER, type VisualizerMode } from '../../visualizer/visualizerModes'

const CHOICES: readonly Choice<VisualizerMode>[] = [
  { value: 'off', label: 'Off' },
  { value: 'bars', label: 'Bars' },
  { value: 'wave', label: 'Wave' },
  { value: 'mood', label: 'Mood' },
]

/**
 * Settings → Appearance → Visualizer: Off (default), Bars or Wave. Off and disabled, saying why, when the user
 * prefers reduced motion. Turning it on is the user gesture that lets the audio graph start.
 *
 * @requirement REQ-UI-009
 * @requirement REQ-UI-013
 * @see docs/srs/07-ui.md
 */
export function VisualizerOption() {
  const [mode, setMode] = usePreference(VISUALIZER)
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY)
  return (
    <ChoiceGroup
      label="Visualizer"
      description={
        reducedMotion
          ? 'Off because your system is set to reduce motion.'
          : mode === 'mood'
            ? 'Effects along the bottom of the window that follow the mood and intensity of the song.'
            : 'An animation in the player bar that moves with the music. Not shown in narrow windows.'
      }
      choices={CHOICES}
      value={reducedMotion ? 'off' : mode}
      disabled={reducedMotion}
      onChange={(next) => {
        setMode(next)
        if (next !== 'off') void connectAnalyser(audioElement)
      }}
    />
  )
}
