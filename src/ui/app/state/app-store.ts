import type { ReactiveControllerHost } from 'lit'
import { StoreController } from './store-controller.ts'

export type WsStatus = 'connecting' | 'open' | 'closed'
export type CurrentView = 'editor' | 'versions' | 'tests' | 'runs' | 'metrics' | 'config'

export interface ServerStatus {
  db: boolean
  ollama: boolean
}

class AppStore extends EventTarget {
  currentObjectiveSlug: string | null = null
  currentView: CurrentView = 'editor'
  wsStatus: WsStatus = 'connecting'
  serverStatus: ServerStatus = { db: false, ollama: false }

  setObjective(slug: string | null) {
    this.currentObjectiveSlug = slug
    this.dispatch()
  }

  setView(view: CurrentView) {
    this.currentView = view
    this.dispatch()
  }

  setWsStatus(status: WsStatus) {
    this.wsStatus = status
    this.dispatch()
  }

  setServerStatus(status: ServerStatus) {
    this.serverStatus = status
    this.dispatch()
  }

  connect(host: ReactiveControllerHost, cb: () => void) {
    new StoreController(host, this, cb)
  }

  private dispatch() {
    this.dispatchEvent(new Event('change'))
  }
}

export const appStore = new AppStore()
