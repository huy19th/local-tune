import { readPreference, subscribePreferences } from '../../app/preferences'
import { audioElement, playerStore } from '../player/player'
import { connectAnalyser, graphFor, onGraphBuilt, type VisualizerGraph } from '../visualizer/audioGraph'
import { EFFECT, EFFECT_AMOUNT, effectNeedsGraph, effectSpeed } from './effects'
import { EQ_ENABLED, EQ_SETTINGS, effectiveEq, FLAT, parseEq } from './equalizer'

/**
 * Applies the sound settings: the equalizer and effect to the audio graph, and an effect's speed to the player.
 * The graph is built only when one of them needs it (on Play, or on changing the setting — both user gestures);
 * with the equalizer, effects and visualizer all off, no AudioContext is created. Once built, the graph stays, so
 * turning the equalizer off sets it flat and turning the effect off leaves only the dry sound.
 *
 * @requirement REQ-AUD-001
 * @requirement REQ-AUD-002
 * @see docs/srs/09-audio.md
 */

/** Whether the current settings change the sound through Web Audio. */
export function soundNeedsGraph(): boolean {
  return readPreference(EQ_ENABLED) || effectNeedsGraph(readPreference(EFFECT))
}

function applyToGraph(graph: VisualizerGraph) {
  const eq = effectiveEq(readPreference(EQ_ENABLED), parseEq(readPreference(EQ_SETTINGS)) ?? FLAT)
  graph.chain?.setEq(eq)
  graph.chain?.setEffect(readPreference(EFFECT), readPreference(EFFECT_AMOUNT))
}

/** Builds the graph if the settings need it. Call from a user gesture, or while a song plays. */
export function connectSoundIfNeeded(audio: HTMLMediaElement = audioElement) {
  if (soundNeedsGraph()) void connectAnalyser(audio)
}

export function startSound(audio: HTMLMediaElement = audioElement) {
  const applySpeed = () => playerStore.getState().setSpeedOverride(effectSpeed(readPreference(EFFECT), readPreference(EFFECT_AMOUNT)))
  onGraphBuilt((built, graph) => {
    if (built === audio) applyToGraph(graph)
  })
  subscribePreferences(() => {
    applySpeed()
    const graph = graphFor(audio)
    if (graph) applyToGraph(graph)
    else if (!audio.paused) connectSoundIfNeeded(audio)
  })
  audio.addEventListener('play', () => connectSoundIfNeeded(audio))
  applySpeed()
}
