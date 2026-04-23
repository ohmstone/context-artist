import { LitElement, html, css } from 'lit'
import { customElement, property } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'

@customElement('ctx-chat-turn')
export class CtxChatTurn extends LitElement {
  @property() role: 'user' | 'assistant' = 'user'
  @property() content = ''
  @property({ type: Number }) index = 0
  @property({ type: Boolean }) readonly = false

  static styles = [hostStyles, css`
    :host { display: flex; align-items: flex-start; gap: 8px; }
    .role-label {
      font-size: 0.68rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #aaa;
      padding-top: 8px;
      min-width: 64px;
      text-align: right;
    }
    .role-label.user { color: #6b6bff; }
    textarea {
      flex: 1;
      font-family: inherit;
      font-size: 0.82rem;
      background: #18181b;
      border: 1px solid #2a2a2e;
      border-radius: 3px;
      color: #d4d4d4;
      padding: 6px 8px;
      resize: vertical;
      line-height: 1.5;
      min-height: 48px;
    }
    textarea:focus { outline: none; border-color: #6b6bff; }
    textarea[readonly] { background: #141416; color: #aaa; cursor: default; resize: none; }
    textarea[readonly]:focus { border-color: #2a2a2e; }
    button.remove {
      font-family: inherit;
      font-size: 0.75rem;
      background: none;
      border: none;
      color: #777;
      cursor: pointer;
      padding: 6px 4px;
      padding-top: 8px;
    }
    button.remove:hover { color: #ff6b6b; }
  `]

  render() {
    return html`
      <span class="role-label ${this.role}">${this.role}</span>
      <textarea
        .value=${this.content}
        rows="2"
        ?readonly=${this.readonly}
        @input=${this._onInput}
      ></textarea>
      ${!this.readonly ? html`<button class="remove" @click=${this._remove}>✕</button>` : ''}
    `
  }

  private _onInput(e: Event) {
    const val = (e.target as HTMLTextAreaElement).value
    this.dispatchEvent(new CustomEvent('turn-change', { detail: { index: this.index, content: val }, bubbles: true, composed: true }))
  }

  private _remove() {
    this.dispatchEvent(new CustomEvent('turn-remove', { detail: this.index, bubbles: true, composed: true }))
  }
}
