import { useEffect, useState } from 'react'
import { useStore } from 'zustand'
import { navigationStore } from '../../app/navigation'
import type { SongRecord } from '../../db/schema'
import { Cover } from '../../ui/Cover'
import { CloseIcon, NowPlayingIcon } from '../../ui/icons'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { artistKeyOf } from '../library/grouping'
import { libraryStore } from '../library/store'
import { currentLineIndex, type LyricsLine } from '../lyrics/lrc'
import { toggleLyrics, useLyrics } from '../lyrics/store'
import { audioElement, playerStore, useCurrentSong, usePlayer } from '../player/player'
import { toggleNowPlaying, useNowPlayingOpen } from './store'
import './nowPlaying.css'

/** Lines of plain lyrics, or of timed lyrics from the one being sung, shown on the lyrics card. */
const CARD_LINES = 4

/**
 * Opens or closes the Now playing panel.
 *
 * @requirement REQ-UI-018
 * @see docs/srs/07-ui.md
 */
export function NowPlayingButton() {
  const open = useNowPlayingOpen()
  return (
    <button
      type="button"
      className="icon-button toggle now-playing-button"
      aria-label="Now playing"
      aria-pressed={open}
      title="Now playing"
      onClick={() => toggleNowPlaying()}
    >
      <NowPlayingIcon />
    </button>
  )
}

/**
 * The song that is playing, in the queue panel's place: its cover as wide as the panel, title, artists and album
 * (each opening its page), favorite toggle, a card with the first lines of its lyrics (opens the lyrics panel), and
 * the next song in the queue (opens the queue panel). Follows the player. Not on phones, where the player sheet
 * shows the same.
 *
 * @requirement REQ-UI-018
 * @see docs/srs/07-ui.md
 */
export function NowPlayingPanel() {
  const open = useNowPlayingOpen()
  const song = useCurrentSong()

  return (
    <aside className={open ? 'now-playing-panel is-open' : 'now-playing-panel'} aria-label="Now playing">
      <div className="queue-header">
        <h2>Now playing</h2>
        <button
          type="button"
          className="icon-button"
          aria-label="Close now playing"
          title="Close now playing"
          onClick={() => toggleNowPlaying(false)}
        >
          <CloseIcon size={20} />
        </button>
      </div>
      {open && (
        <div className="now-playing-body">
          {song ? (
            <>
              <div className="now-playing-cover">
                <Cover coverId={song.coverId} size={320} />
              </div>
              <SongDetails song={song} />
              <LyricsCard />
              <NextInQueue />
            </>
          ) : (
            <p className="muted">Nothing playing</p>
          )}
        </div>
      )}
    </aside>
  )
}

function SongDetails({ song }: { song: SongRecord }) {
  const openArtist = (artist: string) => navigationStore.getState().open({ view: 'Artists', artistKey: artistKeyOf(artist) })
  const artists = song.artists ?? [song.artist]
  return (
    <div className="now-playing-details">
      <div className="now-playing-names">
        <h3 className="now-playing-song">{song.title}</h3>
        <p className="now-playing-artists">
          {artists.map((artist, i) => (
            <span key={artist}>
              {i > 0 && ', '}
              <button type="button" className="link-button" onClick={() => openArtist(artist)}>
                {artist}
              </button>
            </span>
          ))}
        </p>
        {song.album && (
          <p className="now-playing-album">
            <button
              type="button"
              className="link-button muted"
              onClick={() => navigationStore.getState().open({ view: 'Albums', albumKey: song.albumKey })}
            >
              {song.album}
            </button>
          </p>
        )}
      </div>
      <FavoriteButton songId={song.id} title={song.title} />
    </div>
  )
}

/** The lyrics' first lines (or the line being sung and the next ones); none when the song has no lyrics. */
function LyricsCard() {
  const status = useLyrics((s) => s.status)
  const lyrics = useLyrics((s) => s.lyrics)
  if (status !== 'ready' || !lyrics) return null
  return (
    <button type="button" className="now-playing-card lyrics-card" aria-label="Lyrics: open the lyrics" onClick={() => toggleLyrics(true)}>
      <span className="now-playing-card-title">Lyrics</span>
      {lyrics.timed ? <TimedCardLines lines={lyrics.lines} /> : <CardLines lines={lyrics.lines.slice(0, CARD_LINES)} />}
    </button>
  )
}

function TimedCardLines({ lines }: { lines: readonly LyricsLine[] }) {
  const [current, setCurrent] = useState(() => currentLineIndex(lines, audioElement.currentTime))
  useEffect(() => {
    const update = () => setCurrent(currentLineIndex(lines, audioElement.currentTime))
    update()
    audioElement.addEventListener('timeupdate', update)
    audioElement.addEventListener('seeked', update)
    return () => {
      audioElement.removeEventListener('timeupdate', update)
      audioElement.removeEventListener('seeked', update)
    }
  }, [lines])
  const from = Math.max(0, current)
  return <CardLines lines={lines.slice(from, from + CARD_LINES)} current={current >= 0 ? 0 : -1} />
}

function CardLines({ lines, current = -1 }: { lines: readonly LyricsLine[]; current?: number }) {
  return (
    <span className="lyrics-card-lines">
      {lines.map((line, i) => (
        <span key={i} className={i === current ? 'is-current' : undefined}>
          {line.text || '♪'}
        </span>
      ))}
    </span>
  )
}

/** The song after the current one (the first, when the queue loops); opens the queue panel. */
function NextInQueue() {
  const nextId = usePlayer((s) => {
    if (s.index < 0) return undefined
    if (s.index + 1 < s.queue.length) return s.queue[s.index + 1]
    return s.loop === 'all' ? s.queue[0] : undefined
  })
  const next = useStore(libraryStore, (s) => (nextId ? s.songById.get(nextId) : undefined))
  if (!next) return null
  return (
    <button type="button" className="now-playing-card next-card" onClick={() => playerStore.getState().toggleQueue()}>
      <span className="now-playing-card-title">Next in queue</span>
      <span className="next-card-song">
        <Cover coverId={next.coverId} size={40} />
        <span className="queue-text">
          <span className="queue-title">{next.title}</span>
          <span className="muted">{next.artist}</span>
        </span>
      </span>
    </button>
  )
}
