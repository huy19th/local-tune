import { describe, expect, it } from 'vitest'
import { queueSkippingUnavailable } from './queue'

const unavailable = new Set(['b', 'd'])
const isUnavailable = (id: string) => unavailable.has(id)

describe('REQ-PL-003: play a list, skipping unavailable songs', () => {
  it('leaves unavailable songs out of the queue', () => {
    expect(queueSkippingUnavailable(['a', 'b', 'c', 'd'], isUnavailable)).toEqual({ songIds: ['a', 'c'], start: 0 })
  })

  it('starts at the clicked song', () => {
    expect(queueSkippingUnavailable(['a', 'b', 'c', 'd', 'e'], isUnavailable, 2)).toEqual({ songIds: ['a', 'c', 'e'], start: 1 })
  })

  it('keeps a clicked unavailable song, so playing it can ask for access', () => {
    expect(queueSkippingUnavailable(['a', 'b', 'c'], isUnavailable, 1)).toEqual({ songIds: ['a', 'b', 'c'], start: 1 })
  })

  it('queues everything when nothing is available', () => {
    expect(queueSkippingUnavailable(['b', 'd'], isUnavailable)).toEqual({ songIds: ['b', 'd'], start: 0 })
  })
})
