import { AlbumIcon, ArtistIcon, FolderIcon, GearIcon, HeartIcon, NoteIcon, PlaylistIcon, type IconProps } from '../ui/icons'
import type { View } from './navigation'

/** Each top-level view's icon, shown in the sidebar and the tab bar. */
export const VIEW_ICONS: Record<View, (p: IconProps) => React.ReactNode> = {
  Songs: NoteIcon,
  Albums: AlbumIcon,
  Artists: ArtistIcon,
  Favorites: HeartIcon,
  Playlists: PlaylistIcon,
  Sources: FolderIcon,
  Settings: GearIcon,
}
