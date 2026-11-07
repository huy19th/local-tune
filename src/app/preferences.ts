import { useCallback, useSyncExternalStore } from 'react'

/**
 * Per-device preferences (the Settings page and other UI choices), stored in `localStorage` under
 * `local-tune:{name}` as plain strings, so an inline script can read them before the first paint.
 *
 * Reading never throws: a missing, invalid or unreadable value gives the default. If storage can't be written,
 * the value is kept in memory, so it still works for the rest of the session and falls back to the default
 * after a reload.
 *
 * @requirement REQ-UI-004
 * @see docs/srs/07-ui.md
 */

export type PreferenceValue = string | number | boolean

export interface Preference<T extends PreferenceValue> {
  /** The `localStorage` key. */
  readonly key: string
  readonly defaultValue: T
  /** The stored string as a value, or `undefined` when it isn't a valid one. */
  parse(raw: string): T | undefined
  serialize(value: T): string
}

export const PREFERENCE_PREFIX = 'local-tune:'

/** A preference that is one of a fixed list of strings, e.g. `choicePreference('theme', ['system', 'light', 'dark'], 'system')`. */
export function choicePreference<const T extends string>(name: string, values: readonly T[], defaultValue: T): Preference<T> {
  return {
    key: PREFERENCE_PREFIX + name,
    defaultValue,
    parse: (raw) => (values as readonly string[]).includes(raw) ? (raw as T) : undefined,
    serialize: (value) => value,
  }
}

/** An on/off preference, stored as `"true"` / `"false"`. */
export function booleanPreference(name: string, defaultValue: boolean): Preference<boolean> {
  return {
    key: PREFERENCE_PREFIX + name,
    defaultValue,
    parse: (raw) => (raw === 'true' ? true : raw === 'false' ? false : undefined),
    serialize: String,
  }
}

/** Values that couldn't be saved, kept for this page load only. */
const unsaved = new Map<string, PreferenceValue>()
const listeners = new Set<() => void>()

function notify() {
  listeners.forEach((l) => l())
}

export function readPreference<T extends PreferenceValue>(pref: Preference<T>): T {
  if (unsaved.has(pref.key)) return unsaved.get(pref.key) as T
  try {
    const raw = localStorage.getItem(pref.key)
    return (raw === null ? undefined : pref.parse(raw)) ?? pref.defaultValue
  } catch {
    return pref.defaultValue
  }
}

export function writePreference<T extends PreferenceValue>(pref: Preference<T>, value: T) {
  try {
    localStorage.setItem(pref.key, pref.serialize(value))
    unsaved.delete(pref.key)
  } catch {
    unsaved.set(pref.key, value)
  }
  notify()
}

/** Calls `listener` whenever a preference changes, in this tab or (through storage events) in another one. */
export function subscribePreferences(listener: () => void): () => void {
  listeners.add(listener)
  if (listeners.size === 1) window.addEventListener('storage', notify)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) window.removeEventListener('storage', notify)
  }
}

/** The preference's current value and a setter; re-renders when it changes anywhere. */
export function usePreference<T extends PreferenceValue>(pref: Preference<T>): [value: T, set: (value: T) => void] {
  const value = useSyncExternalStore(subscribePreferences, () => readPreference(pref))
  const set = useCallback((next: T) => writePreference(pref, next), [pref])
  return [value, set]
}

/** Forgets the values kept in memory (tests). */
export function resetUnsavedPreferences() {
  unsaved.clear()
}
