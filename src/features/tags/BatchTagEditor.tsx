import { useEffect, useId, useRef, useState } from 'react'
import type { SongRecord } from '../../db/schema'
import { Dialog } from '../../ui/Dialog'
import { showToast } from '../../ui/toastStore'
import {
  BATCH_FIELDS,
  batchChangesOf,
  batchProblemsOf,
  batchSummaryOf,
  batchValuesOf,
  songCount,
  type BatchField,
  type BatchResult,
  type BatchValues,
  type SharedValues,
} from './batch'
import { CoverField, type ShownCover } from './CoverField'
import { coverImageOf, showCover } from './coverInput'
import { closeTagEditor, loadSharedTags, saveBatchTags, TagSaveError } from './editor'
import { EDITABLE_FORMATS } from './form'

type Loaded = { shared: SharedValues; cover: ShownCover | 'multiple' } | { error: string }

/** How far reading or saving has got: file `done + 1` of `total` is in progress. */
type Progress = { done: number; total: number }

/** The first few titles, for the line under the heading. */
const titlesOf = (songs: readonly SongRecord[]) => {
  const shown = songs.slice(0, 3).map((s) => s.title)
  return songs.length > shown.length ? `${shown.join(', ')} and ${songs.length - shown.length} more` : shown.join(', ')
}

/**
 * Edit-tags form for several songs at once: artist, album, album artist, disc, year, genre and the front
 * cover. A field shows the value every song shares, or "Multiple values"; saving writes only the changed
 * fields into every song, one file at a time, with progress, and lists the files that failed. WAV songs are
 * skipped.
 *
 * @requirement REQ-TAG-004
 * @see docs/srs/06-tags.md
 */
export function BatchTagEditorDialog({ songs }: { songs: readonly SongRecord[] }) {
  // Kept from the first render: the song records change when the save updates the library.
  const [original] = useState(songs)
  const editable = original.filter((s) => EDITABLE_FORMATS.has(s.format))
  const readOnly = original.length - editable.length
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [reading, setReading] = useState<Progress | null>(null)
  const [values, setValues] = useState<BatchValues | null>(null)
  /** The new cover (null: removed); null itself while the cover is unchanged. */
  const [coverEdit, setCoverEdit] = useState<{ cover: ShownCover } | null>(null)
  const [coverProblem, setCoverProblem] = useState<string | null>(null)
  const [problems, setProblems] = useState<Partial<Record<BatchField, string>>>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState<Progress | null>(null)
  const [stopping, setStopping] = useState(false)
  /** A save that left songs unsaved, shown instead of the form. */
  const [result, setResult] = useState<BatchResult | null>(null)
  const stop = useRef(false)
  const id = useId()
  const coverInput = useRef<HTMLInputElement>(null)

  // Object URLs of the covers shown, revoked when the editor closes.
  const coverUrls = useRef<string[]>([])
  useEffect(() => {
    const urls = coverUrls.current
    return () => urls.forEach((url) => URL.revokeObjectURL(url))
  }, [])

  useEffect(() => {
    let current = true
    if (!original.some((s) => EDITABLE_FORMATS.has(s.format))) return
    loadSharedTags(original, (done, total) => current && setReading({ done, total })).then(
      ({ shared, cover }) => {
        if (!current) return
        setLoaded({ shared, cover: cover === 'multiple' ? cover : cover && showCover(cover, coverUrls.current) })
        setValues(batchValuesOf(shared))
      },
      (err: unknown) => current && setLoaded({ error: err instanceof Error ? err.message : String(err) }),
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
    const found = batchProblemsOf(values)
    setProblems(found)
    if (Object.keys(found).length > 0) return
    const changes = batchChangesOf(loaded.shared, values)
    const cover = coverEdit ? (coverEdit.cover?.image ?? null) : undefined
    if (Object.keys(changes).length === 0 && cover === undefined) return closeTagEditor()

    stop.current = false
    setStopping(false)
    setSaving({ done: 0, total: editable.length })
    setSaveError(null)
    try {
      const done = await saveBatchTags(original, changes, cover, {
        onProgress: (done, total) => setSaving({ done, total }),
        stopped: () => stop.current,
      })
      setSaving(null)
      if (done.failed.length > 0) setResult(done)
      else if (done.saved === 0 && done.refused > 0) {
        setSaveError('Local Tune needs permission to change files in these songs’ folders to save tags. Nothing was changed.')
      } else {
        closeTagEditor()
        showToast(batchSummaryOf(done))
      }
    } catch (err) {
      setSaving(null)
      setSaveError(err instanceof TagSaveError ? err.message : `Couldn't save the tags: ${String(err)}.`)
    }
  }

  const sharedCover = loaded && 'shared' in loaded ? loaded.cover : null
  const shownCover = coverEdit ? coverEdit.cover : sharedCover === 'multiple' ? null : sharedCover

  return (
    <Dialog title={`Edit tags of ${songCount(original.length)}`} className="tag-editor" dismissible onClose={close}>
      <p className="tag-editor-file muted" title={original.map((s) => s.title).join('\n')}>
        {titlesOf(original)}
      </p>
      {result ? (
        <>
          <p role="alert" className="field-problem">
            {batchSummaryOf(result)}
          </p>
          <ul className="tag-batch-failures" aria-label="Songs not saved">
            {result.failed.map((f, i) => (
              <li key={i}>
                <strong>{f.title}</strong>: {f.reason}
              </li>
            ))}
          </ul>
          <div className="dialog-buttons">
            <button type="button" onClick={closeTagEditor}>
              Close
            </button>
          </div>
        </>
      ) : editable.length === 0 ? (
        <>
          <p className="tag-editor-note">
            WAV tags can't be edited here: other apps would show non-Latin text in them garbled.
          </p>
          <div className="dialog-buttons">
            <button type="button" onClick={close}>
              Close
            </button>
          </div>
        </>
      ) : loaded === null ? (
        <p className="muted" role="status">
          Reading tags{reading && reading.total > 1 ? ` (${reading.done + 1} of ${reading.total})` : ''}…
        </p>
      ) : 'error' in loaded ? (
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
      ) : (
        values && (
          <form
            aria-label="Tags"
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              void save()
            }}
          >
            <div className="tag-editor-body">
              <fieldset className="tag-cover" disabled={!!saving}>
                <CoverField
                  cover={shownCover}
                  multiple={!coverEdit && sharedCover === 'multiple'}
                  editable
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
                {readOnly > 0 && (
                  <p className="tag-editor-note">
                    {readOnly === 1 ? '1 WAV song' : `${readOnly.toLocaleString()} WAV songs`} can't be edited here and
                    will be skipped.
                  </p>
                )}
                <fieldset className="tag-fields tag-fields-batch" disabled={!!saving}>
                  {BATCH_FIELDS.map((field) => {
                    const fieldId = `${id}-${field.key}`
                    const numeric = 'max' in field
                    const problem = problems[field.key]
                    return (
                      <div key={field.key} className={`tag-field tag-field-${numeric ? 'number' : 'text'} tag-field-${field.key}`}>
                        <label htmlFor={fieldId}>{field.label}</label>
                        <input
                          id={fieldId}
                          value={values[field.key]}
                          placeholder={loaded.shared[field.key] === null ? 'Multiple values' : undefined}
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
                {saving && (
                  <p className="muted" role="status">
                    Saving {(saving.done + 1).toLocaleString()} of {saving.total.toLocaleString()}…
                  </p>
                )}
                {saveError && (
                  <p className="field-problem" role="alert">
                    {saveError}
                  </p>
                )}
              </div>
            </div>
            <div className="dialog-buttons">
              {saving ? (
                <button
                  type="button"
                  disabled={stopping}
                  onClick={() => {
                    stop.current = true
                    setStopping(true)
                  }}
                >
                  {stopping ? 'Stopping…' : 'Stop'}
                </button>
              ) : (
                <button type="button" onClick={close}>
                  Cancel
                </button>
              )}
              <button type="submit" className="primary" disabled={!!saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        )
      )}
    </Dialog>
  )
}
