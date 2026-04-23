import { LitElement, html, css } from 'lit'
import { customElement, property } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'

@customElement('ctx-text-input')
export class CtxTextInput extends LitElement {
  @property() value = ''
  @property() label = ''
  @property() placeholder = ''

  static styles = [hostStyles, css`
    :host { display: flex; flex-direction: column; gap: 4px; }
    label { font-size: 0.7rem; color: #aaa; letter-spacing: 0.04em; text-transform: uppercase; }
    input {
      font-family: inherit;
      font-size: 0.82rem;
      background: #18181b;
      border: 1px solid #2a2a2e;
      border-radius: 3px;
      color: #d4d4d4;
      padding: 6px 8px;
      width: 100%;
      box-sizing: border-box;
    }
    input:focus { outline: none; border-color: #6b6bff; }
  `]

  render() {
    return html`
      ${this.label ? html`<label>${this.label}</label>` : ''}
      <input
        type="text"
        .value=${this.value}
        placeholder=${this.placeholder}
        @input=${this._onInput}
      />
    `
  }

  private _onInput(e: Event) {
    const val = (e.target as HTMLInputElement).value
    this.value = val
    this.dispatchEvent(new CustomEvent('ctx-change', { detail: val, bubbles: true, composed: true }))
  }
}
