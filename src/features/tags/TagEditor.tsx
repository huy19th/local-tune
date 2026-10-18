import { useEffect, useId, useRef, useState } from 'react'
import type { SongRecord } from '../../db/schema'
import { Dialog } from '../../ui/Dialog'
import { EditIcon, NoteIcon, PlusIcon, TrashIcon } from '../../ui/icons'
import { showToast } from '../../ui/toastStore'
import { useLibrary } from '../library/store'
import { coverProblemOf, imageTypeOf, MAX_COVER_BYTES, type CoverImage } from './cover'
import { closeTagEditor, loadSongTags, saveSongTags, TagSaveError, useTagEditor } from './editor'
import {
  changesOf,
  EDITABLE_FORMATS,
  problemsOf,
  TAG_FIELDS,
  valuesOf,
  type TagField,
  type TagValues,
} from './form'

/** The tag editor dialog, open while a song is being edited. Rendered once, by the app shell. */
export function TagEditor() {
  const songId = useTagEditor((s) => s.songId)
  const song = useLibrary((s) => (songId ? s.songById.get(songId) : undefined))
  if (!songId || !song) return null
  // Keyed by song, so editing another song starts from its own tags.
  return <TagEditorDialog key={song.id} song={song} />
}

/** A cover image with an object URL to show it; null for no cover. */
type ShownCover = { image: CoverImage; url: string } | null

type Loaded = { initial: TagValues; cover: ShownCover } | { error: string }

function showCover(image: CoverImage, urls: string[]): ShownCover {
  const url = URL.createObjectURL(new Blob([image.data as Uint8Array<ArrayBuffer>], { type: image.mimeType }))
  urls.push(url)
  return { image, url }
}

/**
 * The picked file as a cover image, or why it can't be one. Only the first 5 MB + 1 byte are read: enough to
 * tell a file is too large without reading all of it.
 *
 * @requirement REQ-TAG-003
 * @see docs/srs/06-tags.md
 */
async function coverImageOf(file: File): Promise<CoverImage | string> {
  const data = new Uint8Array(await file.slice(0, MAX_COVER_BYTES + 1).arrayBuffer())
  const problem = coverProblemOf(data)
  if (problem) return problem
  const mimeType = imageTypeOf(data)!
  try {
    const bitmap = await createImageBitmap(new Blob([data], { type: mimeType }))
    bitmap.close()
  } catch {
    return 'That image can’t be read. Choose another JPEG or PNG.'
  }
  return { mimeType, data }
}

const reasonOf = (err: unknown) => {
  if (err instanceof DOMException && err.name === 'NotFoundError') return 'the file was moved or deleted'
  if (err instanceof DOMException && err.name === 'NotAllowedError') return 'no permission to change the file'
  return err instanceof Error ? err.message : String(err)
}

/**
 * Edit-tags form: cover art, title, artist, album, album artist, track, disc, year and genre, read from the
 * file. Saving writes only the changed tags (and the cover, if it was changed or removed); Cancel or Escape
 * discard them. Formats that can't be written show the tags read-only, with the reason.
 *
 * @requirement REQ-TAG-001
 * @requirement REQ-TAG-002
 * @requirement REQ-TAG-003
 * @see docs/srs/06-tags.md
 */
function TagEditorDialog({ song }: { song: SongRecord }) {
  // Kept from the first render: the song record changes when the save updates the library.
  const [original] = useState(song)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [values, setValues] = useState<TagValues | null>(null)
  /** The new cover (null: removed); null itself while the cover is unchanged. */
  const [coverEdit, setCoverEdit] = useState<{ cover: ShownCover } | null>(null)
  const [coverProblem, setCoverProblem] = useState<string | null>(null)
  const [problems, setProblems] = useState<Partial<Record<TagField, string>>>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const id = useId()
  const editable = EDITABLE_FORMATS.has(original.format)
  const coverInput = useRef<HTMLInputElement>(null)

  // Object URLs of the covers shown, revoked when the editor closes.
  const coverUrls = useRef<string[]>([])
  useEffect(() => {
    const urls = coverUrls.current
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  useEffect(() => {
    let current = true
    loadSongTags(original).then(
      ({ props, cover }) => {
        if (!current) return
        const initial = valuesOf(props)
        setLoaded({ initial, cover: cover && showCover(cover, coverUrls.current) })
        setValues(initial)
      },
      (err: unknown) => current && setLoaded({ error: `Couldn't read the tags: ${reasonOf(err)}.` }),
    )
    return () => {
      current = false
    }
  }, [original])

  const pickCover = async (file: File) => {
    setCoverProblem(null)
    const image = await coverImageOf(file)
    if (typeof image === 'string') setCoverProblem(image)
    else setCoverEdit({ cover: showCover(image, coverUrls.current) })
  }

  const close = () => {
    if (!saving) closeTagEditor()
  }

  const save = async () => {
    if (!loaded || 'error' in loaded || !values) return
    const found = problemsOf(values)
    setProblems(found)
    if (Object.keys(found).length > 0) return
    const changes = changesOf(loaded.initial, values)
    const cover = coverEdit ? (coverEdit.cover?.image ?? null) : undefined
    if (Object.keys(changes).length === 0 && cover === undefined) return closeTagEditor()

    setSaving(true)
    setSaveError(null)
    try {
      const updated = await saveSongTags(original, changes, cover)
      closeTagEditor()
      showToast(`Saved tags of “${updated.title}”.`)
    } catch (err) {
      setSaving(false)
      setSaveError(err instanceof TagSaveError ? err.message : `Couldn't save the tags: ${reasonOf(err)}.`)
    }
  }

  return (
    <Dialog title="Edit tags" className="tag-editor" dismissible onClose={close}>
      <p className="tag-editor-file muted" title={original.relPath}>
        {original.relPath.slice(original.relPath.lastIndexOf('/') + 1)}
      </p>
      {loaded === null && <p className="muted">Reading tags…</p>}
      {loaded && 'error' in loaded && (
        <>
          <p role="alert" className="field-problem">
            {loaded.error}
          </p>
          <div className="dialog-buttons">
            <button type="button" onClick={close}>
              Close
            </button>
          </div>
        </>
      )}
      {values && loaded && 'initial' in loaded && (
        <form
          aria-label="Tags"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <div className="tag-editor-body">
            <fieldset className="tag-cover" disabled={!editable || saving}>
              <CoverField
                cover={coverEdit ? coverEdit.cover : loaded.cover}
                editable={editable}
                problem={coverProblem}
                onPick={() => coverInput.current?.click()}
                onRemove={() => {
                  setCoverProblem(null)
                  setCoverEdit({ cover: null })
                }}
              />
              <input
                ref={coverInput}
                type="file"
                accept="image/jpeg,image/png"
                hidden
                aria-label="Cover image file"
                onChange={(e) => {
                  const file = e.currentTarget.files?.[0]
                  e.currentTarget.value = '' // so picking the same file again still fires
                  if (file) void pickCover(file)
                }}
              />
            </fieldset>
            <div className="tag-editor-main">
              {!editable && (
                <p className="tag-editor-note">
                  {original.format.toUpperCase()} tags can't be edited here: other apps would show non-Latin text
                  in them garbled. They are shown read-only.
                </p>
              )}
              <fieldset className="tag-fields" disabled={!editable || saving}>
                {TAG_FIELDS.map((field) => {
                  const fieldId = `${id}-${field.key}`
                  const numeric = 'max' in field
                  const problem = problems[field.key]
                  return (
                    <div key={field.key} className={`tag-field tag-field-${numeric ? 'number' : 'text'} tag-field-${field.key}`}>
                      <label htmlFor={fieldId}>{field.label}</label>
                      <input
                        id={fieldId}
                        value={values[field.key]}
                        inputMode={numeric ? 'numeric' : undefined}
                        aria-invalid={problem ? true : undefined}
                        aria-describedby={problem ? `${fieldId}-problem` : undefined}
                        onChange={(e) => {
                          const value = e.currentTarget.value
                          setValues((v) => v && { ...v, [field.key]: value })
                          if (problem) {
                            setProblems((p) => {
                              const next = { ...p }
                              delete next[field.key]
                              return next
                            })
                          }
                        }}
                      />
                      {problem && (
                        <p id={`${fieldId}-problem`} className="field-problem" role="alert">
                          {problem}
                        </p>
                      )}
                    </div>
                  )
                })}
              </fieldset>
              {saveError && (
                <p className="field-problem" role="alert">
                  {saveError}
                </p>
              )}
            </div>
          </div>
          <div className="dialog-buttons">
            <button type="button" onClick={close} disabled={saving}>
              {editable ? 'Cancel' : 'Close'}
            </button>
            {editable && (
              <button type="submit" className="primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            )}
          </div>
        </form>
      )}
    </Dialog>
  )
}

/**
 * The cover art in the tag editor: a square image, icon buttons under it to change or remove it, and the
 * images accepted (above the buttons).
 *
 * @requirement REQ-TAG-003
 * @see docs/srs/06-tags.md
 */
function CoverField({
  cover,
  editable,
  problem,
  onPick,
  onRemove,
}: {
  cover: ShownCover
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
              aria-label={cover ? 'Change cover' : 'Add cover'}
              title={cover ? 'Change cover' : 'Add cover'}
              onClick={onPick}
            >
              {cover ? <EditIcon /> : <PlusIcon />}
            </button>
            {cover && (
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
