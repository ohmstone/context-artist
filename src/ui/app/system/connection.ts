import { appStore } from '../state/app-store.ts'
import { runStore, isRunEvent } from '../state/run-store.ts'
import { objectiveStore } from '../state/objective-store.ts'

export interface Connection {
  send: (msg: unknown) => void
  close: () => void
}

async function fetchStatus() {
  try {
    const res = await fetch('/api/status')
    if (res.ok) {
      const s = await res.json()
      appStore.setServerStatus({ db: !!s.db, ollama: !!s.ollama })
    }
  } catch {}
}

export function createConnection(): Connection {
  let ws: WebSocket | null = null
  let destroyed = false

  fetchStatus()

  function connect() {
    if (destroyed) return
    ws = new WebSocket(`ws://${location.host}/socket`)
    appStore.setWsStatus('connecting')

    ws.addEventListener('open', () => {
      appStore.setWsStatus('open')
      // Re-subscribe to firehose on every (re)connect so status broadcasts arrive
      ws!.send(JSON.stringify({ type: 'sub', channels: ['firehose'] }))
      fetchStatus()
    })

    ws.addEventListener('message', e => {
      let msg: unknown
      try { msg = JSON.parse(e.data) } catch { return }
      if (isServerStatus(msg)) {
        appStore.setServerStatus({ db: (msg as any).db, ollama: (msg as any).ollama })
        return
      }
      if (isDraftUpdated(msg)) { objectiveStore.refreshDraft((msg as any).objective); return }
      if (isRunEvent(msg)) runStore.handleEvent(msg)
    })

    ws.addEventListener('close', () => {
      ws = null
      appStore.setWsStatus('closed')
      if (!destroyed) setTimeout(connect, 2000)
    })

    ws.addEventListener('error', () => {
      ws?.close()
    })
  }

  connect()

  return {
    send(msg) {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg))
    },
    close() {
      destroyed = true
      ws?.close()
    },
  }
}

function isServerStatus(msg: unknown): boolean {
  return typeof msg === 'object' && msg !== null && (msg as any).type === 'server.status'
}

function isDraftUpdated(msg: unknown): boolean {
  return typeof msg === 'object' && msg !== null && (msg as any).type === 'draft.updated' && typeof (msg as any).objective === 'string'
}
