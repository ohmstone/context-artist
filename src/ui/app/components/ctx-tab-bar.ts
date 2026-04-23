import { LitElement, html, css } from 'lit'
import { customElement, property } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'

export interface TabDef { id: string; label: string }

@customElement('ctx-tab-bar')
export class CtxTabBar extends LitElement {
  @property({ type: Array }) tabs: TabDef[] = []
  @property() active = ''

  static styles = [hostStyles, css`
    :host { display: flex; border-bottom: 1px solid #2a2a2e; }
    button {
      font-family: inherit;
      font-size: 0.78rem;
      background: none;
      border: none;
      border-bottom: 2px solid transparent;
      color: #aaa;
      padding: 6px 14px;
      cursor: pointer;
      margin-bottom: -1px;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    button.active { color: #d4d4d4; border-bottom-color: #6b6bff; }
    button:hover:not(.active) { color: #ccc; }
  `]

  render() {
    return html`${this.tabs.map(t => html`
      <button class=${t.id === this.active ? 'active' : ''} @click=${() => this._pick(t.id)}>${t.label}</button>
    `)}`
  }

  private _pick(id: string) {
    this.dispatchEvent(new CustomEvent('tab-change', { detail: id, bubbles: true, composed: true }))
  }
}
