import { LitElement, html, css } from 'lit'
import { customElement, property } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'
import { Icon } from './ctx-icon.ts'

@customElement('ctx-button')
export class CtxButton extends LitElement {
  @property() label = ''
  @property({type: String}) icon: Icon = Icon.NULL
  @property() variant: 'primary' | 'secondary' | 'ghost' | 'danger' = 'primary'
  @property({ type: Boolean }) disabled = false
  @property() size: 'sm' | 'md' = 'md'

  static styles = [hostStyles, css`
    button {
      font-family: inherit;
      font-size: 0.8rem;
      cursor: pointer;
      border: 1px solid #3a3a3e;
      border-radius: 3px;
      padding: 4px 12px;
      transition: opacity 0.1s;
    }
    button:disabled { opacity: 0.4; cursor: not-allowed; }
    button.sm { padding: 2px 8px; font-size: 0.75rem; }
    button.primary { background: #6b6bff; color: #fff; border-color: #6b6bff; }
    button.secondary { background: #2a2a2e; color: #d4d4d4; }
    button.ghost { background: transparent; color: #aaa; border-color: transparent; }
    button.danger { background: #3a1010; color: #ff6b6b; border-color: #ff6b6b; }
    button:not(:disabled):hover { opacity: 0.85; }
    button.icon-btn {padding: 3.5px 8px;}
  `]

  render() {
    return html`<button class="${this.variant} ${this.size}${this.icon ? ' icon-btn' : ''}" ?disabled=${this.disabled} @click=${this._click} title=${this.icon ? this.label : ''}>
      ${this.icon ? html`<ctx-icon icon=${this.icon}></ctx-icon>` : this.label}
    </button>`
  }

  private _click(e: Event) {
    if (this.disabled) { e.stopPropagation(); return }
    this.dispatchEvent(new CustomEvent('ctx-click', { bubbles: true, composed: true }))
  }
}
