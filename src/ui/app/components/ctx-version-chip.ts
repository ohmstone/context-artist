import { LitElement, html, css } from 'lit'
import { customElement, property } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'
import type { Version } from '../state/objective-store.ts'

@customElement('ctx-version-chip')
export class CtxVersionChip extends LitElement {
  @property({ type: Object }) version!: Version
  @property({ type: Boolean }) active = false

  static styles = [hostStyles, css`
    :host { display: inline-block; }
    button {
      font-family: inherit;
      font-size: 0.72rem;
      padding: 3px 10px;
      border-radius: 20px;
      cursor: pointer;
      border: 1px solid #3a3a3e;
      background: #18181b;
      color: #aaa;
      white-space: nowrap;
    }
    button.active { border-color: #6b6bff; color: #6b6bff; background: #1a1a2e; }
    button:hover:not(.active) { border-color: #555; color: #ccc; }
  `]

  render() {
    const label = this.version.label ? `v${this.version.version} · ${this.version.label}` : `v${this.version.version}`
    return html`<button class=${this.active ? 'active' : ''} @click=${this._click}>${label}</button>`
  }

  private _click() {
    this.dispatchEvent(new CustomEvent('version-select', { detail: this.version, bubbles: true, composed: true }))
  }
}
