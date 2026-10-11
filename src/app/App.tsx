import { getMissingFeatures, isBrave } from '../platform/support'
import { UnsupportedBrowser } from '../ui/UnsupportedBrowser'
import { Shell } from './Shell'

export function App() {
  const missing = getMissingFeatures()
  if (missing.length > 0) return <UnsupportedBrowser missing={missing} brave={isBrave()} />
  return <Shell />
}
