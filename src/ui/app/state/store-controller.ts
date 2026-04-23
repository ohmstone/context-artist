import type { ReactiveController, ReactiveControllerHost } from 'lit'

export class StoreController implements ReactiveController {
  constructor(
    host: ReactiveControllerHost,
    private store: EventTarget,
    private cb: () => void,
  ) {
    host.addController(this)
  }

  hostConnected() { this.store.addEventListener('change', this.cb) }
  hostDisconnected() { this.store.removeEventListener('change', this.cb) }
}
