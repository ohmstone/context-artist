import { LitElement, html, css } from 'lit'
import { customElement, property, state } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'
import type { TestCase, Version, Block } from '../state/objective-store.ts'
import type { RunEntry, LogprobToken, RunMetrics } from '../state/run-store.ts'
import '../components/ctx-button.ts'
import '../components/ctx-text-input.ts'
import '../components/ctx-block-editor.ts'
import '../components/ctx-token-heatmap.ts'
import { Icon } from '../components/ctx-icon.ts'

interface DbRun {
  run_id: string
  versionId: string | null
  testCaseId: string | null
  logprobs: LogprobToken[] | null
  metrics: RunMetrics | null
  tokens: string
  error: string | null
  done: true
}

function isLogprobTokenArray(v: unknown): v is LogprobToken[] {
  return Array.isArray(v) && v.every(t =>
    typeof t === 'object' && t !== null &&
    typeof (t as Record<string, unknown>).token === 'string' &&
    typeof (t as Record<string, unknown>).logprob === 'number'
  )
}

function dbRowToRunEntry(r: Record<string, unknown>): DbRun {
  const lps = isLogprobTokenArray(r.logprobs) ? r.logprobs : null
  const meanLp = lps && lps.length > 0
    ? lps.reduce((s, t) => s + t.logprob, 0) / lps.length
    : null
  return {
    run_id: typeof r.id === 'string' ? r.id : '',
    versionId: typeof r.versionId === 'string' ? r.versionId : null,
    testCaseId: typeof r.testCaseId === 'string' ? r.testCaseId : null,
    logprobs: lps,
    metrics: {
      tokens_in: typeof r.tokensIn === 'number' ? r.tokensIn : 0,
      tokens_out: typeof r.tokensOut === 'number' ? r.tokensOut : 0,
      mean_logprob: meanLp,
      latency_ms: typeof r.latencyMs === 'number' ? r.latencyMs : 0,
      logprobAvailable: meanLp !== null,
      coldStart: false,
    },
    tokens: typeof r.output === 'string' ? r.output : '',
    error: null,
    done: true,
  }
}

@customElement('ctx-test-view')
export class CtxTestView extends LitElement {
  @property() slug = ''
  @property({ attribute: false }) tests: TestCase[] = []
  @property({ attribute: false }) versions: Version[] = []
  @property({ attribute: false }) runs: RunEntry[] = []
  @property({ attribute: false }) availableModels: string[] = []

  @state() private _selectedVersionId = ''
  @state() private _adding = false
  @state() private _newName = ''
  @state() private _newBlocks: Block[] = []
  @state() private _modal: TestCase | null = null
  @state() private _expandedRunId: string | null = null
  @state() private _dbRuns: DbRun[] = []

  static styles = [hostStyles, css`
    :host { display: flex; flex-direction: column; gap: 14px; }
    .controls { display: flex; align-items: center; gap: 10px; }
    select {
      font-family: inherit; font-size: 0.8rem; background: #18181b;
      border: 1px solid #2a2a2e; color: #d4d4d4; padding: 4px 8px; border-radius: 3px;
    }
    table { width: 100%; border-collapse: collapse; font-size: 0.82rem; }
    th { text-align: left; color: #777; font-size: 0.7rem; text-transform: uppercase; letter-spacing: 0.04em; padding: 4px 8px; border-bottom: 1px solid #2a2a2e; }
    td { padding: 8px; border-bottom: 1px solid #1a1a1e; color: #d4d4d4; vertical-align: top; }
    tbody tr { cursor: pointer; }
    tbody tr:hover td { background: #18181b; }
    .add-form { display: flex; flex-direction: column; gap: 8px; background: #18181b; border: 1px solid #2a2a2e; border-radius: 4px; padding: 12px; }
    .add-row { display: flex; gap: 8px; }
    .no-tests { color: #777; font-size: 0.85rem; }
    .row-actions { display: flex; gap: 6px; white-space: nowrap; }
    .input-preview { font-size: 0.75rem; color: #aaa; max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    /* modal */
    .modal-backdrop {
      position: fixed; inset: 0; background: rgba(0,0,0,0.7);
      display: flex; align-items: center; justify-content: center; z-index: 100;
    }
    .modal {
      background: #141416; border: 1px solid #2a2a2e; border-radius: 6px;
      width: min(700px, 90vw); max-height: 85vh;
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
    .modal-section-label { font-size: 0.67rem; color: #777; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 6px; }
    .run-history-item {
      border: 1px solid #2a2a2e; border-radius: 3px;
      cursor: pointer; overflow: hidden;
    }
    .run-history-item:hover { border-color: #3a3a6e; }
    .run-history-item.expanded { border-color: #3a3a6e; }
    .run-row {
      display: grid; grid-template-columns: auto 1fr auto auto;
      gap: 8px; align-items: baseline;
      font-size: 0.78rem; color: #ccc; padding: 6px 8px;
    }
    .run-ver { color: #6b6bff; font-size: 0.72rem; }
    .run-out { color: #b3b3b3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .run-lat { color: #777; font-size: 0.72rem; white-space: nowrap; }
    .run-err { color: #ff6b6b; }
    .run-heatmap { padding: 8px; border-top: 1px solid #2a2a2e; }
    .no-runs { color: #aaa; font-size: 0.8rem; }
  `]

  updated(changed: Map<string, unknown>) {
    if (changed.has('versions') && !this._selectedVersionId && this.versions.length > 0) {
      this._selectedVersionId = this.versions[this.versions.length - 1].id
    }
    if (changed.has('slug') && this.slug) this._fetchDbRuns()
    if (changed.has('runs')) {
      const prev = changed.get('runs') as RunEntry[] | undefined
      const justDone = this.runs.some(r => r.done && !(prev ?? []).find(p => p.run_id === r.run_id && p.done))
      if (justDone && this.slug) this._fetchDbRuns()
    }
  }

  private async _fetchDbRuns() {
    try {
      const data = await fetch(`/api/objectives/${this.slug}/runs`).then(r => r.json())
      this._dbRuns = Array.isArray(data) ? data.map(dbRowToRunEntry) : []
    } catch {
      this._dbRuns = []
    }
  }

  private _emit(type: string, detail?: unknown) {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }))
  }

  private _inputPreview(tc: TestCase): string {
    const first = (tc.inputBlocks ?? []).find(b => b.type === 'text' && b.content)
    if (!first || first.type !== 'text') return '(no input)'
    return first.content.length > 60 ? first.content.slice(0, 60) + '…' : first.content
  }

  private _isVersionAvailable(versionId: string): boolean {
    if (this.availableModels.length === 0) return true
    const v = this.versions.find(ver => ver.id === versionId)
    if (!v) return false
    return this.availableModels.includes(v.model)
  }

  render() {
    const versionAvailable = this._isVersionAvailable(this._selectedVersionId)
    return html`
      <div class="controls">
        ${this.versions.length === 0
          ? html`<span style="font-size:0.75rem;color: #777">Commit a version before running tests</span>`
          : html`
            <select @change=${(e: Event) => { if (e.target instanceof HTMLSelectElement) this._selectedVersionId = e.target.value }}>
              ${this.versions.map(v => html`<option value=${v.id} ?selected=${v.id === this._selectedVersionId}>v${v.version}${v.label ? ' · ' + v.label : ''}</option>`)}
            </select>
            <ctx-button label="Run all" variant="primary" size="sm"
              ?disabled=${this.tests.length === 0 || !versionAvailable}
              @ctx-click=${() => this.tests.forEach(tc => this._emit('run-test', { testCaseId: tc.id, versionId: this._selectedVersionId }))}
            ></ctx-button>
          `}
        <ctx-button label="+ Add test" variant="secondary" size="sm"
          @ctx-click=${() => { this._adding = true; this._newBlocks = [] }}></ctx-button>
      </div>

      ${this._adding ? html`
        <div class="add-form">
          <ctx-text-input label="Name" .value=${this._newName} placeholder="Short ticket"
            @ctx-change=${(e: CustomEvent) => this._newName = e.detail}></ctx-text-input>
          <div style="font-size:0.72rem;color: #aaa;margin-bottom:4px">Input blocks</div>
          <ctx-block-editor .blocks=${this._newBlocks}
            @blocks-change=${(e: CustomEvent) => { this._newBlocks = e.detail }}></ctx-block-editor>
          <div class="add-row">
            <ctx-button label="Save" variant="primary" size="sm" @ctx-click=${this._save}></ctx-button>
            <ctx-button label="Cancel" variant="ghost" size="sm"
              @ctx-click=${() => { this._adding = false; this._newName = ''; this._newBlocks = [] }}></ctx-button>
          </div>
        </div>
      ` : ''}

      ${this.tests.length === 0
        ? html`<div class="no-tests">No test cases yet.</div>`
        : html`
          <table>
            <thead><tr><th>Name</th><th>Input</th><th></th></tr></thead>
            <tbody>
              ${this.tests.map(tc => html`
                <tr @click=${(e: Event) => { if (!(e.target as HTMLElement).closest('ctx-button')) { this._modal = tc; this._expandedRunId = null } }}>
                  <td>${tc.name}</td>
                  <td><div class="input-preview">${this._inputPreview(tc)}</div></td>
                  <td>
                    <div class="row-actions" @click=${(e: Event) => e.stopPropagation()}>
                      <ctx-button label="Run" variant="secondary" size="sm"
                        ?disabled=${!versionAvailable}
                        @ctx-click=${() => this._emit('run-test', { testCaseId: tc.id, versionId: this._selectedVersionId })}></ctx-button>
                      <ctx-button label="Delete" icon=${Icon.RM} variant="danger" size="sm"
                        @ctx-click=${() => this._emit('delete-test', tc.id)}></ctx-button>
                    </div>
                  </td>
                </tr>
              `)}
            </tbody>
          </table>
        `}

      ${this._modal ? this._renderModal(this._modal) : ''}
    `
  }

  private _renderModal(tc: TestCase) {
    const liveRuns = this.runs.filter(r => r.testCaseId === tc.id && r.done)
    const liveIds = new Set(liveRuns.map(r => r.run_id))
    const historicRuns = this._dbRuns.filter(r => r.testCaseId === tc.id && !liveIds.has(r.run_id))
    const tcRuns: (RunEntry | DbRun)[] = [...liveRuns, ...historicRuns]
    return html`
      <div class="modal-backdrop" @click=${(e: Event) => { if (e.target === e.currentTarget) this._modal = null }}>
        <div class="modal">
          <div class="modal-header">
            <span class="modal-title">${tc.name}</span>
            <button class="modal-close" @click=${() => this._modal = null}>✕</button>
          </div>
          <div class="modal-body">
            <div>
              <div class="modal-section-label">Input blocks</div>
              <ctx-block-editor .blocks=${tc.inputBlocks ?? []} readonly></ctx-block-editor>
            </div>
            <div>
              <div class="modal-section-label">Run history (${tcRuns.length})</div>
              ${tcRuns.length === 0
                ? html`<div class="no-runs">No runs yet for this test case.</div>`
                : tcRuns.map(r => this._renderRunItem(r))}
            </div>
          </div>
        </div>
      </div>
    `
  }

  private _renderRunItem(r: RunEntry | DbRun) {
    const ver = r.versionId ? this.versions.find(v => v.id === r.versionId) : null
    const isExpanded = this._expandedRunId === r.run_id
    const firstLine = (r.error ?? r.tokens).split('\n')[0].slice(0, 120)
    return html`
      <div class="run-history-item ${isExpanded ? 'expanded' : ''}"
        @click=${() => { this._expandedRunId = isExpanded ? null : r.run_id; this.requestUpdate() }}>
        <div class="run-row">
          <span class="run-ver">${ver ? `v${ver.version}` : '—'}</span>
          <span class="run-out ${r.error ? 'run-err' : ''}">${firstLine}</span>
          <span class="run-lat">${r.metrics?.latency_ms ?? '—'}ms</span>
          <span class="run-lat">${r.metrics?.logprobAvailable ? r.metrics.mean_logprob!.toFixed(3) : '—'}</span>
        </div>
        ${isExpanded ? html`
          <div class="run-heatmap">
            <ctx-token-heatmap .logprobs=${r.logprobs ?? null} .output=${r.tokens}></ctx-token-heatmap>
          </div>
        ` : ''}
      </div>
    `
  }

  private _save() {
    const name = this._newName.trim()
    if (!name) return
    this._emit('save-test', { name, inputBlocks: this._newBlocks })
    this._adding = false
    this._newName = ''
    this._newBlocks = []
  }
}
