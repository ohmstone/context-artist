import { LitElement, html, css } from 'lit'
import { customElement, property, state } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'
import '../components/ctx-button.ts'

@customElement('ctx-config-view')
export class CtxConfigView extends LitElement {
  @property() slug = ''
  @property({ attribute: false }) tags: string[] = []
  @property({ attribute: false }) allTags: string[] = []

  @state() private _newTag = ''
  @state() private _copied = false
  @state() private _tab: 'tags' | 'api' = 'tags'

  static styles = [hostStyles, css`
    :host { display: flex; flex-direction: column; height: 100%; overflow: hidden; }

    /* inner tab bar */
    .inner-tabs { display: flex; border-bottom: 1px solid #2a2a2e; flex-shrink: 0; padding: 0 4px; gap: 2px; }
    .inner-tab {
      font-family: inherit; background: none; border: none; cursor: pointer;
      font-size: 0.75rem; color: #777; padding: 8px 10px 6px;
      border-bottom: 2px solid transparent; margin-bottom: -1px;
    }
    .inner-tab:hover { color: #d4d4d4; }
    .inner-tab.active { color: #d4d4d4; border-bottom-color: #6b6bff; }

    .tab-content { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 24px; }

    .tag-list { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
    .tag-chip {
      display: flex; align-items: center; gap: 5px;
      font-size: 0.75rem; padding: 3px 10px;
      background: #1a1a2e; border: 1px solid #6b6bff; color: #6b6bff;
      border-radius: 10px;
    }
    .tag-remove {
      font-family: inherit; font-size: 0.7rem; background: none; border: none;
      color: #6b6bff; cursor: pointer; padding: 0; line-height: 1;
    }
    .tag-remove:hover { color: #ff6b6b; }
    .no-tags { font-size: 0.8rem; color: #aaa; }

    .add-row { display: flex; gap: 8px; align-items: center; }
    .tag-input {
      font-family: inherit; font-size: 0.8rem; background: #18181b;
      border: 1px solid #2a2a2e; color: #d4d4d4; padding: 4px 8px;
      border-radius: 3px; width: 160px;
    }
    .tag-input:focus { outline: none; border-color: #6b6bff; }

    datalist option { background: #18181b; color: #d4d4d4; }

    .api-note { font-size: 0.78rem; color: #aaa; line-height: 1.55; margin: 0 0 10px; max-width: 70ex; }
    .api-note code { font-family: inherit; color: #a0a0d0; background: #18181b; padding: 1px 4px; border-radius: 2px; }
    .api-block { background: #18181b; border: 1px solid #2a2a2e; border-radius: 4px; overflow: hidden; }
    .api-block-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 6px 12px; border-bottom: 1px solid #2a2a2e;
      font-size: 0.7rem; color: #aaa; text-transform: uppercase; letter-spacing: 0.05em;
    }
    pre { margin: 0; padding: 12px; font-family: inherit; font-size: 0.78rem; color: #d4d4d4; overflow-x: auto; line-height: 1.5; }
  `]

  private _emit(type: string, detail: unknown) {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }))
  }

  private _removeTag(tag: string) {
    this._emit('tags-change', this.tags.filter(t => t !== tag))
  }

  private _addTag() {
    const tag = this._newTag.trim()
    if (!tag || this.tags.includes(tag)) { this._newTag = ''; return }
    this._emit('tags-change', [...this.tags, tag])
    this._newTag = ''
  }

  private async _copy(text: string) {
    await navigator.clipboard.writeText(text)
    this._copied = true
    setTimeout(() => { this._copied = false; this.requestUpdate() }, 1500)
  }

  render() {
    return html`
      <div class="inner-tabs">
        <button class="inner-tab ${this._tab === 'tags' ? 'active' : ''}" @click=${() => this._tab = 'tags'}>Tags</button>
        <button class="inner-tab ${this._tab === 'api' ? 'active' : ''}" @click=${() => this._tab = 'api'}>API</button>
      </div>
      <div class="tab-content">
        ${this._tab === 'tags' ? this._renderTags() : this._renderApi()}
      </div>
    `
  }

  private _renderTags() {
    const suggestions = this.allTags.filter(t => !this.tags.includes(t))
    return html`
      <div>
        <div class="tag-list">
          ${this.tags.length === 0
            ? html`<span class="no-tags">No tags yet.</span>`
            : this.tags.map(t => html`
              <span class="tag-chip">
                ${t}
                <button class="tag-remove" title="Remove" @click=${() => this._removeTag(t)}>×</button>
              </span>
            `)}
        </div>
        <div class="add-row">
          <input
            id="tag-datalist-${this.slug}"
            class="tag-input"
            list="tag-suggestions-${this.slug}"
            placeholder="Add tag…"
            .value=${this._newTag}
            @input=${(e: Event) => this._newTag = (e.target as HTMLInputElement).value}
            @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter') this._addTag() }}
          />
          <datalist id="tag-suggestions-${this.slug}">
            ${suggestions.map(t => html`<option value=${t}></option>`)}
          </datalist>
          <ctx-button label="Add" variant="secondary" size="sm" @ctx-click=${this._addTag}></ctx-button>
        </div>
      </div>
    `
  }

  private _renderApi() {
    const wsSnippet = JSON.stringify({
      type: 'run',
      objective: this.slug,
      input: 'your text here',
      caller_id: 'my-app',
    }, null, 2)

    return html`
      <div>
        <p class="api-note">
          Connect to <code>ws://${location.host}/socket</code>. Send JSON messages.
          The <code>input</code> field is a plain string — it becomes the user message sent to the model.
          If your objective uses <strong>data blocks</strong> in its seed chat or test cases, those are defined
          server-side; live API callers always pass a single text string as <code>input</code>.
        </p>
        <div class="api-block">
          <div class="api-block-header">
            <span>Run (send after connect)</span>
            <ctx-button label=${this._copied ? 'Copied!' : 'Copy'} variant="ghost" size="sm" @ctx-click=${() => this._copy(wsSnippet)}></ctx-button>
          </div>
          <pre>${wsSnippet}</pre>
        </div>
        <div class="api-block" style="margin-top:8px">
          <div class="api-block-header"><span>Subscribe to all runs for this objective</span></div>
          <pre>${JSON.stringify({ type: 'sub', channels: [`objective:${this.slug}`] }, null, 2)}</pre>
        </div>
      </div>
    `
  }
}
