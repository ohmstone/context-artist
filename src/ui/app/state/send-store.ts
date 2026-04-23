// Holds the WS send function so views can use it without prop drilling
let _send: ((msg: unknown) => void) | null = null

export function setSend(fn: (msg: unknown) => void) {
  _send = fn
}

export function send(msg: unknown) {
  _send?.(msg)
}
