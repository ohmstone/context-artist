import { LitElement, html, css } from 'lit'
import { customElement, property, state } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'
import type { Version } from '../state/objective-store.ts'
import type { RunEntry, RunMetrics } from '../state/run-store.ts'
import { Chart, LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Legend, Filler } from 'chart.js'

Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Legend, Filler)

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

interface DbMetricRow {
  id: string
  versionId: string | null
  createdAt: string
  metrics: RunMetrics
}

function isLogprobArray(v: unknown): v is Array<{ logprob: number }> {
  return Array.isArray(v) && v.every(t => typeof t === 'object' && t !== null && typeof (t as Record<string, unknown>).logprob === 'number')
}

function dbRowToMetric(r: Record<string, unknown>): DbMetricRow | null {
  const tokensIn = typeof r.tokensIn === 'number' ? r.tokensIn : null
  const tokensOut = typeof r.tokensOut === 'number' ? r.tokensOut : null
  const latencyMs = typeof r.latencyMs === 'number' ? r.latencyMs : null
  if (tokensIn === null || tokensOut === null || latencyMs === null) return null
  const lps = isLogprobArray(r.logprobs) ? r.logprobs : null
  const meanLp = lps && lps.length > 0 ? lps.reduce((s, t) => s + t.logprob, 0) / lps.length : null
  return {
    id: typeof r.id === 'string' ? r.id : '',
    versionId: typeof r.versionId === 'string' ? r.versionId : null,
    createdAt: typeof r.createdAt === 'string' ? r.createdAt : '',
    metrics: {
      tokens_in: tokensIn,
      tokens_out: tokensOut,
      latency_ms: latencyMs,
      mean_logprob: meanLp,
      logprobAvailable: meanLp !== null,
      coldStart: false,
    },
  }
}

const CHART_DEFAULTS = {
  responsive: true,
  maintainAspectRatio: false,
  animation: { duration: 200 },
  plugins: {
    legend: { labels: { color: '#aaa', font: { size: 11 }, boxWidth: 12 } },
    tooltip: {
      animation: false as const,
      displayColors: false,
      backgroundColor: '#1e1e24',
      titleColor: '#d4d4d4',
      bodyColor: '#aaa',
      borderColor: '#3a3a3e',
      borderWidth: 1,
    },
  },
  scales: {
    x: { ticks: { color: '#666', font: { size: 10 }, maxTicksLimit: 8 }, grid: { color: '#2a2a2e' } },
    y: { ticks: { color: '#888', font: { size: 10 } }, grid: { color: '#2a2a2e' } },
  },
}

@customElement('ctx-metrics-view')
export class CtxMetricsView extends LitElement {
  @property() slug = ''
  @property({ attribute: false }) runs: RunEntry[] = []
  @property({ attribute: false }) versions: Version[] = []

  @state() private _dbMetrics: DbMetricRow[] = []
  @state() private _tab: 'charts' | 'stats' = 'charts'

  private _chartLatency: Chart<'line'> | null = null
  private _chartTokens: Chart<'line'> | null = null
  private _chartLogprob: Chart<'line'> | null = null
  private _latencyRows: DbMetricRow[] = []
  private _tokensRows: DbMetricRow[] = []
  private _logprobRows: DbMetricRow[] = []

  updated(changed: Map<string, unknown>) {
    if (changed.has('slug') && this.slug) this._fetchDbRuns()
    if (this._tab === 'charts') this._syncCharts()
  }

  willUpdate(changed: Map<string, unknown>) {
    if (changed.has('runs')) {
      const prev = changed.get('runs') as RunEntry[] | undefined
      const justDone = this.runs.some(r => r.done && !(prev ?? []).find(p => p.run_id === r.run_id && p.done))
      if (justDone && this.slug) this._fetchDbRuns()
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    this._chartLatency?.destroy()
    this._chartTokens?.destroy()
    this._chartLogprob?.destroy()
    this._chartLatency = null
    this._chartTokens = null
    this._chartLogprob = null
  }

  private async _fetchDbRuns() {
    try {
      const data = await fetch(`/api/objectives/${this.slug}/runs`).then(r => r.json())
      this._dbMetrics = Array.isArray(data) ? data.flatMap((r: Record<string, unknown>) => { const m = dbRowToMetric(r); return m ? [m] : [] }) : []
    } catch {
      this._dbMetrics = []
    }
  }

  private _mergedRows(): DbMetricRow[] {
    const liveIds = new Set(this.runs.filter(r => r.done).map(r => r.run_id))
    const liveMetrics: DbMetricRow[] = this.runs
      .filter((r): r is RunEntry & { metrics: RunMetrics } => r.done && r.metrics !== null && !r.draft)
      .map(r => ({ id: r.run_id, versionId: r.versionId, createdAt: '', metrics: r.metrics }))
    const dbDeduped = this._dbMetrics.filter(m => !liveIds.has(m.id))
    return [...liveMetrics, ...dbDeduped].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  }

  private _versionLabel(versionId: string | null): string {
    if (!versionId) return 'draft'
    const ver = this.versions.find(v => v.id === versionId)
    if (!ver) return 'draft'
    return ver.label ? `v${ver.version} · ${ver.label}` : `v${ver.version}`
  }

  private _formatDate(createdAt: string, fallback: string): string {
    if (!createdAt) return fallback
    const d = new Date(createdAt)
    return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }

  private _syncCharts() {
    const all = this._mergedRows()
    if (all.length < 2) return

    const labels = all.map((r, i) => this._formatDate(r.createdAt, `#${i + 1}`))

    this._initLatencyChart(all, labels)
    this._initTokensChart(all, labels)
    const logprobRows = all.filter(r => r.metrics.logprobAvailable)
    if (logprobRows.length >= 2) {
      this._initLogprobChart(logprobRows, logprobRows.map((r, i) => this._formatDate(r.createdAt, `#${i + 1}`)))
    }
  }

  private _initLatencyChart(rows: DbMetricRow[], labels: string[]) {
    this._latencyRows = rows
    const canvas = this.renderRoot.querySelector<HTMLCanvasElement>('#chart-latency')
    if (!canvas) return
    const data = rows.map(r => r.metrics.latency_ms)

    if (this._chartLatency) {
      this._chartLatency.data.labels = labels
      this._chartLatency.data.datasets[0].data = data
      this._chartLatency.update()
      return
    }

    this._chartLatency = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Latency (ms)',
          data,
          borderColor: '#6b6bff',
          backgroundColor: 'rgba(107,107,255,0.08)',
          pointRadius: 4,
          tension: 0.3,
          fill: true,
        }],
      },
      options: {
        ...CHART_DEFAULTS,
        plugins: {
          ...CHART_DEFAULTS.plugins,
          tooltip: {
            ...CHART_DEFAULTS.plugins.tooltip,
            callbacks: {
              label: ctx => typeof ctx.raw === 'number' ? `${ctx.raw.toFixed(0)} ms` : '',
              afterLabel: ctx => this._versionLabel(this._latencyRows[ctx.dataIndex]?.versionId ?? null),
            },
          },
        },
        scales: {
          ...CHART_DEFAULTS.scales,
          y: { ...CHART_DEFAULTS.scales.y, title: { display: true, text: 'ms', color: '#666', font: { size: 10 } } },
        },
      },
    })
  }

  private _initTokensChart(rows: DbMetricRow[], labels: string[]) {
    this._tokensRows = rows
    const canvas = this.renderRoot.querySelector<HTMLCanvasElement>('#chart-tokens')
    if (!canvas) return
    const dataIn = rows.map(r => r.metrics.tokens_in)
    const dataOut = rows.map(r => r.metrics.tokens_out)

    if (this._chartTokens) {
      this._chartTokens.data.labels = labels
      this._chartTokens.data.datasets[0].data = dataIn
      this._chartTokens.data.datasets[1].data = dataOut
      this._chartTokens.update()
      return
    }

    this._chartTokens = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Tokens in',
            data: dataIn,
            borderColor: '#38bdf8',
            backgroundColor: 'rgba(56,189,248,0.06)',
            pointRadius: 3,
            tension: 0.3,
            fill: false,
          },
          {
            label: 'Tokens out',
            data: dataOut,
            borderColor: '#4ade80',
            backgroundColor: 'rgba(74,222,128,0.06)',
            pointRadius: 3,
            tension: 0.3,
            fill: false,
          },
        ],
      },
      options: {
        ...CHART_DEFAULTS,
        plugins: {
          ...CHART_DEFAULTS.plugins,
          tooltip: {
            ...CHART_DEFAULTS.plugins.tooltip,
            callbacks: {
              afterBody: ctx => ctx[0] ? [this._versionLabel(this._tokensRows[ctx[0].dataIndex]?.versionId ?? null)] : [],
            },
          },
        },
        scales: {
          ...CHART_DEFAULTS.scales,
          y: { ...CHART_DEFAULTS.scales.y, title: { display: true, text: 'tokens', color: '#666', font: { size: 10 } } },
        },
      },
    })
  }

  private _initLogprobChart(rows: DbMetricRow[], labels: string[]) {
    this._logprobRows = rows
    const canvas = this.renderRoot.querySelector<HTMLCanvasElement>('#chart-logprob')
    if (!canvas) return
    const data = rows.map(r => r.metrics.mean_logprob!)
    const pointColors = data.map(v => logprobColor(v))

    if (this._chartLogprob) {
      this._chartLogprob.data.labels = labels
      this._chartLogprob.data.datasets[0].data = data
      this._chartLogprob.data.datasets[0].pointBackgroundColor = pointColors
      this._chartLogprob.update()
      return
    }

    this._chartLogprob = new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label: 'Mean log-probability',
          data,
          borderColor: '#facc15',
          backgroundColor: 'rgba(250,204,21,0.06)',
          pointBackgroundColor: pointColors,
          pointRadius: 4,
          tension: 0.3,
          fill: true,
        }],
      },
      options: {
        ...CHART_DEFAULTS,
        plugins: {
          ...CHART_DEFAULTS.plugins,
          tooltip: {
            ...CHART_DEFAULTS.plugins.tooltip,
            callbacks: {
              label: ctx => typeof ctx.raw === 'number'
                ? `${ctx.raw.toFixed(4)} — ${logprobLabel(ctx.raw)}`
                : '',
              afterLabel: ctx => this._versionLabel(this._logprobRows[ctx.dataIndex]?.versionId ?? null),
            },
          },
        },
        scales: {
          ...CHART_DEFAULTS.scales,
          y: {
            ...CHART_DEFAULTS.scales.y,
            reverse: false,
            title: { display: true, text: 'logprob', color: '#666', font: { size: 10 } },
          },
        },
      },
    })
  }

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

    .tab-content { flex: 1; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 24px; }

    .empty { color: #777; font-size: 0.82rem; }
    h3 { margin: 0 0 8px; font-size: 0.72rem; color: #aaa; text-transform: uppercase; letter-spacing: 0.05em; }
    table { width: 100%; border-collapse: collapse; font-size: 0.8rem; }
    th { text-align: left; color: #777; font-size: 0.68rem; text-transform: uppercase; letter-spacing: 0.04em; padding: 4px 8px; border-bottom: 1px solid #2a2a2e; }
    td { padding: 6px 8px; border-bottom: 1px solid #1a1a1e; color: #d4d4d4; }
    td.dim { color: #aaa; }
    td.na  { color: #aaa; font-style: italic; }

    .chart-block { display: flex; flex-direction: column; gap: 6px; }
    .chart-canvas-wrap { height: 160px; position: relative; }
    .chart-note { font-size: 0.65rem; color: #555; }
  `]

  render() {
    const all = this._mergedRows()
    if (all.length === 0) return html`<p class="empty">No completed runs yet.</p>`
    const hasLogprob = all.some(r => r.metrics.logprobAvailable)
    const showCharts = all.length >= 2
    return html`
      <div class="inner-tabs">
        <button class="inner-tab ${this._tab === 'charts' ? 'active' : ''}" @click=${() => { this._tab = 'charts'; this.requestUpdate(); this.updateComplete.then(() => this._syncCharts()) }}>Charts</button>
        <button class="inner-tab ${this._tab === 'stats' ? 'active' : ''}" @click=${() => this._tab = 'stats'}>Stats</button>
      </div>
      <div class="tab-content">
        ${this._tab === 'charts' ? this._renderCharts(all, hasLogprob, showCharts) : this._renderStats(all)}
      </div>
    `
  }

  private _renderCharts(_all: DbMetricRow[], hasLogprob: boolean, showCharts: boolean) {
    if (!showCharts) return html`<p class="empty">Need at least 2 runs to show charts.</p>`
    return html`
      <div class="chart-block">
        <h3>Latency</h3>
        <div class="chart-canvas-wrap"><canvas id="chart-latency"></canvas></div>
        <div class="chart-note">Response time per run. Lower is faster.</div>
      </div>
      <div class="chart-block">
        <h3>Tokens</h3>
        <div class="chart-canvas-wrap"><canvas id="chart-tokens"></canvas></div>
        <div class="chart-note">Tokens sent to the model (in) and received back (out) per run.</div>
      </div>
      ${hasLogprob ? html`
        <div class="chart-block">
          <h3>Log-probability</h3>
          <div class="chart-canvas-wrap"><canvas id="chart-logprob"></canvas></div>
          <div class="chart-note">Mean log-probability per run — closer to 0 means the model was more confident in its output.</div>
        </div>
      ` : ''}
    `
  }

  private _renderStats(all: DbMetricRow[]) {
    return html`
      ${this._renderSummary(all)}
      ${this._renderPerVersion(all)}
    `
  }

  private _renderSummary(rows: DbMetricRow[]) {
    return html`<div><h3>All runs (${rows.length})</h3>${this._statsTable(this._statsFromRows(rows), rows.length)}</div>`
  }

  private _renderPerVersion(rows: DbMetricRow[]) {
    const groups = new Map<string, DbMetricRow[]>()
    for (const r of rows) {
      const key = r.versionId ?? 'draft'
      const list = groups.get(key) ?? []
      list.push(r)
      groups.set(key, list)
    }
    if (groups.size <= 1) return html``
    return html`${[...groups.entries()].map(([key, group]) => {
      const ver = this.versions.find(v => v.id === key)
      const label = ver ? `v${ver.version}${ver.label ? ' · ' + ver.label : ''}` : 'draft'
      return html`<div><h3>${label} (${group.length})</h3>${this._statsTable(this._statsFromRows(group), group.length)}</div>`
    })}`
  }

  private _statsTable(s: ReturnType<typeof this._statsFromRows>, n: number) {
    return html`
      <table>
        <thead><tr><th>metric</th><th>avg</th><th>min</th><th>max</th></tr></thead>
        <tbody>
          <tr><td>tokens in</td><td>${s.tokIn.avg?.toFixed(0) ?? '—'}</td><td>${s.tokIn.min?.toFixed(0) ?? '—'}</td><td>${s.tokIn.max?.toFixed(0) ?? '—'}</td></tr>
          <tr><td>tokens out</td><td>${s.tokOut.avg?.toFixed(0) ?? '—'}</td><td>${s.tokOut.min?.toFixed(0) ?? '—'}</td><td>${s.tokOut.max?.toFixed(0) ?? '—'}</td></tr>
          <tr><td>latency ms</td><td>${s.latency.avg?.toFixed(0) ?? '—'}</td><td>${s.latency.min?.toFixed(0) ?? '—'}</td><td>${s.latency.max?.toFixed(0) ?? '—'}</td></tr>
          <tr>
            <td title="Mean log-probability: average log-likelihood per output token. Closer to 0 = higher model confidence.">mean logprob</td>
            ${s.logprob.n === 0
              ? html`<td class="na" colspan="3">unavailable for this model</td>`
              : html`
                <td style="color:${logprobColor(s.logprob.avg!)}" title="${logprobLabel(s.logprob.avg!)}">${s.logprob.avg?.toFixed(4) ?? '—'}</td>
                <td style="color:${logprobColor(s.logprob.min!)}">${s.logprob.min?.toFixed(4) ?? '—'}</td>
                <td style="color:${logprobColor(s.logprob.max!)}">${s.logprob.max?.toFixed(4) ?? '—'} <span class="dim">(${s.logprob.n}/${n})</span></td>
              `}
          </tr>
        </tbody>
      </table>
    `
  }

  private _statsFromRows(rows: DbMetricRow[]) {
    const agg = (vals: number[]) => vals.length === 0
      ? { avg: null, min: null, max: null, n: 0 }
      : { avg: vals.reduce((a, b) => a + b, 0) / vals.length, min: Math.min(...vals), max: Math.max(...vals), n: vals.length }
    const m = rows.map(r => r.metrics)
    return {
      tokIn:   agg(m.map(x => x.tokens_in)),
      tokOut:  agg(m.map(x => x.tokens_out)),
      latency: agg(m.map(x => x.latency_ms)),
      logprob: agg(m.filter(x => x.logprobAvailable).map(x => x.mean_logprob!)),
    }
  }
}
