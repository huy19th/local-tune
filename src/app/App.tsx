import { AppSkin } from '../features/skin/SkinBackdrop'
import { getMissingFeatures, isBrave } from '../platform/support'
import { UnsupportedBrowser } from '../ui/UnsupportedBrowser'
import { UpdatePrompt } from '../ui/UpdatePrompt'
import { Shell } from './Shell'

export function App() {
  const missing = getMissingFeatures()
  if (missing.length > 0) return <UnsupportedBrowser missing={missing} brave={isBrave()} />
  return (
    <>
      {/* REQ-UI-008 */}
      <AppSkin />
      <Shell />
      {/* REQ-UI-011 */}
      <UpdatePrompt />
    </>
  )
}
