import { LitElement, html, css } from 'lit'
import type { PropertyValues } from 'lit'
import { customElement, property } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'

@customElement('ctx-textarea')
export class CtxTextarea extends LitElement {
  @property() value = ''
  @property() label = ''
  @property({ type: Number }) rows = 6
  @property() placeholder = ''
  @property({ type: Boolean }) readonly = false

  static styles = [hostStyles, css`
    :host { display: flex; flex-direction: column; gap: 4px; }
    label { font-size: 0.7rem; color: #aaa; letter-spacing: 0.04em; text-transform: uppercase; }
    textarea {
      font-family: inherit;
      font-size: 0.82rem;
      background: #18181b;
      border: 1px solid #2a2a2e;
      border-radius: 3px;
      color: #d4d4d4;
      padding: 8px;
      resize: vertical;
      width: 100%;
      box-sizing: border-box;
      line-height: 1.5;
    }
    textarea:focus { outline: none; border-color: #6b6bff; }
    textarea[readonly] { opacity: 0.7; cursor: default; }
  `]

  render() {
    return html`
      ${this.label ? html`<label>${this.label}</label>` : ''}
      <textarea
        .value=${this.value}
        rows=${this.rows}
        placeholder=${this.placeholder}
        ?readonly=${this.readonly}
        @input=${this._onInput}
      ></textarea>
    `
  }

  firstUpdated(props: PropertyValues) {
    super.firstUpdated(props);
    const el = this.renderRoot.querySelector('textarea')
    if (!el) return
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 16 + "px"
  }

  private _onInput(e: Event) {
    if (!(e.target instanceof HTMLTextAreaElement)) return
    const val = e.target.value
    this.value = val
    this.dispatchEvent(new CustomEvent('ctx-change', { detail: val, bubbles: true, composed: true }))
    e.target.style.height = 'auto'
    e.target.style.height = e.target.scrollHeight + 16 + 'px'
  }
}
