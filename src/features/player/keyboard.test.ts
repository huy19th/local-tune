import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { handlePlayerKey } from './keyboard'
import type { PlayerStatus } from './store'

describe('handlePlayerKey (REQ-PLAY-010, REQ-PLAY-011)', () => {
  const player = {
    status: 'playing' as PlayerStatus,
    currentTime: 60,
    volume: 0.8,
    togglePlay: vi.fn(),
    seek: vi.fn(),
    endSong: vi.fn(),
    setVolume: vi.fn(),
  }
  let duration = 180

  const listener = (e: KeyboardEvent) => handlePlayerKey(e, player, duration)

  const press = (key: string, init: KeyboardEventInit = {}, target: Element = document.body) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })
    target.dispatchEvent(event)
    return event
  }

  const add = <K extends keyof HTMLElementTagNameMap>(tag: K, type?: string) => {
    const element = document.createElement(tag)
    if (type) element.setAttribute('type', type)
    document.body.append(element)
    return element
  }

  beforeEach(() => {
    player.status = 'playing'
    player.currentTime = 60
    player.volume = 0.8
    duration = 180
    vi.clearAllMocks()
    document.addEventListener('keydown', listener)
  })

  afterEach(() => {
    document.removeEventListener('keydown', listener)
    document.body.replaceChildren()
  })

  it('Space plays or pauses, without scrolling or pressing what has focus', () => {
    expect(press(' ', {}, add('button')).defaultPrevented).toBe(true)
    expect(player.togglePlay).toHaveBeenCalledOnce()
  })

  it('holding Space toggles only once', () => {
    expect(press(' ', { repeat: true }).defaultPrevented).toBe(true)
    expect(player.togglePlay).not.toHaveBeenCalled()
  })

  it('the arrow keys seek 5 seconds, also when held', () => {
    expect(press('ArrowLeft').defaultPrevented).toBe(true)
    expect(player.seek).toHaveBeenLastCalledWith(55)
    expect(press('ArrowRight', { repeat: true }).defaultPrevented).toBe(true)
    expect(player.seek).toHaveBeenLastCalledWith(65)
  })

  it('seeking stops at the start and at the end of the song', () => {
    player.currentTime = 3
    press('ArrowLeft')
    expect(player.seek).toHaveBeenLastCalledWith(0)
    player.currentTime = 178
    press('ArrowRight')
    expect(player.seek).toHaveBeenLastCalledWith(180)
  })

  it('a paused song seeks as usual, but ends right away when ArrowRight reaches its end', () => {
    player.status = 'paused'
    press('ArrowRight')
    expect(player.seek).toHaveBeenLastCalledWith(65)
    expect(player.endSong).not.toHaveBeenCalled()

    vi.clearAllMocks()
    player.currentTime = 178
    press('ArrowRight')
    expect(player.endSong).toHaveBeenCalledOnce()
    expect(player.seek).not.toHaveBeenCalled()
  })

  it('the arrow keys do nothing until the duration is known', () => {
    duration = 0
    expect(press('ArrowRight').defaultPrevented).toBe(true)
    expect(player.seek).not.toHaveBeenCalled()
  })

  it('the up and down arrow keys change the volume by 5%, also when held, without scrolling', () => {
    expect(press('ArrowUp').defaultPrevented).toBe(true)
    expect(player.setVolume).toHaveBeenLastCalledWith(0.85)
    expect(press('ArrowDown', { repeat: true }).defaultPrevented).toBe(true)
    expect(player.setVolume).toHaveBeenLastCalledWith(0.75)
  })

  it('the volume moves from its value without floating-point leftovers', () => {
    player.volume = 0.53
    press('ArrowUp')
    expect(player.setVolume).toHaveBeenLastCalledWith(0.58)
    press('ArrowDown')
    expect(player.setVolume).toHaveBeenLastCalledWith(0.48)
  })

  it('the volume keys work with no song, as the duration does not matter', () => {
    duration = 0
    press('ArrowUp')
    expect(player.setVolume).toHaveBeenCalledOnce()
  })

  it.each(['text', 'search', 'number'])('leaves the keys to a %s field', (type) => {
    const field = add('input', type)
    for (const key of [' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
      expect(press(key, {}, field).defaultPrevented).toBe(false)
    }
    expect(player.togglePlay).not.toHaveBeenCalled()
    expect(player.seek).not.toHaveBeenCalled()
    expect(player.setVolume).not.toHaveBeenCalled()
  })

  it('leaves the keys to a textarea', () => {
    expect(press(' ', {}, add('textarea')).defaultPrevented).toBe(false)
    expect(player.togglePlay).not.toHaveBeenCalled()
  })

  it.each(['range', 'checkbox', 'file'])('takes the keys from a %s input', (type) => {
    const input = add('input', type)
    expect(press(' ', {}, input).defaultPrevented).toBe(true)
    expect(press('ArrowRight', {}, input).defaultPrevented).toBe(true)
    expect(press('ArrowUp', {}, input).defaultPrevented).toBe(true)
    expect(player.togglePlay).toHaveBeenCalledOnce()
    expect(player.seek).toHaveBeenCalledOnce()
    expect(player.setVolume).toHaveBeenCalledOnce()
  })

  it.each(['ctrlKey', 'altKey', 'shiftKey', 'metaKey'])('does nothing with %s, leaving browser shortcuts alone', (modifier) => {
    for (const key of [' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
      expect(press(key, { [modifier]: true }).defaultPrevented).toBe(false)
    }
    expect(player.togglePlay).not.toHaveBeenCalled()
    expect(player.seek).not.toHaveBeenCalled()
    expect(player.setVolume).not.toHaveBeenCalled()
  })

  it('leaves other keys alone, such as those that still scroll', () => {
    for (const key of ['PageUp', 'PageDown', 'Home', 'End', 'Enter', 'Tab']) expect(press(key).defaultPrevented).toBe(false)
  })
})

describe('PLAYER_SHORTCUTS (REQ-UI-017)', () => {
  it('lists every key the handler answers to, each once, with a key cap', async () => {
    const { PLAYER_SHORTCUTS, keyCapOf } = await import('./keyboard')
    const keys = PLAYER_SHORTCUTS.flatMap((s) => s.keys)
    expect(keys).toEqual([' ', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'])
    expect(keys.map(keyCapOf)).toEqual(['Space', '←', '→', '↑', '↓'])
    expect(new Set(PLAYER_SHORTCUTS.map((s) => s.group))).toEqual(new Set(['Playback', 'Volume']))
  })

  it('a key that is not in the table is left alone', async () => {
    const { handlePlayerKey: handle } = await import('./keyboard')
    const player = { status: 'playing' as PlayerStatus, currentTime: 0, volume: 0.5, togglePlay: vi.fn(), seek: vi.fn(), endSong: vi.fn(), setVolume: vi.fn() }
    const event = new KeyboardEvent('keydown', { key: 'k', cancelable: true })
    handle(event, player, 100)
    expect(event.defaultPrevented).toBe(false)
    expect(player.togglePlay).not.toHaveBeenCalled()
  })
})
