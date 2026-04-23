import { LitElement, html, css } from 'lit'
import { customElement, property } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'
import type { RunEntry } from '../state/run-store.ts'
import './ctx-badge.ts'
import './ctx-metric-bar.ts'

@customElement('ctx-run-card')
export class CtxRunCard extends LitElement {
  @property({ type: Object }) run!: RunEntry

  static styles = [hostStyles, css`
    :host { display: block; }
    .card { background: #18181b; border: 1px solid #2a2a2e; border-radius: 4px; overflow: hidden; }
    .header {
      display: flex; align-items: center; gap: 8px;
      padding: 6px 10px; border-bottom: 1px solid #2a2a2e;
      font-size: 0.75rem;
    }
    .obj { color: #6b6bff; flex: 1; }
    .run-id { color: #777; font-size: 0.68rem; }
    .body { padding: 10px; }
    .output {
      font-size: 0.82rem;
      color: #d4d4d4;
      white-space: pre-wrap;
      max-height: 300px;
      overflow-y: auto;
      line-height: 1.5;
    }
    .cursor { display: inline-block; width: 7px; height: 1em; background: #6b6bff; animation: blink 0.8s step-end infinite; vertical-align: text-bottom; }
    @keyframes blink { 50% { opacity: 0; } }
    .error { color: #ff6b6b; font-size: 0.82rem; }
    .metrics { margin-top: 10px; display: flex; flex-direction: column; gap: 4px; }
  `]

  render() {
    const { run } = this
    const status = run.error ? 'error' : run.done ? 'done' : 'running'
    return html`
      <div class="card">
        <div class="header">
          <span class="obj">${run.objective}</span>
          <ctx-badge text=${status} variant=${status}></ctx-badge>
          <span class="run-id">${run.run_id.slice(0, 8)}</span>
        </div>
        <div class="body">
          ${run.error
            ? html`<div class="error">${run.error}</div>`
            : html`<div class="output">${run.tokens}${!run.done ? html`<span class="cursor"></span>` : ''}</div>`
          }
          ${run.done && run.metrics ? html`
            <div class="metrics">
              <ctx-metric-bar label="logprob" .value=${run.metrics.mean_logprob ?? 0} unit=""></ctx-metric-bar>
              <ctx-metric-bar label="tokens out" .value=${run.metrics.tokens_out / 500} unit=""></ctx-metric-bar>
              <ctx-metric-bar label="latency" .value=${run.metrics.latency_ms / 10000} unit=""></ctx-metric-bar>
              ${!run.metrics.logprobAvailable ? html`<div style="font-size:0.7rem;color: #777">logprob: unavailable</div>` : ''}
            </div>
          ` : ''}
        </div>
      </div>
    `
  }
}
