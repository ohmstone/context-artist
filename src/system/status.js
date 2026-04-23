import { isDbReady, initDb } from '../db/schema.js'

let _ollamaUrl = 'http://localhost:11434'
let _ollamaReady = false
let _pollTimer = null
let _broadcast = null  // set by server after WS is ready

export function setOllamaUrl(url) {
  _ollamaUrl = url
}

export function setBroadcast(fn) {
  _broadcast = fn
}

export function getStatus() {
  return { db: isDbReady(), ollama: _ollamaReady }
}

export function openDb(filePath) {
  initDb(filePath)
  _broadcastStatus()
}

async function _checkOllama() {
  let next = false
  try {
    const res = await fetch(`${_ollamaUrl}/api/tags`, { signal: AbortSignal.timeout(3000) })
    next = res.ok
  } catch {
    next = false
  }
  if (next !== _ollamaReady) {
    _ollamaReady = next
    _broadcastStatus()
  }
}

function _broadcastStatus() {
  if (_broadcast) {
    _broadcast({ type: 'server.status', ...getStatus() })
  }
}

export function startPolling(intervalMs = 10_000) {
  _checkOllama()
  _pollTimer = setInterval(_checkOllama, intervalMs)
}

export function stopPolling() {
  if (_pollTimer) clearInterval(_pollTimer)
  _pollTimer = null
}
