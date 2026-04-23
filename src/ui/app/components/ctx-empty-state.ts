import { LitElement, html, css } from 'lit'
import { customElement, property } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'

@customElement('ctx-empty-state')
export class CtxEmptyState extends LitElement {
  @property() message = ''

  static styles = [hostStyles, css`
    :host { display: flex; align-items: center; justify-content: center; height: 100%; }
    p { color: #777; font-size: 0.85rem; text-align: center; }
  `]

  render() {
    return html`<p>${this.message}</p>`
  }
}
