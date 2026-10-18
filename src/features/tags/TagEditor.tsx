import { useEffect, useId, useState } from 'react'
import type { SongRecord } from '../../db/schema'
import { Dialog } from '../../ui/Dialog'
import { showToast } from '../../ui/toastStore'
import { useLibrary } from '../library/store'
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

type Loaded = { initial: TagValues } | { error: string }

const reasonOf = (err: unknown) => {
  if (err instanceof DOMException && err.name === 'NotFoundError') return 'the file was moved or deleted'
  if (err instanceof DOMException && err.name === 'NotAllowedError') return 'no permission to change the file'
  return err instanceof Error ? err.message : String(err)
}

/**
 * Edit-tags form: title, artist, album, album artist, track, disc, year and genre, read from the file.
 * Saving writes only the changed tags; Cancel or Escape discard them. Formats that can't be written show
 * the tags read-only, with the reason.
 *
 * @requirement REQ-TAG-001
 * @requirement REQ-TAG-002
 * @see docs/srs/06-tags.md
 */
function TagEditorDialog({ song }: { song: SongRecord }) {
  // Kept from the first render: the song record changes when the save updates the library.
  const [original] = useState(song)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [values, setValues] = useState<TagValues | null>(null)
  const [problems, setProblems] = useState<Partial<Record<TagField, string>>>({})
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const id = useId()
  const editable = EDITABLE_FORMATS.has(original.format)

  useEffect(() => {
    let current = true
    loadSongTags(original).then(
      (props) => {
        if (!current) return
        const initial = valuesOf(props)
        setLoaded({ initial })
        setValues(initial)
      },
      (err: unknown) => current && setLoaded({ error: `Couldn't read the tags: ${reasonOf(err)}.` }),
    )
    return () => {
      current = false
    }
  }, [original])

  const close = () => {
    if (!saving) closeTagEditor()
  }

  const save = async () => {
    if (!loaded || 'error' in loaded || !values) return
    const found = problemsOf(values)
    setProblems(found)
    if (Object.keys(found).length > 0) return
    const changes = changesOf(loaded.initial, values)
    if (Object.keys(changes).length === 0) return closeTagEditor()

    setSaving(true)
    setSaveError(null)
    try {
      const updated = await saveSongTags(original, changes)
      closeTagEditor()
      showToast(`Saved tags of “${updated.title}”.`)
    } catch (err) {
      setSaving(false)
      setSaveError(err instanceof TagSaveError ? err.message : `Couldn't save the tags: ${reasonOf(err)}.`)
    }
  }

  return (
    <Dialog title="Edit tags" className="tag-editor" onClose={close}>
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
      {values && (
        <form
          aria-label="Tags"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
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
                <div key={field.key} className={`tag-field tag-field-${numeric ? 'number' : 'text'}`}>
                  <label htmlFor={fieldId}>{field.label}</label>
                  <input
                    id={fieldId}
                    value={values[field.key]}
                    inputMode={numeric ? 'numeric' : undefined}
                    autoFocus={field.key === 'title' && editable}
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
