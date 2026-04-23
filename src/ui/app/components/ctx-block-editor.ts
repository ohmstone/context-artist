import { LitElement, html, css } from 'lit'
import { customElement, property, state } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'
import type { Block } from '../state/objective-store.ts'
import type { JsonObject, JsonArray } from '../shared/json.ts'
import './ctx-textarea.ts'
import './ctx-data-editor.ts'
import './ctx-icon.ts'
import { Icon } from './ctx-icon.ts'

@customElement('ctx-block-editor')
export class CtxBlockEditor extends LitElement {
  @property({ attribute: false }) blocks: Block[] = []
  @property({ type: Boolean }) readonly = false

  @state() private _editingIndex: number | null = null

  static styles = [hostStyles, css`
    :host { display: flex; flex-direction: column; gap: 6px; }

    /* ── readonly display ─────────────────────────── */
    .ro-block { display: flex; flex-direction: column; gap: 2px; }
    .ro-type {
      font-size: 0.62rem; color: #aaa; text-transform: uppercase; letter-spacing: 0.04em;
    }
    .ro-text {
      font-size: 0.8rem; color: #ccc;
      overflow-wrap: break-word; word-break: break-word;
      line-height: 1.5;
      white-space: pre;
      overflow: auto;
      padding-bottom: 1rem;
    }

    /* ── editable chip row ────────────────────────── */
    .block-row {
      display: flex; align-items: flex-start; gap: 6px;
      background: #18181b; border: 1px solid #2a2a2e; border-radius: 4px; padding: 6px 8px;
    }
    .block-row.editing { border-color: #6b6bff; }
    .block-type-badge {
      font-size: 0.65rem; color: #777; text-transform: uppercase;
      flex-shrink: 0; padding-top: 2px; min-width: 28px;
    }
    .block-preview {
      flex: 1; min-width: 0; font-size: 0.78rem; color: #aaa;
      cursor: pointer; overflow-wrap: break-word; word-break: break-word;
      line-height: 1.4;
      white-space: pre;
      overflow: auto;
      padding-bottom: 1rem;
    }
    .block-preview:hover { color: #ccc; }
    .block-edit { flex: 1; min-width: 0; }
    ctx-textarea { width: 100%; }

    .block-actions { display: flex; gap: 3px; flex-shrink: 0; }
    .act-btn {
      font-family: inherit; font-size: 0.65rem; padding: 2px 5px;
      border: 1px solid #3a3a3e; background: transparent; color: #aaa;
      border-radius: 2px; cursor: pointer;
    }
    .act-btn:hover { color: #ccc; border-color: #555; }

    .add-row { display: flex; gap: 6px; }
    .add-btn {
      font-family: inherit; font-size: 0.72rem; padding: 3px 10px;
      border: 1px dashed #3a3a3e; background: transparent; color: #aaa;
      border-radius: 3px; cursor: pointer;
    }
    .add-btn:hover { color: #ccc; border-color: #555; }
    .empty-note { font-size: 0.75rem; color: #aaa; }
  `]

  private _emit() {
    this.dispatchEvent(new CustomEvent('blocks-change', { detail: [...this.blocks], bubbles: true, composed: true }))
  }

  private _move(i: number, dir: -1 | 1) {
    const arr = [...this.blocks]
    const j = i + dir
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
    this.blocks = arr
    this._emit()
  }

  private _delete(i: number) {
    this.blocks = this.blocks.filter((_, idx) => idx !== i)
    if (this._editingIndex === i) this._editingIndex = null
    this._emit()
  }

  private _addText() {
    const next = [...this.blocks, { type: 'text' as const, content: '' }]
    this.blocks = next
    this._editingIndex = next.length - 1
    this._emit()
  }

  private _addData() {
    const next = [...this.blocks, { type: 'data' as const, content: {} }]
    this.blocks = next
    this._editingIndex = next.length - 1
    this._emit()
  }

  private _updateBlock(i: number, content: Block['content']) {
    this.blocks = this.blocks.map((b, idx): Block => {
      if (idx !== i) return b
      if (b.type === 'text' && typeof content === 'string') return { type: 'text', content }
      if (b.type === 'data' && typeof content !== 'string') return { type: 'data', content }
      return b
    })
    this._emit()
  }

  private _preview(block: Block): string {
    if (block.type === 'text') return block.content || '(empty)'
    try { return JSON.stringify(block.content).slice(0, 120) } catch { return '(data)' }
  }

  render() {
    if (this.readonly) return this._renderReadonly()
    return this._renderEditable()
  }

  private _renderReadonly() {
    if (this.blocks.length === 0) return html`<span class="empty-note">No blocks</span>`
    return html`${this.blocks.map(block => html`
      <div class="ro-block">
        <span class="ro-type">${block.type}</span>
        ${block.type === 'text'
          ? html`<div class="ro-text">${block.content || '(empty)'}</div>`
          : html`<ctx-data-editor .value=${block.content} readonly></ctx-data-editor>`
        }
      </div>
    `)}`
  }

  private _renderEditable() {
    return html`
      ${this.blocks.map((block, i) => {
        const isEditing = this._editingIndex === i
        return html`
          <div class="block-row ${isEditing ? 'editing' : ''}">
            <span class="block-type-badge">${block.type}</span>
            ${isEditing ? html`
              <div class="block-edit">
                ${block.type === 'text' ? html`
                  <ctx-textarea
                    .value=${block.content}
                    rows="4"
                    @ctx-change=${(e: CustomEvent<string>) => this._updateBlock(i, e.detail)}
                  ></ctx-textarea>
                ` : html`
                  <ctx-data-editor
                    .value=${block.content}
                    @data-change=${(e: CustomEvent<JsonObject | JsonArray>) => this._updateBlock(i, e.detail)}
                  ></ctx-data-editor>
                `}
              </div>
            ` : html`
              <div class="block-preview" @click=${() => this._editingIndex = i}
                >${this._preview(block)}</div>
            `}
            <div class="block-actions">
              <button class="act-btn" title="Edit" @click=${() => this._editingIndex = isEditing ? null : i}><ctx-icon icon=${isEditing ? Icon.QUIT : Icon.EDIT}></ctx-icon></button>
              ${i > 0 ? html`<button class="act-btn" title="Move up" @click=${() => this._move(i, -1)}><ctx-icon icon=${Icon.UP}></ctx-icon></button>` : ''}
              ${i < this.blocks.length - 1 ? html`<button class="act-btn" title="Move down" @click=${() => this._move(i, 1)}><ctx-icon icon=${Icon.DOWN}></ctx-icon></button>` : ''}
              <button class="act-btn" title="Delete" @click=${() => this._delete(i)}><ctx-icon icon=${Icon.RM}></ctx-icon></button>
            </div>
          </div>
        `
      })}
      <div class="add-row">
        <button class="add-btn" @click=${this._addText}>+ Text block</button>
        <button class="add-btn" @click=${this._addData}>+ Data block</button>
      </div>
    `
  }
}
