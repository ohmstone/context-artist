import { LitElement, html, css } from 'lit'
import { customElement, property } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'
import type { LogprobToken } from '../state/run-store.ts'

function logprobToColor(logprob: number, min: number, max: number): string {
  // Normalize logprob to [0, 1] — 0 = uncertain (low/very negative), 1 = confident (near 0)
  const range = max - min
  const t = range === 0 ? 1 : (logprob - min) / range // 0..1
  // Interpolate: uncertain = amber (#f59e0b), confident = transparent/dark
  // Use HSL: amber is ~38deg, confident is neutral background
  // Low t (uncertain) → warm amber background; high t (confident) → subtle/no background
  const alpha = Math.round((1 - t) * 0.75 * 255).toString(16).padStart(2, '0')
  return `#f59e0b${alpha}` // amber with varying opacity
}

@customElement('ctx-token-heatmap')
export class CtxTokenHeatmap extends LitElement {
  @property({ attribute: false }) logprobs: LogprobToken[] | null = null
  @property() output = ''

  static styles = [hostStyles, css`
    :host { display: block; }
    .tokens { font-family: inherit; font-size: 0.82rem; line-height: 1.6; color: #d4d4d4; white-space: pre-wrap; word-break: break-word; }
    .token { border-radius: 2px; padding: 0 1px; }
    .unavailable { font-size: 0.78rem; color: #aaa; font-style: italic; }
    .plain { font-family: inherit; font-size: 0.82rem; line-height: 1.6; color: #d4d4d4; white-space: pre-wrap; word-break: break-word; }
  `]

  render() {
    if (!this.logprobs || this.logprobs.length === 0) {
      return html`
        <div class="plain">${this.output}</div>
        ${!this.output ? '' : html`<div class="unavailable">logprob data unavailable</div>`}
      `
    }

    const values = this.logprobs.map(t => t.logprob)
    const min = Math.min(...values)
    const max = Math.max(...values)

    return html`
      <div class="tokens">${this.logprobs.map(t => {
        const bg = logprobToColor(t.logprob, min, max)
        return html`<span class="token" style="background:${bg}" title="${t.logprob.toFixed(3)}">${t.token}</span>`
      })}</div>
    `
  }
}
