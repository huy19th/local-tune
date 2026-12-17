import type { SongRecord } from '../../db/schema'
import { AddToQueueIcon, EditIcon, PlayNextIcon } from '../../ui/icons'
import { showToast } from '../../ui/toastStore'
import { playerStore } from '../player/player'
import { openBatchTagEditor, openTagEditor } from '../tags/editor'
import type { MenuAction } from './ActionMenu'

/** Play next, Add to queue, Add to playlist and Edit tags for one song (REQ-LIB-004) or several (REQ-LIB-009). */
export function songActions(songs: readonly SongRecord[]): MenuAction[] {
  const ids = songs.map((s) => s.id)
  const one = songs.length === 1 ? songs[0]! : undefined
  return [
    {
      label: 'Play next',
      icon: <PlayNextIcon size={16} />,
      onSelect: () => {
        playerStore.getState().playNext(ids)
        showToast(one ? `“${one.title}” will play next.` : `${ids.length} songs will play next.`)
      },
    },
    {
      label: 'Add to queue',
      icon: <AddToQueueIcon size={16} />,
      onSelect: () => {
        playerStore.getState().addToQueue(ids)
        showToast(one ? `Added “${one.title}” to the queue.` : `Added ${ids.length} songs to the queue.`)
      },
    },
    'add-to-playlist',
    {
      label: 'Edit tags',
      icon: <EditIcon size={16} />,
      onSelect: () => void (one ? openTagEditor(one) : openBatchTagEditor(songs)),
    },
  ]
}
