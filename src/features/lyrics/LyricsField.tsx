import { useId, useMemo } from 'react'
import { lyricsKindOf, lyricsToolLinks } from './links'

/**
 * The tag editor's Lyrics field: plain lyrics or pasted LRC, with links to sites to get timed lyrics from.
 *
 * @requirement REQ-LYR-003
 * @see docs/srs/08-lyrics.md
 */
export function LyricsField({
  value,
  onChange,
  artist,
  title,
}: {
  value: string
  onChange(value: string): void
  artist: string
  title: string
}) {
  const id = useId()
  const kind = useMemo(() => lyricsKindOf(value), [value])
  return (
    <div className="tag-field tag-field-lyrics">
      <label htmlFor={id}>Lyrics</label>
      <textarea
        id={id}
        value={value}
        rows={6}
        spellCheck={false}
        aria-describedby={`${id}-kind ${id}-help`}
        placeholder="Type the lyrics, or paste timed lyrics (LRC: [00:12.34] line)"
        onChange={(e) => onChange(e.currentTarget.value)}
      />
      <p id={`${id}-kind`} className="muted tag-field-hint" aria-live="polite">
        {kind}
      </p>
      <p id={`${id}-help`} className="muted tag-field-hint">
        Where to get timed lyrics?{' '}
        {lyricsToolLinks(artist, title).map((link, i) => (
          <span key={link.name}>
            {i > 0 && ', '}
            <a href={link.href} target="_blank" rel="noreferrer noopener" title={`Opens ${new URL(link.href).hostname} in a new tab`}>
              {link.name}
            </a>
          </span>
        ))}
        . Copy the LRC there and paste it here.
      </p>
    </div>
  )
}
