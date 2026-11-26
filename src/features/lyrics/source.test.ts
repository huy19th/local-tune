import { describe, expect, it } from 'vitest'
import { lyricsToolLinks, lyricsKindOf } from './links'
import { lyricsFromNativeTags, readSidecarLyrics } from './source'

describe('REQ-LYR-001: where lyrics come from', () => {
  it('reads the lyrics tag of each format as written', () => {
    expect(lyricsFromNativeTags({ 'ID3v2.4': [{ id: 'USLT', value: { language: 'eng', text: '[00:01.00]Hi' } }] })).toBe('[00:01.00]Hi')
    expect(lyricsFromNativeTags({ vorbis: [{ id: 'UNSYNCEDLYRICS', value: 'Plain' }] })).toBe('Plain')
    expect(lyricsFromNativeTags({ iTunes: [{ id: '©lyr', value: 'From m4a' }] })).toBe('From m4a')
    expect(lyricsFromNativeTags({ vorbis: [{ id: 'TITLE', value: 'x' }] })).toBeNull()
  })

  it('turns an ID3v2 SYLT in milliseconds into LRC', () => {
    const sylt = { timeStampFormat: 2, syncText: [{ text: 'One', timestamp: 1500 }, { text: 'Two', timestamp: 61000 }] }
    expect(lyricsFromNativeTags({ 'ID3v2.3': [{ id: 'SYLT', value: sylt }] })).toBe('[00:01.50]One\n[01:01.00]Two')
  })

  it('finds a .lrc file with the same name, whatever its case', async () => {
    const file = (name: string, text: string) => ({ kind: 'file', name, getFile: async () => new File([text], name) })
    const album = {
      async *values() {
        yield file('01 - Song.mp3', '')
        yield file('01 - SONG.LRC', '\uFEFF[00:01.00]Hello')
      },
    }
    const root = { getDirectoryHandle: async () => album } as unknown as FileSystemDirectoryHandle
    expect(await readSidecarLyrics(root, 'Album/01 - Song.mp3')).toBe('[00:01.00]Hello')
    expect(await readSidecarLyrics(root, 'Album/02 - Other.mp3')).toBeNull()
  })
})

describe('REQ-LYR-003: the Lyrics field', () => {
  it('says whether the text is timed', () => {
    expect(lyricsKindOf('')).toBe('')
    expect(lyricsKindOf('[00:01.00]a\n[00:02.00]b')).toBe('Timed lyrics: 2 lines')
    expect(lyricsKindOf('just words')).toBe('Plain lyrics (no timestamps)')
  })

  it('links to LRCLIB searching for the artist and title', () => {
    const [lrclib, spotscribe] = lyricsToolLinks('Adele', 'Hello / Live')
    expect(lrclib!.href).toBe('https://lrclib.net/search/Adele%20Hello%20%2F%20Live')
    expect(spotscribe!.href).toBe('https://spotscribe.io/spotify-transcript-generator')
    expect(lyricsToolLinks('', '')[0]!.href).toBe('https://lrclib.net/')
  })
})
