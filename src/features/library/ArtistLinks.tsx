import { Fragment } from 'react'
import { navigationStore } from '../../app/navigation'
import { artistKeyOf } from './grouping'

/**
 * Artist names one by one, separated by ", ", each opening its own artist page (REQ-LIB-006). A name for which
 * `hasPage` says there is no artist page (an album artist such as "Various Artists") is plain text.
 *
 * @requirement REQ-LIB-011
 * @see docs/srs/02-library.md
 */
export function ArtistLinks({
  names,
  linkClassName = 'song-link',
  hasPage = () => true,
  onOpen = (artistKey) => navigationStore.getState().open({ view: 'Artists', artistKey }),
}: {
  names: readonly string[]
  linkClassName?: string
  hasPage?: (artistKey: string) => boolean
  onOpen?: (artistKey: string) => void
}) {
  return names.map((name, i) => {
    const key = artistKeyOf(name)
    return (
      <Fragment key={key}>
        {i > 0 && ', '}
        {hasPage(key) ? (
          <button
            type="button"
            className={linkClassName}
            onClick={() => onOpen(key)}
            // A double-click on a song row plays the song; on its artist it only opens the artist.
            onDoubleClick={(e) => e.stopPropagation()}
          >
            {name}
          </button>
        ) : (
          <span>{name}</span>
        )}
      </Fragment>
    )
  })
}
