# Audio Processing — Software Requirements

Prefix ID: `REQ-AUD-*`

Changing how the music sounds: equalizer and sound effects. Sound path: `<audio>` → equalizer → effect → visualizer
(`REQ-UI-009`) → speakers.

---

### REQ-AUD-001: Equalizer

**Status:** Tested
**Implementation:** `src/features/audio/equalizer.ts → EQ_BANDS, EQ_PRESETS, EQ_ENABLED, EQ_SETTINGS, presetNameOf(), effectiveEq()`, `src/features/audio/soundChain.ts → createSoundChain()`, `src/features/audio/sound.ts → startSound(), connectSoundIfNeeded()`, `src/features/visualizer/audioGraph.ts → connectAnalyser(), onGraphBuilt()`, `src/features/settings/options/EqualizerOption.tsx → EqualizerOption`, `src/features/settings/groups.ts`, `src/features/audio/sound.css`, `src/ui/keys.ts → keepArrowKeys()`, `src/main.tsx`
**Tests:** `src/features/audio/audio.test.ts`, `src/features/visualizer/audioGraph.test.ts`, `e2e/sound.spec.ts`, `e2e/player.spec.ts` + `e2e/media-session.spec.ts` (project `chromium-sound`)

**As a** listener
**I want** to adjust the bass, treble and other frequencies
**So that** the music sounds right on my speakers or headphones and to my taste

**Acceptance Criteria:**
- [x] Settings has a "Sound" group with an "Equalizer" switch, off by default.
- [x] 10 sliders for 31, 62, 125, 250, 500 Hz, 1, 2, 4, 8, 16 kHz (−12 to +12 dB, 1 dB steps), plus a "Preamp" slider.
- [x] Presets: Flat, Bass boost, Treble boost, Vocal, Rock, Pop, Jazz, Classical, Electronic. Moving a slider after picking one shows "Custom".
- [x] "Reset" returns every slider to 0 dB.
- [x] Changes are heard at once, without clicks or gaps.
- [x] One setting for all songs, remembered on this device.
- [x] With the equalizer off, the sound is unchanged; volume, speed and pitch work the same with it on.

**Notes:** Presets only shape the tone (louder/quieter frequencies); they never add effects (`REQ-AUD-002`). Like the visualizer, the Web Audio graph is built only when needed and then kept; off = every band at 0 dB.

---

### REQ-AUD-002: Sound effects

**Status:** Tested
**Implementation:** `src/features/audio/effects.ts → EFFECTS, EFFECT, EFFECT_AMOUNT, effectSpeed()`, `src/features/audio/soundChain.ts → createSoundChain()`, `src/features/audio/sound.ts → startSound()`, `src/features/player/store.ts → setSpeedOverride()`, `src/features/player/PlayerBar.tsx → SpeedControl`, `src/features/settings/options/EffectOption.tsx → EffectOption`
**Tests:** `src/features/audio/audio.test.ts`, `src/features/player/store.test.ts`, `e2e/sound.spec.ts`, `e2e/player.spec.ts` + `e2e/media-session.spec.ts` (project `chromium-sound`)

**As a** listener
**I want** to apply an effect such as lo-fi or reverb to the music
**So that** I can listen to my songs in a different mood

**Acceptance Criteria:**
- [x] Settings → Sound has an "Effect" choice: Off (default), Lo-fi, Reverb, Slowed + reverb, Nightcore, 8D, Karaoke.
- [x] One effect at a time, with an "Amount" slider (0–100%).
- [x] Lo-fi: muffled tone, quiet vinyl crackle, slight tape wobble.
- [x] Reverb: the sound of a large room.
- [x] Slowed + reverb / Nightcore: slower and deeper / faster and higher; the speed control (`REQ-PLAY-012`) shows it is set by the effect, and the user's speed comes back when it is turned off.
- [x] 8D: the sound slowly circles from left to right.
- [x] Karaoke: the voice is made quieter (the option says it only works on stereo songs with centered vocals).
- [x] Switching effects doesn't interrupt the song; the choice is remembered on this device.
- [x] Effects work together with the equalizer; nothing is downloaded.

---
