// Scans (or rescans) one music source off the main thread (REQ-LIB-001..003, REQ-SRC-005, REQ-NFR-003).
// Writes straight to IndexedDB and reports progress to the page.
import { db } from '../db/schema'
import { scanSource, type ScanProgress, type ScanResult } from '../features/library/scanner'

export interface ScanRequest {
  sourceId: string
  handle: FileSystemDirectoryHandle
}

export type ScanMessage =
  | ({ type: 'progress' } & ScanProgress)
  | ({ type: 'done' } & ScanResult)
  | { type: 'error'; message: string }

const worker = self as unknown as {
  onmessage: ((event: MessageEvent<ScanRequest>) => void) | null
  postMessage(message: ScanMessage): void
}

worker.onmessage = async (event) => {
  const { sourceId, handle } = event.data
  try {
    const result = await scanSource({
      db,
      sourceId,
      handle,
      now: () => Date.now(),
      onProgress: (progress) => worker.postMessage({ type: 'progress', ...progress }),
    })
    worker.postMessage({ type: 'done', ...result })
  } catch (err) {
    worker.postMessage({ type: 'error', message: err instanceof Error ? err.message : String(err) })
  }
}
