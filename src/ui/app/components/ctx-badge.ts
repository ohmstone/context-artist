import { LitElement, html, css } from 'lit'
import { customElement, property } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'

@customElement('ctx-badge')
export class CtxBadge extends LitElement {
  @property() text = ''
  @property() variant: 'default' | 'running' | 'done' | 'error' = 'default'

  static styles = [hostStyles, css`
    :host { display: inline-block; }
    span {
      font-size: 0.68rem;
      padding: 2px 7px;
      border-radius: 20px;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }
    .default { background: #2a2a2e; color: #aaa; }
    .running { background: #2a2a10; color: #aaaa44; }
    .done    { background: #0e2a0e; color: #44aa44; }
    .error   { background: #2a1010; color: #ff6b6b; }
  `]

  render() {
    return html`<span class=${this.variant}>${this.text}</span>`
  }
}
