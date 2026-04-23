import { LitElement, html, css } from 'lit'
import { customElement, property, state } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'
import type { Version } from '../state/objective-store.ts'
import type { LogprobToken } from '../state/run-store.ts'
import '../components/ctx-button.ts'
import '../components/ctx-block-editor.ts'
import '../components/ctx-token-heatmap.ts'

interface StoredRun {
  id: string
  versionId: string
  input: string | null
  output: string | null
  tokensIn: number | null
  tokensOut: number | null
  logprobs: LogprobToken[] | null
  latencyMs: number | null
  createdAt: string
}

@customElement('ctx-versions-view')
export class CtxVersionsView extends LitElement {
  @property() slug = ''
  @property({ attribute: false }) versions: Version[] = []
  @property() defaultVersionId: string | null = null
  @property({ attribute: false }) availableModels: string[] = []

  @state() private _selected: Version | null = null
  @state() private _versionRuns: StoredRun[] = []
  @state() private _expandedRunId: string | null = null
  @state() private _runsLoading = false
  @state() private _detailTab: 'info' | 'runs' = 'info'

  static styles = [hostStyles, css`
    :host { display: flex; height: 100%; overflow: hidden; }

    .list-panel {
      width: 200px; flex-shrink: 0; border-right: 1px solid #2a2a2e;
      overflow-y: auto; display: flex; flex-direction: column;
    }
    .list-header {
      padding: 10px 12px; font-size: 0.68rem; color: #777;
      text-transform: uppercase; letter-spacing: 0.05em;
      border-bottom: 1px solid #2a2a2e; flex-shrink: 0;
    }
    .version-card {
      padding: 10px 12px; cursor: pointer; border-bottom: 1px solid #1a1a1e;
      display: flex; flex-direction: column; gap: 3px;
    }
    .version-card.disabled { opacity: 0.4; cursor: default; }
    .version-card:hover:not(.active):not(.disabled) { background: #18181b; }
    .version-card.active { background: rgb(17, 35, 48); box-shadow: rgb(169, 199, 238) 0px 0px 1px inset; }
    .v-title { display: flex; align-items: center; gap: 6px; font-size: 0.82rem; color: #d4d4d4; }
    .v-default { font-size: 0.62rem; color: #6b6bff; background: #1a1a2e; border: 1px solid #6b6bff; border-radius: 10px; padding: 1px 6px; }
    .v-unavail { font-size: 0.62rem; color: #f59e0b; background: #1a1200; border: 1px solid #f59e0b; border-radius: 10px; padding: 1px 6px; }
    .v-preview { font-size: 0.7rem; color: #aaa; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
    .v-meta { font-size: 0.67rem; color: #aaa; }
    .v-opts { font-size: 0.67rem; color: #7878a0; }
    .v-model { font-size: 0.67rem; color: #aaa; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }

    .detail-panel { flex: 1; overflow: hidden; display: flex; flex-direction: column; }
    .empty-detail { color: #aaa; font-size: 0.82rem; padding: 16px; }
    .no-versions { padding: 16px; color: #aaa; font-size: 0.82rem; }

    /* inner tab bar */
    .inner-tabs { display: flex; border-bottom: 1px solid #2a2a2e; flex-shrink: 0; padding: 0 12px; gap: 2px; }
    .inner-tab {
      font-family: inherit; background: none; border: none; cursor: pointer;
      font-size: 0.75rem; color: #777; padding: 8px 10px 6px;
      border-bottom: 2px solid transparent; margin-bottom: -1px;
    }
    .inner-tab:hover { color: #d4d4d4; }
    .inner-tab.active { color: #d4d4d4; border-bottom-color: #6b6bff; }

    .tab-content { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 14px; }

    .section-label { font-size: 0.68rem; color: #777; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 6px; }
    .opts-grid { display: grid; grid-template-columns: auto 1fr; gap: 4px 16px; font-size: 0.8rem; }
    .opts-key { color: #aaa; }
    .opts-val { color: #d4d4d4; }
    .model-unavail { color: #f59e0b; }
    .actions { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }

    .run-history-item {
      padding: 6px 8px; border: 1px solid #2a2a2e; border-radius: 3px;
      cursor: pointer; background: #18181b;
    }
    .run-history-item:hover { background: #1a1a2e; }
    .run-history-item.expanded { border-color: #3a3a6e; }
    .run-row { display: flex; gap: 12px; font-size: 0.75rem; color: #aaa; align-items: baseline; }
    .run-time { color: #777; flex-shrink: 0; }
    .run-metric { color: #b3b3b3; }
    .run-heatmap { margin-top: 8px; border-top: 1px solid #2a2a2e; padding-top: 8px; }
    .no-runs { color: #aaa; font-size: 0.8rem; }
  `]

  updated(changed: Map<string, unknown>) {
    if (changed.has('versions')) {
      this._selected = null
      this._versionRuns = []
      this._expandedRunId = null
      this._detailTab = 'info'
    }
  }

  private async _selectVersion(v: Version) {
    this._selected = v
    this._detailTab = 'info'
    this._expandedRunId = null
    this._versionRuns = []
    if (this.slug) {
      this._runsLoading = true
      this.requestUpdate()
      try {
        const runs = await fetch(`/api/objectives/${this.slug}/versions/${v.version}/runs`).then(r => r.json())
        this._versionRuns = Array.isArray(runs) ? runs : []
      } catch {
        this._versionRuns = []
      }
      this._runsLoading = false
      this.requestUpdate()
    }
  }

  private _emit(type: string, detail?: unknown) {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }))
  }

  private _systemPreview(v: Version): string {
    const block = v.systemBlocks?.find(b => b.type === 'text' && b.content)
    if (!block || block.type !== 'text') return '(no system prompt)'
    const words = block.content.split(/\s+/).slice(0, 8).join(' ')
    return block.content.split(/\s+/).length > 8 ? words + '…' : words
  }

  private _optsSummary(v: Version): string {
    const parts: string[] = []
    if (v.think) parts.push('think')
    if (v.options?.temperature !== null) parts.push(`temp ${v.options.temperature}`)
    if (v.options?.top_k !== null) parts.push(`top_k ${v.options.top_k}`)
    if (v.options?.top_p !== null) parts.push(`top_p ${v.options.top_p}`)
    if (v.options?.min_p !== null) parts.push(`min_p ${v.options.min_p}`)
    return parts.join(' · ')
  }

  private _isModelAvailable(model: string): boolean {
    if (this.availableModels.length === 0) return true
    return this.availableModels.includes(model)
  }

  render() {
    return html`
      <div class="list-panel">
        <div class="list-header">Versions</div>
        ${this.versions.length === 0
          ? html`<div class="no-versions">No committed versions yet.</div>`
          : [...this.versions].reverse().map(v => {
              const isDefault = this.defaultVersionId === v.id
              const modelOk = this._isModelAvailable(v.model)
              const opts = this._optsSummary(v)
              return html`
                <div class="version-card ${this._selected?.id === v.id ? 'active' : ''} ${!modelOk ? 'disabled' : ''}"
                  @click=${() => this._selectVersion(v)}>
                  <div class="v-title">
                    <span>v${v.version}</span>
                    ${isDefault ? html`<span class="v-default">default</span>` : ''}
                    ${!modelOk ? html`<span class="v-unavail">model unavailable</span>` : ''}
                  </div>
                  <div class="v-preview">${this._systemPreview(v)}</div>
                  <div class="v-model">${v.model || '—'}</div>
                  <div class="v-meta">${(v.seedChat ?? []).length} turns</div>
                  ${opts ? html`<div class="v-opts">${opts}</div>` : ''}
                </div>
              `
            })}
      </div>

      <div class="detail-panel">
        ${!this._selected
          ? html`<div class="empty-detail">Select a version to inspect it.</div>`
          : html`
            <div class="inner-tabs">
              <button class="inner-tab ${this._detailTab === 'info' ? 'active' : ''}" @click=${() => this._detailTab = 'info'}>Info</button>
              <button class="inner-tab ${this._detailTab === 'runs' ? 'active' : ''}" @click=${() => this._detailTab = 'runs'}>Runs</button>
            </div>
            <div class="tab-content">
              ${this._detailTab === 'info' ? this._renderInfo(this._selected) : this._renderRuns()}
            </div>
          `}
      </div>
    `
  }

  private _renderInfo(v: Version) {
    const isDefault = this.defaultVersionId === v.id
    const modelOk = this._isModelAvailable(v.model)
    const fmt = (val: number | null) => val === null ? '—' : String(val)
    return html`
      <div class="actions">
        ${isDefault
          ? html`<span style="font-size:0.75rem;color:#6b6bff">✓ Current default</span>`
          : html`<ctx-button label="Set as Default" variant="secondary" size="sm"
              ?disabled=${!modelOk}
              @ctx-click=${() => this._emit('set-default', v.id)}></ctx-button>`}
        <ctx-button label="Fork into draft" variant="ghost" size="sm" @ctx-click=${() => this._emit('fork', v)}></ctx-button>
      </div>

      <div>
        <div class="section-label">System blocks</div>
        <ctx-block-editor .blocks=${v.systemBlocks ?? []} readonly></ctx-block-editor>
      </div>

      <div>
        <div class="section-label">Seed chat (${(v.seedChat ?? []).length} turns)</div>
        ${(v.seedChat ?? []).length === 0
          ? html`<span style="font-size:0.75rem;color: #aaa">No seed turns</span>`
          : (v.seedChat ?? []).map(turn => html`
            <div style="margin-bottom:8px">
              <div style="font-size:0.67rem;color: #777;margin-bottom:4px;text-transform:uppercase">${turn.role}</div>
              <ctx-block-editor .blocks=${turn.blocks ?? []} readonly></ctx-block-editor>
            </div>
          `)}
      </div>

      <div>
        <div class="section-label">Options</div>
        <div class="opts-grid">
          <span class="opts-key">Model</span>
          <span class="opts-val ${!modelOk ? 'model-unavail' : ''}">
            ${v.model || '—'}${!modelOk ? ' — unavailable, version disabled' : ''}
          </span>
          <span class="opts-key">Think</span>       <span class="opts-val">${v.think ? 'on' : 'off'}</span>
          <span class="opts-key">Temperature</span>  <span class="opts-val">${fmt(v.options?.temperature ?? null)}</span>
          <span class="opts-key">top_k</span>        <span class="opts-val">${fmt(v.options?.top_k ?? null)}</span>
          <span class="opts-key">top_p</span>        <span class="opts-val">${fmt(v.options?.top_p ?? null)}</span>
          <span class="opts-key">min_p</span>        <span class="opts-val">${fmt(v.options?.min_p ?? null)}</span>
          <span class="opts-key">Committed</span>    <span class="opts-val">${new Date(v.committedAt).toLocaleString()}</span>
        </div>
      </div>
    `
  }

  private _renderRuns() {
    if (this._runsLoading) return html`<div class="no-runs">Loading…</div>`
    if (this._versionRuns.length === 0) return html`<div class="no-runs">No runs yet for this version.</div>`
    return html`${this._versionRuns.map(r => this._renderRunItem(r))}`
  }

  private _renderRunItem(r: StoredRun) {
    const isExpanded = this._expandedRunId === r.id
    const meanLp = r.logprobs && r.logprobs.length > 0
      ? (r.logprobs.reduce((s, t) => s + t.logprob, 0) / r.logprobs.length).toFixed(3)
      : null
    return html`
      <div class="run-history-item ${isExpanded ? 'expanded' : ''}"
        @click=${() => { this._expandedRunId = isExpanded ? null : r.id; this.requestUpdate() }}>
        <div class="run-row">
          <span class="run-time">${new Date(r.createdAt).toLocaleTimeString()}</span>
          ${r.tokensIn != null ? html`<span class="run-metric">in:${r.tokensIn}</span>` : ''}
          ${r.tokensOut != null ? html`<span class="run-metric">out:${r.tokensOut}</span>` : ''}
          ${r.latencyMs != null ? html`<span class="run-metric">${r.latencyMs}ms</span>` : ''}
          ${meanLp ? html`<span class="run-metric">lp:${meanLp}</span>` : ''}
        </div>
        ${isExpanded ? html`
          <div class="run-heatmap">
            <ctx-token-heatmap .logprobs=${r.logprobs} .output=${r.output ?? ''}></ctx-token-heatmap>
          </div>
        ` : ''}
      </div>
    `
  }
}
