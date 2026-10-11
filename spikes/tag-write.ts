// Spike S2: exposes taglib-wasm to the Playwright test so it runs in real Chromium.
import { applyTags, type TagInput } from 'taglib-wasm'

declare global {
  interface Window {
    spikeApplyTags: (bytes: Uint8Array, tags: Partial<TagInput>) => Promise<Uint8Array>
    spikeReady: boolean
  }
}

window.spikeApplyTags = (bytes, tags) => applyTags(bytes, tags)
window.spikeReady = true
