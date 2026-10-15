import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearSearch, SEARCH_DELAY_MS, searchStore, setSearchText } from './store'

describe('REQ-LIB-007: search text', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    clearSearch()
  })
  afterEach(() => vi.useRealTimers())

  it('shows the text at once and filters once the user pauses typing', () => {
    setSearchText('ad')
    setSearchText('adele')
    expect(searchStore.getState()).toEqual({ text: 'adele', query: '' })
    vi.advanceTimersByTime(SEARCH_DELAY_MS - 1)
    expect(searchStore.getState().query).toBe('')
    vi.advanceTimersByTime(1)
    expect(searchStore.getState().query).toBe('adele')
  })

  it('empties at once, and a pending search does not come back', () => {
    setSearchText('adele')
    clearSearch()
    expect(searchStore.getState()).toEqual({ text: '', query: '' })
    vi.advanceTimersByTime(SEARCH_DELAY_MS)
    expect(searchStore.getState().query).toBe('')
  })

  it('can filter immediately', () => {
    setSearchText('adele', true)
    expect(searchStore.getState().query).toBe('adele')
  })
})
