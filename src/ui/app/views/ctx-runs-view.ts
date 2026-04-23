import { LitElement, html, css } from 'lit'
import { customElement, property, state } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'
import type { TestCase, Version } from '../state/objective-store.ts'
import type { RunEntry, RunMetrics, LogprobToken } from '../state/run-store.ts'
import '../components/ctx-token-heatmap.ts'
import './ctx-test-view.ts'

interface DisplayRun {
  run_id: string
  versionId: string | null
  testCaseId: string | null
  input: string | null
  output: string | null
  logprobs: LogprobToken[] | null
  metrics: RunMetrics | null
  error: string | null
  context: { system: string; seedChat: { role: string; content: string }[]; userInput: string } | null
  inProgress: boolean
  createdAt: string | null
}

function isLogprobTokenArray(v: unknown): v is LogprobToken[] {
  return Array.isArray(v) && v.every(t =>
    typeof t === 'object' && t !== null &&
    typeof (t as Record<string, unknown>).token === 'string' &&
    typeof (t as Record<string, unknown>).logprob === 'number'
  )
}

function dbRunToDisplay(r: Record<string, unknown>): DisplayRun {
  const lps = isLogprobTokenArray(r.logprobs) ? r.logprobs : null
  const meanLp = lps && lps.length > 0
    ? lps.reduce((s, t) => s + t.logprob, 0) / lps.length
    : null
  return {
    run_id: typeof r.id === 'string' ? r.id : '',
    versionId: typeof r.versionId === 'string' ? r.versionId : null,
    testCaseId: typeof r.testCaseId === 'string' ? r.testCaseId : null,
    input: typeof r.input === 'string' ? r.input : null,
    output: typeof r.output === 'string' ? r.output : null,
    logprobs: lps,
    metrics: {
      tokens_in: typeof r.tokensIn === 'number' ? r.tokensIn : 0,
      tokens_out: typeof r.tokensOut === 'number' ? r.tokensOut : 0,
      mean_logprob: meanLp,
      latency_ms: typeof r.latencyMs === 'number' ? r.latencyMs : 0,
      logprobAvailable: meanLp !== null,
      coldStart: false,
    },
    error: null,
    context: null,
    inProgress: false,
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : null,
  }
}

function liveRunToDisplay(r: RunEntry): DisplayRun {
  return {
    run_id: r.run_id,
    versionId: r.versionId,
    testCaseId: r.testCaseId,
    input: r.input,
    output: r.tokens,
    logprobs: r.logprobs,
    metrics: r.metrics,
    error: r.error,
    context: r.context,
    inProgress: !r.done,
    createdAt: null,
  }
}

function logprobColor(lp: number): string {
  if (lp > -0.3) return '#4ade80'
  if (lp > -0.8) return '#a3e635'
  if (lp > -1.5) return '#facc15'
  if (lp > -2.5) return '#fb923c'
  return '#f87171'
}

function logprobLabel(lp: number): string {
  if (lp > -0.3) return 'very high confidence'
  if (lp > -0.8) return 'high confidence'
  if (lp > -1.5) return 'moderate confidence'
  if (lp > -2.5) return 'low confidence'
  return 'very low confidence'
}

@customElement('ctx-runs-view')
export class CtxRunsView extends LitElement {
  @property() slug = ''
  @property({ attribute: false }) runs: RunEntry[] = []
  @property({ attribute: false }) versions: Version[] = []
  @property({ attribute: false }) tests: TestCase[] = []
  @property({ attribute: false }) availableModels: string[] = []

  @state() private _dbRuns: DisplayRun[] = []
  @state() private _modal: DisplayRun | null = null
  @state() private _tab: 'history' | 'tests' = 'history'

  static styles = [hostStyles, css`
    :host { display: flex; flex-direction: column; height: 100%; overflow: hidden; }

    /* inner tab bar */
    .inner-tabs { display: flex; border-bottom: 1px solid #2a2a2e; flex-shrink: 0; padding: 0 4px; gap: 2px; }
    .inner-tab {
      font-family: inherit; background: none; border: none; cursor: pointer;
      font-size: 0.75rem; color: #777; padding: 8px 10px 6px;
      border-bottom: 2px solid transparent; margin-bottom: -1px;
    }
    .inner-tab:hover { color: #d4d4d4; }
    .inner-tab.active { color: #d4d4d4; border-bottom-color: #6b6bff; }

    .tab-content { flex: 1; overflow-y: auto; padding: 16px; }
    ctx-test-view { display: block; }

    .empty { color: #777; font-size: 0.82rem; }
    table { width: 100%; border-collapse: collapse; font-size: 0.8rem; }
    thead th {
      text-align: left; color: #777; font-size: 0.68rem;
      text-transform: uppercase; letter-spacing: 0.04em;
      padding: 4px 8px; border-bottom: 1px solid #2a2a2e; white-space: nowrap;
    }
    tbody tr { border-bottom: 1px solid #1a1a1e; cursor: pointer; }
    tbody tr:hover td { background: #18181b; }
    td { padding: 6px 8px; vertical-align: top; color: #d4d4d4; }
    .ver  { color: #6b6bff; white-space: nowrap; }
    .tag  { font-size: 0.68rem; color: #777; white-space: nowrap; }
    .tag.test { color: #aaaa44; }
    .tag.live { color: #6b6bff; }
    .mono { font-size: 0.75rem; color: #aaa; white-space: nowrap; }
    .trunc { max-width: 180px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .err   { color: #ff6b6b; }

    .latency-cell { display: flex; align-items: center; gap: 4px; }
    .start-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
    .start-dot.cold { background: #60a5fa; }
    .start-dot.warm { background: #fb923c; }

    /* modal */
    .modal-backdrop {
      position: fixed; inset: 0; background: rgba(0,0,0,0.7);
      display: flex; align-items: center; justify-content: center;
      z-index: 100;
    }
    .modal {
      background: #141416; border: 1px solid #2a2a2e; border-radius: 6px;
      width: min(800px, 90vw); max-height: 85vh;
      display: flex; flex-direction: column; overflow: hidden;
    }
    .modal-header {
      display: flex; align-items: center; justify-content: space-between;
      padding: 12px 16px; border-bottom: 1px solid #2a2a2e; flex-shrink: 0;
    }
    .modal-title { font-size: 0.78rem; color: #aaa; text-transform: uppercase; letter-spacing: 0.05em; }
    .modal-close {
      font-family: inherit; font-size: 0.9rem; background: none; border: none;
      color: #777; cursor: pointer; padding: 0 4px;
    }
    .modal-close:hover { color: #d4d4d4; }
    .modal-body { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 14px; }
    .modal-metrics {
      display: flex; gap: 16px; flex-wrap: wrap;
      padding-bottom: 12px; border-bottom: 1px solid #1a1a1e;
    }
    .modal-metric { font-size: 0.75rem; display: flex; gap: 0.5rem; }
    .modal-metric-label { color: #777; }
    .modal-metric-val { color: #d4d4d4; margin-left: 4px; }
    .modal-section-label { font-size: 0.67rem; color: #777; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 6px; }
    .modal-text {
      font-size: 0.82rem; color: #ccc; white-space: pre-wrap;
      line-height: 1.55; overflow-wrap: break-word;
      background: #0e0e10; border: 1px solid #1a1a1e; border-radius: 3px; padding: 10px;
    }
    .modal-text.err { color: #ff6b6b; }
    .seed-role { font-size: 0.65rem; color: #777; text-transform: uppercase; letter-spacing: 0.05em; margin: 6px 0 3px; }
  `]

  updated(changed: Map<string, unknown>) {
    if (changed.has('slug') && this.slug) {
      this._fetchDbRuns()
    }
  }

  willUpdate(changed: Map<string, unknown>) {
    if (changed.has('runs')) {
      const prevRuns = changed.get('runs') as RunEntry[] | undefined
      const justCompleted = this.runs.some(r => r.done && !(prevRuns ?? []).find(p => p.run_id === r.run_id && p.done))
      if (justCompleted && this.slug) this._fetchDbRuns()
    }
  }

  private async _fetchDbRuns() {
    try {
      const data = await fetch(`/api/objectives/${this.slug}/runs`).then(r => r.json())
      this._dbRuns = Array.isArray(data) ? data.map(dbRunToDisplay) : []
    } catch {
      this._dbRuns = []
    }
  }

  render() {
    return html`
      <div class="inner-tabs">
        <button class="inner-tab ${this._tab === 'history' ? 'active' : ''}" @click=${() => this._tab = 'history'}>History</button>
        <button class="inner-tab ${this._tab === 'tests' ? 'active' : ''}" @click=${() => this._tab = 'tests'}>Tests</button>
      </div>
      <div class="tab-content">
        ${this._tab === 'history' ? this._renderHistory() : this._renderTests()}
      </div>
      ${this._modal ? this._renderModal(this._modal) : ''}
    `
  }

  private _renderHistory() {
    const liveInProgress = this.runs
      .filter(r => !r.done && !r.draft)
      .map(liveRunToDisplay)

    const all = [...liveInProgress, ...this._dbRuns]

    if (all.length === 0) return html`<p class="empty">No runs yet. Run test cases from the Tests tab.</p>`

    return html`
      <table>
        <thead><tr>
          <th>ver</th><th>input</th><th>output</th>
          <th>tok in → out</th><th>latency</th><th>logprob</th><th>tag</th>
        </tr></thead>
        <tbody>${all.map(r => this._renderRow(r))}</tbody>
      </table>
    `
  }

  private _renderTests() {
    return html`
      <ctx-test-view
        slug=${this.slug}
        .tests=${this.tests}
        .versions=${this.versions}
        .runs=${this.runs}
        .availableModels=${this.availableModels}
      ></ctx-test-view>
    `
  }

  private _renderRow(r: DisplayRun) {
    const ver = r.versionId ? this.versions.find(v => v.id === r.versionId) : null
    const verLabel = ver ? `v${ver.version}` : '—'
    const outputText = r.error ?? (r.output ? this._firstLine(r.output) : '—')
    return html`
      <tr @click=${() => this._modal = r}>
        <td class="ver">${verLabel}</td>
        <td class="trunc">${r.input || '—'}</td>
        <td class="trunc ${r.error ? 'err' : ''}">${outputText}</td>
        <td class="mono">${r.metrics ? r.metrics.tokens_in + ' → ' + r.metrics.tokens_out : r.inProgress ? '…' : '—'}</td>
        <td class="mono">${this._latencyCell(r.metrics)}</td>
        <td class="mono">${this._logprobCell(r.metrics)}</td>
        <td class="tag ${r.inProgress ? 'live' : r.testCaseId ? 'test' : ''}">${r.inProgress ? 'live' : r.testCaseId ? 'test' : r.run_id.slice(0, 4)}</td>
      </tr>
    `
  }

  private _latencyCell(m: RunMetrics | null) {
    if (!m) return html`—`
    const cls = m.coldStart ? 'cold' : 'warm'
    const title = m.coldStart ? 'Cold start — model was loaded; latency excludes load time' : 'Warm start — model was already loaded'
    return html`
      <span class="latency-cell">
        <span class="start-dot ${cls}" title=${title}></span>
        ${m.latency_ms}ms
      </span>
    `
  }

  private _logprobCell(m: RunMetrics | null) {
    if (!m || !m.logprobAvailable) return html`—`
    const lp = m.mean_logprob!
    const color = logprobColor(lp)
    const label = logprobLabel(lp)
    const title = `Mean log-probability: ${lp.toFixed(4)}. ${label}. Closer to 0 = higher model confidence per token.`
    return html`<span style="color:${color}" title=${title}>${lp.toFixed(3)}</span>`
  }

  private _renderModal(r: DisplayRun) {
    const ver = r.versionId ? this.versions.find(v => v.id === r.versionId) : null
    const m = r.metrics
    return html`
      <div class="modal-backdrop" @click=${(e: Event) => { if (e.target === e.currentTarget) this._modal = null }}>
        <div class="modal">
          <div class="modal-header">
            <span class="modal-title">Run detail${ver ? ` · v${ver.version}` : ''}</span>
            <button class="modal-close" @click=${() => this._modal = null}>✕</button>
          </div>
          <div class="modal-body">
            ${m ? html`
              <div class="modal-metrics">
                <span class="modal-metric"><span class="modal-metric-label">tokens in → out</span><span class="modal-metric-val">${m.tokens_in} → ${m.tokens_out}</span></span>
                <span class="modal-metric"><span class="modal-metric-label">latency</span><span class="modal-metric-val">${this._latencyCell(m)}</span></span>
                ${m.logprobAvailable ? html`
                  <span class="modal-metric"><span class="modal-metric-label">mean logprob</span><span class="modal-metric-val">${this._logprobCell(m)}</span></span>
                ` : ''}
              </div>
            ` : ''}
            ${r.context ? html`
              <div>
                <div class="modal-section-label">Context — system</div>
                <div class="modal-text">${r.context.system || '(none)'}</div>
              </div>
              ${r.context.seedChat.length > 0 ? html`
                <div>
                  <div class="modal-section-label">Context — seed chat</div>
                  ${r.context.seedChat.map(turn => html`
                    <div class="seed-role">${turn.role}</div>
                    <div class="modal-text">${turn.content}</div>
                  `)}
                </div>
              ` : ''}
            ` : ''}
            <div>
              <div class="modal-section-label">Input</div>
              <div class="modal-text">${r.context ? r.context.userInput : (r.input || '(none)')}</div>
            </div>
            <div>
              <div class="modal-section-label">Output</div>
              ${r.error
                ? html`<div class="modal-text err">${r.error}</div>`
                : html`<ctx-token-heatmap .logprobs=${r.logprobs ?? null} .output=${r.output ?? ''}></ctx-token-heatmap>`}
            </div>
          </div>
        </div>
      </div>
    `
  }

  private _firstLine(text: string) {
    const line = text.split('\n')[0]
    return line.length > 80 ? line.slice(0, 80) + '…' : line
  }
}
