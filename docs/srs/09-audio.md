# Audio Processing — Software Requirements

Prefix ID: `REQ-AUD-*`

Changing how the music sounds: equalizer and sound effects. Sound path: `<audio>` → equalizer → effect → visualizer
(`REQ-UI-009`) → speakers.

---

### REQ-AUD-001: Equalizer

**Status:** Tested
**Implementation:** `src/features/audio/equalizer.ts → EQ_BANDS, EQ_PRESETS, EQ_ENABLED, EQ_SETTINGS, presetNameOf(), effectiveEq()`, `src/features/audio/soundChain.ts → createSoundChain()`, `src/features/audio/sound.ts → startSound(), connectSoundIfNeeded()`, `src/features/visualizer/audioGraph.ts → connectAnalyser(), onGraphBuilt()`, `src/features/audio/SoundButton.tsx → SoundButton, EqualizerSettings, EffectSettings`, `src/features/audio/sound.css`, `src/ui/keys.ts → keepArrowKeys()`, `src/main.tsx`
**Tests:** `src/features/audio/audio.test.ts`, `src/features/visualizer/audioGraph.test.ts`, `e2e/sound.spec.ts`, `e2e/player.spec.ts` + `e2e/media-session.spec.ts` (project `chromium-sound`)

**As a** listener
**I want** to adjust the bass, treble and other frequencies
**So that** the music sounds right on my speakers or headphones and to my taste

**Acceptance Criteria:**
- [x] The Sound popup (`REQ-AUD-003`) has an "Equalizer" switch, off by default.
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
**Implementation:** `src/features/audio/effects.ts → EFFECTS, EFFECT, EFFECT_AMOUNT, effectSpeed()`, `src/features/audio/soundChain.ts → createSoundChain()`, `src/features/audio/sound.ts → startSound()`, `src/features/player/store.ts → setSpeedOverride()`, `src/features/player/controls.tsx → SpeedControl`, `src/features/audio/SoundButton.tsx → SoundButton, EqualizerSettings, EffectSettings`
**Tests:** `src/features/audio/audio.test.ts`, `src/features/player/store.test.ts`, `e2e/sound.spec.ts`, `e2e/player.spec.ts` + `e2e/media-session.spec.ts` (project `chromium-sound`)

**As a** listener
**I want** to apply an effect such as lo-fi or reverb to the music
**So that** I can listen to my songs in a different mood

**Acceptance Criteria:**
- [x] The Sound popup (`REQ-AUD-003`) has an "Effect" choice: Off (default), Lo-fi, Reverb, Slowed + reverb, Nightcore, 8D, Karaoke.
- [x] One effect at a time, with an "Amount" slider (0–100%).
- [x] Lo-fi: muffled tone, quiet vinyl crackle, slight tape wobble.
- [x] Reverb: the sound of a large room.
- [x] Slowed + reverb / Nightcore: slower and deeper / faster and higher; the speed control (`REQ-PLAY-012`) shows it is set by the effect, and the user's speed comes back when it is turned off.
- [x] 8D: the sound slowly circles from left to right.
- [x] Karaoke: the voice is made quieter (the option says it only works on stereo songs with centered vocals).
- [x] Switching effects doesn't interrupt the song; the choice is remembered on this device.
- [x] Effects work together with the equalizer; nothing is downloaded.

---

### REQ-AUD-003: Sound button in the player bar

**Status:** Tested
**Implementation:** `src/features/audio/SoundButton.tsx → SoundButton, EqualizerSettings, EffectSettings`, `src/features/audio/effects.ts → soundSummary(), EFFECT_AMOUNT_HINTS`, `src/ui/Popover.tsx → Popover`, `src/features/audio/sound.css`, `src/features/player/controls.tsx → PlayerExtras`, `src/features/settings/groups.ts`, `src/ui/styles.css`, `src/ui/icons.tsx → SlidersIcon`
**Tests:** `src/features/audio/audio.test.ts`, `e2e/sound.spec.ts`, `e2e/display.spec.ts`, `e2e/full-player.spec.ts`

**As a** listener
**I want** every sound setting behind one button in the player bar
**So that** I can adjust the sound while listening, in one place

**Acceptance Criteria:**
- [x] The player bar (and the phone player sheet) has one "Sound" button; it is highlighted while the equalizer or an effect is on, and its tooltip says which (e.g. "Sound: Rock, Reverb").
- [x] It opens a popup with every sound setting: the Equalizer switch, preset, Reset and the 10 band sliders with the preamp (`REQ-AUD-001`), then the Effect choice and its Amount slider (`REQ-AUD-002`).
- [x] Under the Amount slider, one line says what it changes for the chosen effect (e.g. Lo-fi: "How much crackle, muffle and wobble").
- [x] Changes apply at once and are remembered on this device.
- [x] Settings no longer has a "Sound" group: the popup is the only place for these settings.
- [x] The popup closes with Escape or a click outside; arrow keys on its sliders don't seek or change the volume. On phones it opens full width.
- [x] Nothing in the player bar overlaps or is cut off at the narrowest desktop width (641px).

**Notes:** One button only; no option to choose which buttons the player bar shows. The player bar's right-hand controls never shrink; to make room, the small visualizer (`REQ-UI-009`) and the volume icon are hidden in windows of 900px and less.

---
