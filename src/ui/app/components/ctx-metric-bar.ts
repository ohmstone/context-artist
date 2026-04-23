import { LitElement, html, css } from 'lit'
import { customElement, property } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'

@customElement('ctx-metric-bar')
export class CtxMetricBar extends LitElement {
  @property() label = ''
  @property({ type: Number }) value = 0
  @property() unit = ''

  static styles = [hostStyles, css`
    :host { display: flex; align-items: center; gap: 8px; font-size: 0.75rem; }
    .label { color: #aaa; min-width: 80px; text-align: right; }
    .bar-wrap { flex: 1; background: #2a2a2e; border-radius: 2px; height: 6px; overflow: hidden; }
    .bar { height: 100%; background: #6b6bff; border-radius: 2px; transition: width 0.3s; }
    .val { color: #d4d4d4; min-width: 48px; }
  `]

  render() {
    const pct = Math.min(100, Math.abs(this.value) * 100)
    return html`
      <span class="label">${this.label}</span>
      <div class="bar-wrap"><div class="bar" style="width:${pct}%"></div></div>
      <span class="val">${this.value !== null ? this.value.toFixed(2) : 'n/a'}${this.unit}</span>
    `
  }
}
