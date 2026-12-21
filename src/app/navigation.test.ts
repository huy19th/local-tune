import { beforeEach, describe, expect, it } from 'vitest'
import { navigationStore } from './navigation'

const state = () => navigationStore.getState()

describe('REQ-UI-021: navigation history', () => {
  beforeEach(() => navigationStore.setState({ route: null, history: [], forward: [] }))

  it('remembers every page change, views from the nav included', () => {
    state().show('Songs')
    state().show('Albums')
    state().open({ view: 'Albums', albumKey: 'a' })
    expect(state().history).toEqual([{ view: 'Songs' }, { view: 'Albums' }])
    state().back()
    expect(state().route).toEqual({ view: 'Albums' })
    state().back()
    expect(state().route).toEqual({ view: 'Songs' })
    state().back() // nothing left: stays
    expect(state().route).toEqual({ view: 'Songs' })
  })

  it('goes forward to the pages left with Back, until a new page is opened', () => {
    state().show('Songs')
    state().open({ view: 'Artists', artistKey: 'x' })
    state().open({ view: 'Albums', albumKey: 'a' })
    state().back()
    state().back()
    expect(state().route).toEqual({ view: 'Songs' })
    state().next()
    expect(state().route).toEqual({ view: 'Artists', artistKey: 'x' })
    state().next()
    expect(state().route).toEqual({ view: 'Albums', albumKey: 'a' })
    state().next() // nothing ahead: stays
    expect(state().route).toEqual({ view: 'Albums', albumKey: 'a' })

    state().back()
    state().show('Playlists')
    expect(state().forward).toEqual([])
  })

  it('does not record showing the page that is already shown', () => {
    state().show('Songs')
    state().show('Songs')
    expect(state().history).toEqual([])
  })
})
