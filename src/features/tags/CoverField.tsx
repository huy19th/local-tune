import { EditIcon, NoteIcon, PlusIcon, TrashIcon } from '../../ui/icons'
import type { CoverImage } from './cover'

/** A cover image with an object URL to show it; null for no cover. */
export type ShownCover = { image: CoverImage; url: string } | null

/**
 * The cover art in the tag editor: a square image, icon buttons under it to change or remove it, and the
 * images accepted (above the buttons). `multiple`: the songs being edited together have different covers.
 *
 * @requirement REQ-TAG-003
 * @requirement REQ-TAG-004
 * @see docs/srs/06-tags.md
 */
export function CoverField({
  cover,
  multiple = false,
  editable,
  problem,
  onPick,
  onRemove,
}: {
  cover: ShownCover
  multiple?: boolean
  editable: boolean
  problem: string | null
  onPick(): void
  onRemove(): void
}) {
  return (
    <>
      <span className="tag-cover-label">Front cover</span>
      {cover ? (
        <img className="cover" src={cover.url} alt="Cover art" />
      ) : multiple ? (
        <span className="cover tag-cover-multiple" role="img" aria-label="Multiple covers">
          <NoteIcon size={64} />
          <span>Multiple covers</span>
        </span>
      ) : (
        <span className="cover" role="img" aria-label="No cover art">
          <NoteIcon size={64} />
        </span>
      )}
      {editable && (
        <>
          <p className="tag-cover-hint muted">JPEG or PNG, up to 5 MB</p>
          <div className="tag-cover-buttons">
            <button
              type="button"
              className="icon-button"
              aria-label={cover || multiple ? 'Change cover' : 'Add cover'}
              title={cover || multiple ? 'Change cover' : 'Add cover'}
              onClick={onPick}
            >
              {cover || multiple ? <EditIcon /> : <PlusIcon />}
            </button>
            {(cover || multiple) && (
              <button type="button" className="icon-button" aria-label="Remove cover" title="Remove cover" onClick={onRemove}>
                <TrashIcon />
              </button>
            )}
          </div>
        </>
      )}
      {problem && (
        <p className="field-problem" role="alert">
          {problem}
        </p>
      )}
    </>
  )
}
