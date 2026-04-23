// Map<channel, Set<WebSocket>>
const subs = new Map()

export function sub(socket, channels) {
  for (const ch of channels) {
    if (!subs.has(ch)) subs.set(ch, new Set())
    subs.get(ch).add(socket)
  }
}

export function unsub(socket, channels) {
  for (const ch of channels) {
    subs.get(ch)?.delete(socket)
  }
}

export function drop(socket) {
  for (const set of subs.values()) set.delete(socket)
}

export function send(channels, payload) {
  const seen = new Set()
  const data = JSON.stringify({ ...payload, channels })
  for (const ch of channels) {
    for (const socket of subs.get(ch) ?? []) {
      if (!seen.has(socket)) {
        seen.add(socket)
        try { socket.send(data) } catch (_) {}
      }
    }
  }
}
