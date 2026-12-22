import { usePreference } from '../../../app/preferences'
import { ToggleGroup } from '../../../ui/OptionControls'
import { playerStore } from '../../player/player'
import { SHOW_LYRICS, SHOW_SLEEP_TIMER, SHOW_SOUND, SHOW_SPEED } from '../../player/playerButtons'

/**
 * Settings → Player → Player buttons: which extra buttons the player shows. Hiding Speed sets the speed back to 1x,
 * and hiding the Sleep timer turns a running timer off, so nothing keeps acting without a visible control.
 *
 * @requirement REQ-UI-025
 * @see docs/srs/07-ui.md
 */
export function PlayerButtonsOption() {
  const [speed, setSpeed] = usePreference(SHOW_SPEED)
  const [sleepTimer, setSleepTimer] = usePreference(SHOW_SLEEP_TIMER)
  const [sound, setSound] = usePreference(SHOW_SOUND)
  const [lyrics, setLyrics] = usePreference(SHOW_LYRICS)
  return (
    <ToggleGroup
      label="Player buttons"
      toggles={[
        {
          key: 'speed',
          label: 'Speed',
          checked: speed,
          onChange: (on) => {
            setSpeed(on)
            if (!on) playerStore.getState().setSpeed(1)
          },
        },
        {
          key: 'sleep-timer',
          label: 'Sleep timer',
          checked: sleepTimer,
          onChange: (on) => {
            setSleepTimer(on)
            if (!on) playerStore.getState().setSleepTimer(null)
          },
        },
        { key: 'sound', label: 'Sound', checked: sound, onChange: setSound },
        { key: 'lyrics', label: 'Lyrics', checked: lyrics, onChange: setLyrics },
      ]}
    />
  )
}
