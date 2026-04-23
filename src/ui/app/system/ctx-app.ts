import { html, css, LitElement } from 'lit'
import { customElement, state } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'
import { appStore, type WsStatus, type ServerStatus } from '../state/app-store.ts'
import { objectiveStore } from '../state/objective-store.ts'
import { send } from '../state/send-store.ts'
import '../views/ctx-sidebar.ts'
import '../views/ctx-objective-shell.ts'
import '../components/ctx-file-picker.ts'
import { type FsListData, type FsRoot } from '../components/ctx-file-picker.ts'

@customElement('ctx-app')
export class CtxApp extends LitElement {
  static styles = [hostStyles, css`
    :host {
      display: flex;
      height: 100vh;
      background: #0e0e10;
      color: #d4d4d4;
    }
    .sidebar {
      width: 220px;
      flex-shrink: 0;
      border-right: 1px solid #2a2a2e;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .main {
      flex: 1;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .status-bar {
      font-size: 0.68rem;
      color: #777;
      padding: 3px 10px;
      border-bottom: 1px solid #1a1a1e;
      flex-shrink: 0;
    }
    ctx-objective-shell {
      flex: 1;
      overflow: hidden;
    }

    /* Overlay backdrop */
    .overlay {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.75);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 100;
    }
    .overlay-card {
      background: #18181b;
      border: 1px solid #3f3f46;
      border-radius: 8px;
      padding: 28px 32px;
      width: 380px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .overlay-card h2 {
      margin: 0;
      font-size: 1rem;
      font-weight: 600;
      color: #e4e4e7;
    }
    .overlay-card p {
      margin: 0;
      font-size: 0.8rem;
      color: #a1a1aa;
      line-height: 1.5;
    }
    .overlay-card input[type="text"] {
      width: 100%;
      box-sizing: border-box;
      background: #09090b;
      border: 1px solid #3f3f46;
      border-radius: 5px;
      color: #e4e4e7;
      padding: 7px 10px;
      font-size: 0.82rem;
      font-family: monospace;
    }
    .overlay-card input[type="text"]:focus {
      outline: none;
      border-color: #6366f1;
    }
    .overlay-card button {
      align-self: flex-end;
      background: #6366f1;
      color: #fff;
      border: none;
      border-radius: 5px;
      padding: 7px 18px;
      font-size: 0.82rem;
      cursor: pointer;
    }
    .overlay-card button:hover { background: #4f46e5; }
    .overlay-card .error {
      font-size: 0.78rem;
      color: #f87171;
    }
    .open-btn { align-self: flex-end; }

    /* Ollama warning banner */
    .ollama-banner {
      position: fixed;
      inset: 0;
      background: rgba(0,0,0,0.75);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 99;
    }
    .ollama-card {
      background: #18181b;
      border: 1px solid #854d0e;
      border-radius: 8px;
      padding: 24px 28px;
      width: 340px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .ollama-card h2 {
      margin: 0;
      font-size: 0.95rem;
      font-weight: 600;
      color: #fbbf24;
    }
    .ollama-card p {
      margin: 0;
      font-size: 0.8rem;
      color: #a1a1aa;
      line-height: 1.5;
    }
  `]

  @state() private _dbPath = ''
  @state() private _dbError = ''
  @state() private _submitting = false

  // File picker data (fetched here, passed down as props)
  @state() private _fsRoots: FsRoot[] = []
  @state() private _fsListing: FsListData | null = null
  @state() private _fsLoading = false
  @state() private _fsError = ''

  constructor() {
    super()
    appStore.connect(this, () => this.requestUpdate())
    objectiveStore.connect(this, () => this.requestUpdate())
  }

  connectedCallback() {
    super.connectedCallback()
    send({ type: 'sub', channels: ['firehose'] })
    objectiveStore.load()
    this._loadRoots()
  }

  private async _loadRoots() {
    this._fsLoading = true
    this._fsError = ''
    try {
      const res = await fetch('/api/fs/roots')
      const data = await res.json()
      this._fsRoots = data.roots
      if (data.roots.length === 1) {
        await this._loadDir(data.roots[0].path)
      } else {
        this._fsListing = null
      }
    } catch (e: any) {
      this._fsError = e.message
    } finally {
      this._fsLoading = false
    }
  }

  private async _loadDir(path: string | null) {
    if (path === null) { this._fsListing = null; return }
    this._fsLoading = true
    this._fsError = ''
    try {
      const res = await fetch(`/api/fs/list?dir=${encodeURIComponent(path)}`)
      const data = await res.json()
      if (!res.ok) {
        this._fsError = data.error ?? 'Error'
      } else {
        this._fsListing = { dir: data.dir, parent: data.parent, entries: data.entries }
      }
    } catch (e: any) {
      this._fsError = e.message
    } finally {
      this._fsLoading = false
    }
  }

  private async _submitDb() {
    if (!this._dbPath.trim()) return
    this._submitting = true
    this._dbError = ''
    try {
      const res = await fetch('/api/config/db', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ path: this._dbPath }),
      })
      const data = await res.json()
      if (!res.ok) {
        this._dbError = data.error ?? 'Unknown error'
      } else {
        appStore.setServerStatus({ db: data.db, ollama: data.ollama })
        if (data.db) objectiveStore.load()
      }
    } catch (e: any) {
      this._dbError = e.message
    } finally {
      this._submitting = false
    }
  }

  render() {
    const wsStatus: WsStatus = appStore.wsStatus
    const serverStatus: ServerStatus = appStore.serverStatus
    const objectives = objectiveStore.objectives
    const selectedSlug = appStore.currentObjectiveSlug

    return html`
      <div class="sidebar">
        <ctx-sidebar
          .objectives=${objectives}
          .selectedSlug=${selectedSlug}
          @objective-select=${(e: CustomEvent) => appStore.setObjective(e.detail)}
          @objective-create=${(e: CustomEvent) => objectiveStore.saveObjective({ name: e.detail })}
        ></ctx-sidebar>
      </div>
      <div class="main">
        <div class="status-bar">ws: ${wsStatus}</div>
        <ctx-objective-shell></ctx-objective-shell>
      </div>

      ${!serverStatus.db ? this._renderDbModal() : ''}
      ${serverStatus.db && !serverStatus.ollama ? this._renderOllamaWarning() : ''}
    `
  }

  private _renderDbModal() {
    return html`
      <div class="overlay">
        <div class="overlay-card" style="width:480px">
          <h2>Choose a database</h2>
          <p>Browse to an existing <code style="font-family:monospace;font-size:0.78rem;color:#a0a0d0;background:#09090b;padding:1px 4px;border-radius:2px">.db</code> file, or navigate to a folder and name a new one.</p>

          <ctx-file-picker
            filter=".db"
            .roots=${this._fsRoots}
            .listing=${this._fsListing}
            .loading=${this._fsLoading}
            .loadError=${this._fsError}
            @ctx-navigate=${(e: CustomEvent) => this._loadDir(e.detail.path)}
            @ctx-path-change=${(e: CustomEvent) => { this._dbPath = e.detail.path }}
            @ctx-file-submit=${this._submitDb}
          ></ctx-file-picker>

          ${this._dbError ? html`<span class="error">${this._dbError}</span>` : ''}
          <button
            class="open-btn"
            ?disabled=${this._submitting || !this._dbPath.trim()}
            @click=${this._submitDb}
          >${this._submitting ? 'Opening…' : 'Open'}</button>
        </div>
      </div>
    `
  }

  private _renderOllamaWarning() {
    return html`
      <div class="ollama-banner">
        <div class="ollama-card">
          <h2>Ollama not reachable</h2>
          <p>Make sure Ollama is running on <code>localhost:11434</code>. The app will unblock automatically once it connects.</p>
        </div>
      </div>
    `
  }
}
