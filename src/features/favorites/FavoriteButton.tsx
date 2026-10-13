import { HeartIcon } from '../../ui/icons'
import { favoritesStore, useIsFavorite } from './store'

/**
 * Heart toggle for a song, on song rows and in the player bar.
 *
 * @requirement REQ-FAV-001
 * @see docs/srs/04-favorites.md
 */
export function FavoriteButton({ songId, title, size = 18 }: { songId: string; title: string; size?: number }) {
  const favorite = useIsFavorite(songId)
  return (
    <button
      type="button"
      className={`icon-button favorite-button${favorite ? ' is-favorite' : ''}`}
      aria-label={`Favorite ${title}`}
      aria-pressed={favorite}
      title={favorite ? 'Remove from favorites' : 'Add to favorites'}
      onClick={() => void favoritesStore.getState().toggle(songId)}
    >
      <HeartIcon size={size} filled={favorite} />
    </button>
  )
}
