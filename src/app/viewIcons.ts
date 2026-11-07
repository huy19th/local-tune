import { AlbumIcon, ArtistIcon, FolderIcon, GearIcon, HeartIcon, NoteIcon, PlaylistIcon, type IconProps } from '../ui/icons'
import type { View } from './navigation'

/** Each top-level view's icon, shared by the sidebar and the page headings (REQ-UI-002). */
export const VIEW_ICONS: Record<View, (p: IconProps) => React.ReactNode> = {
  Songs: NoteIcon,
  Albums: AlbumIcon,
  Artists: ArtistIcon,
  Favorites: HeartIcon,
  Playlists: PlaylistIcon,
  Sources: FolderIcon,
  Settings: GearIcon,
}
