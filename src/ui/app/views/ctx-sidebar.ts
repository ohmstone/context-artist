import { LitElement, html, css } from 'lit'
import { customElement, property, state } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'
import type { Objective } from '../state/objective-store.ts'
import '../components/ctx-button.ts'
import '../components/ctx-text-input.ts'

@customElement('ctx-sidebar')
export class CtxSidebar extends LitElement {
  @property({ attribute: false }) objectives: Objective[] = []
  @property() selectedSlug: string | null = null

  @state() private _adding = false
  @state() private _newName = ''
  @state() private _activeTags: Set<string> = new Set()

  static styles = [hostStyles, css`
    :host { display: flex; flex-direction: column; height: 100%; }
    .header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 12px 14px; border-bottom: 1px solid #2a2a2e;
      font-size: 0.7rem; color: #aaa; text-transform: uppercase; letter-spacing: 0.06em;
    }
    .tag-filter { padding: 8px 14px; border-bottom: 1px solid #2a2a2e; display: flex; flex-wrap: wrap; gap: 4px; }
    .tag-chip {
      font-family: inherit; font-size: 0.65rem; padding: 2px 8px;
      border: 1px solid #2a2a2e; background: #18181b; color: #aaa;
      border-radius: 10px; cursor: pointer;
    }
    .tag-chip.active { border-color: #6b6bff; color: #6b6bff; background: #1a1a2e; }
    .tag-chip:hover:not(.active) { border-color: #444; color: #aaa; }
    .clear-btn {
      font-family: inherit; font-size: 0.65rem; padding: 2px 6px;
      border: none; background: transparent; color: #777; cursor: pointer;
    }
    .clear-btn:hover { color: #aaa; }
    .list { flex: 1; overflow-y: auto; }
    .item {
      padding: 10px 14px; cursor: pointer; font-size: 0.82rem; color: #ccc;
      border-bottom: 1px solid #1a1a1e; display: flex; flex-direction: column; gap: 2px;
    }
    .item.active { background: rgb(17, 35, 48); color: rgb(212, 212, 212); box-shadow: 0px 0px 1px #a9c7ee inset; }
    .item:hover:not(.active) { background: #18181b; }
    .item .slug { font-size: 0.68rem; color: #777; }
    .item .tags { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 3px; }
    .item .tag { font-size: 0.62rem; color: rgb(156, 156, 223); background: rgb(44, 44, 80); border-radius: 8px; padding: 1px 5px; }
    .add-form { padding: 10px 14px; display: flex; flex-direction: column; gap: 8px; border-top: 1px solid #2a2a2e; }
    .add-form .actions { display: flex; gap: 6px; }
  `]

  private get _allTags(): string[] {
    const tags = new Set<string>()
    this.objectives.forEach(o => (o.tags ?? []).forEach(t => tags.add(t)))
    return [...tags].sort()
  }

  private get _filtered(): Objective[] {
    if (this._activeTags.size === 0) return this.objectives
    return this.objectives.filter(o => [...this._activeTags].every(t => (o.tags ?? []).includes(t)))
  }

  private _toggleTag(tag: string) {
    const next = new Set(this._activeTags)
    next.has(tag) ? next.delete(tag) : next.add(tag)
    this._activeTags = next
  }

  private _emit(type: string, detail?: unknown) {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }))
  }

  render() {
    const tags = this._allTags
    return html`
      <div class="header">
        <span>Objectives</span>
        <ctx-button label="+ New" variant="ghost" size="sm" @ctx-click=${() => { this._adding = true; this._newName = '' }}></ctx-button>
      </div>
      ${tags.length > 0 ? html`
        <div class="tag-filter">
          ${tags.map(t => html`
            <button class="tag-chip ${this._activeTags.has(t) ? 'active' : ''}" @click=${() => this._toggleTag(t)}>${t}</button>
          `)}
          ${this._activeTags.size > 0 ? html`<button class="clear-btn" @click=${() => this._activeTags = new Set()}>Clear</button>` : ''}
        </div>
      ` : ''}
      <div class="list">
        ${this._filtered.map(o => html`
          <div class="item ${o.slug === this.selectedSlug ? 'active' : ''}" @click=${() => this._emit('objective-select', o.slug)}>
            <span>${o.name}</span>
            <span class="slug">${o.slug}</span>
            ${(o.tags ?? []).length > 0 ? html`
              <div class="tags">${o.tags.map(t => html`<span class="tag">${t}</span>`)}</div>
            ` : ''}
          </div>
        `)}
      </div>
      ${this._adding ? html`
        <div class="add-form">
          <ctx-text-input label="Name" .value=${this._newName} placeholder="My Objective"
            @ctx-change=${(e: CustomEvent) => this._newName = e.detail}></ctx-text-input>
          <div class="actions">
            <ctx-button label="Create" variant="primary" size="sm" @ctx-click=${this._create}></ctx-button>
            <ctx-button label="Cancel" variant="ghost" size="sm" @ctx-click=${() => { this._adding = false; this._newName = '' }}></ctx-button>
          </div>
        </div>
      ` : ''}
    `
  }

  private _create() {
    const name = this._newName.trim()
    if (!name) return
    this._emit('objective-create', name)
    this._adding = false
    this._newName = ''
  }
}
