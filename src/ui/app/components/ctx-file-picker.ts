import { LitElement, html, css } from 'lit'
import { customElement, property, state } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'

export interface FsEntry {
  name: string
  isDir: boolean
  path: string
}

export interface FsListData {
  dir: string
  parent: string | null
  entries: FsEntry[]
}

export interface FsRoot {
  name: string
  path: string
}

/**
 * Pure presentational filesystem picker.
 *
 * The parent is responsible for fetching and supplying data via properties.
 * This component emits requests for data and reports selection changes.
 *
 * Events:
 *   ctx-navigate     { path: string }   — user wants to open a directory (or null → roots)
 *   ctx-path-change  { path: string }   — resolved path updated (selection or new-name typing)
 *   ctx-file-submit                     — Enter pressed with a valid path (convenience for open button)
 *
 * Props:
 *   roots      FsRoot[]     — available root entries (drives on Windows, [{name:'/',path:'/'}] on POSIX)
 *   listing    FsListData | null  — current directory listing (null = show root chooser)
 *   loading    boolean
 *   loadError  string
 *   filter     string       — file extension shown (default '.db')
 */
@customElement('ctx-file-picker')
export class CtxFilePicker extends LitElement {
  @property({ attribute: false }) roots: FsRoot[] = []
  @property({ attribute: false }) listing: FsListData | null = null
  @property({ type: Boolean }) loading = false
  @property() loadError = ''
  @property() filter = '.db'

  @state() private _selected = ''
  @state() private _newName = ''
  @state() private _mode: 'browse' | 'new' = 'browse'

  static styles = [hostStyles, css`
    :host { display: flex; flex-direction: column; gap: 6px; }

    .breadcrumb {
      font-size: 0.72rem; color: #777; font-family: monospace;
      display: flex; align-items: center; gap: 2px; flex-wrap: wrap; min-height: 18px;
    }
    .breadcrumb button {
      all: unset; cursor: pointer; color: #818cf8; padding: 0 2px; font-size: 0.72rem;
    }
    .breadcrumb button:hover { color: #a5b4fc; }
    .breadcrumb span { color: #555; }

    .list {
      background: #09090b; border: 1px solid #3f3f46; border-radius: 5px;
      max-height: 200px; overflow-y: auto; font-family: monospace; font-size: 0.78rem;
    }
    .entry {
      display: flex; align-items: center; gap: 7px;
      padding: 5px 10px; cursor: pointer; color: #d4d4d8;
      border-bottom: 1px solid #1c1c1f;
    }
    .entry:last-child { border-bottom: none; }
    .entry:hover { background: #1c1c1f; }
    .entry.selected { background: #1e1e3a; color: #a5b4fc; }
    .entry .icon { flex-shrink: 0; width: 14px; text-align: center; color: #6b7280; }
    .entry.is-dir .icon { color: #fbbf24; }
    .entry.is-file .icon { color: #34d399; }
    .entry.is-root .icon { color: #60a5fa; }

    .msg { color: #555; font-size: 0.75rem; }

    .new-toggle { all: unset; cursor: pointer; font-size: 0.75rem; color: #818cf8; }
    .new-toggle:hover { color: #a5b4fc; }

    .new-row { display: flex; gap: 6px; align-items: center; }
    .new-row .dir-prefix {
      font-size: 0.72rem; color: #555; font-family: monospace;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 200px;
    }
    .new-row input {
      flex: 1; background: #09090b; border: 1px solid #3f3f46; border-radius: 5px;
      color: #e4e4e7; padding: 5px 8px; font-size: 0.78rem; font-family: monospace;
    }
    .new-row input:focus { outline: none; border-color: #6366f1; }

    .resolved { font-size: 0.75rem; font-family: monospace; color: #6366f1; word-break: break-all; }
    .load-error { font-size: 0.75rem; color: #f87171; }
  `]

  private _emit(type: string, detail?: unknown) {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }))
  }

  private _navigate(p: string | null) {
    this._selected = ''
    this._newName = ''
    this._mode = 'browse'
    this._emit('ctx-navigate', { path: p })
  }

  private _selectFile(entry: FsEntry) {
    const next = this._selected === entry.path ? '' : entry.path
    this._selected = next
    this._emit('ctx-path-change', { path: next })
  }

  get resolvedPath(): string {
    if (this._mode === 'new' && this.listing) {
      let name = this._newName.trim()
      if (!name) return ''
      if (!name.endsWith(this.filter)) name += this.filter
      const sep = this.listing.dir.includes('\\') ? '\\' : '/'
      const base = this.listing.dir.endsWith(sep) ? this.listing.dir : this.listing.dir + sep
      return base + name
    }
    return this._selected
  }

  private _onNewInput(e: InputEvent) {
    this._newName = (e.target as HTMLInputElement).value
    this._emit('ctx-path-change', { path: this.resolvedPath })
  }

  private _buildBreadcrumbs() {
    if (!this.listing) return []
    const { dir } = this.listing
    const sep = dir.includes('\\') ? '\\' : '/'
    const parts = dir.replace(/\\/g, '/').split('/').filter(Boolean)
    return parts.map((label, i) => ({
      label,
      path: sep === '/'
        ? '/' + parts.slice(0, i + 1).join('/')
        : parts[0] + '\\' + parts.slice(1, i + 1).join('\\'),
    }))
  }

  render() {
    const { listing, roots, loading, loadError } = this
    const crumbs = this._buildBreadcrumbs()
    const sep = listing?.dir.includes('\\') ? '\\' : '/'
    const resolved = this.resolvedPath

    return html`
      <div class="breadcrumb">
        ${!listing
          ? html`<span>Select drive</span>`
          : html`
            <button @click=${() => roots.length > 1 ? this._navigate(null) : this._navigate(listing.parent ?? listing.dir)}>
              ${sep === '/' ? '/' : '\\'}
            </button>
            ${crumbs.map((c, i) => html`
              ${i > 0 ? html`<span>${sep}</span>` : ''}
              <button @click=${() => this._navigate(c.path)}>${c.label}</button>
            `)}
          `
        }
      </div>

      <div class="list">
        ${loading
          ? html`<div class="entry"><span class="msg">Loading…</span></div>`
          : !listing
            ? roots.map(r => html`
                <div class="entry is-root" @click=${() => this._navigate(r.path)}>
                  <span class="icon">◈</span>
                  <span>${r.name}</span>
                </div>
              `)
            : html`
                ${listing.parent !== null || roots.length > 1 ? html`
                  <div class="entry is-dir" @click=${() => this._navigate(listing.parent)}>
                    <span class="icon">↩</span><span>..</span>
                  </div>
                ` : ''}
                ${listing.entries.length === 0
                  ? html`<div class="entry"><span class="msg">Empty directory</span></div>`
                  : listing.entries.map(e => html`
                    <div
                      class="entry ${e.isDir ? 'is-dir' : 'is-file'} ${!e.isDir && this._selected === e.path ? 'selected' : ''}"
                      @click=${() => e.isDir ? this._navigate(e.path) : this._selectFile(e)}
                    >
                      <span class="icon">${e.isDir ? '▶' : '◉'}</span>
                      <span>${e.name}</span>
                    </div>
                  `)
                }
              `
        }
      </div>

      ${loadError ? html`<span class="load-error">${loadError}</span>` : ''}

      ${listing ? html`
        <div>
          <button
            class="new-toggle"
            @click=${() => {
              this._mode = this._mode === 'new' ? 'browse' : 'new'
              this._selected = ''
              this._emit('ctx-path-change', { path: '' })
            }}
          >${this._mode === 'new' ? '✕ Cancel new' : '+ New file here'}</button>
        </div>

        ${this._mode === 'new' ? html`
          <div class="new-row">
            <span class="dir-prefix" title=${listing.dir}>${listing.dir}${sep}</span>
            <input
              type="text"
              placeholder="mydata${this.filter}"
              .value=${this._newName}
              @input=${this._onNewInput}
              @keydown=${(e: KeyboardEvent) => {
                if (e.key === 'Enter' && resolved) this._emit('ctx-file-submit')
              }}
            />
          </div>
        ` : ''}

        ${resolved ? html`<div class="resolved">→ ${resolved}</div>` : ''}
      ` : ''}
    `
  }
}
