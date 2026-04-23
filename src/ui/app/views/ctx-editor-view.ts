import { LitElement, html, css } from 'lit'
import { customElement, property, state } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'
import type { DraftTemplate } from '../state/objective-store.ts'
import type { RunEntry } from '../state/run-store.ts'
import '../components/ctx-button.ts'
import '../components/ctx-block-editor.ts'
import '../components/ctx-textarea.ts'
import '../components/ctx-token-heatmap.ts'
import { Icon } from '../components/ctx-icon.ts'

type Tab = 'context' | 'settings' | 'test'

@customElement('ctx-editor-view')
export class CtxEditorView extends LitElement {
  @property({ attribute: false }) draft: DraftTemplate = {
    model: null, systemBlocks: [], seedChat: [], think: false,
    options: { temperature: null, top_k: null, top_p: null, min_p: null },
    label: null,
  }
  @property({ attribute: false }) availableModels: string[] = []
  @property({ attribute: false }) draftRun: RunEntry | null = null

  @state() private _testInput = ''
  @state() private _tab: Tab = 'context'

  static styles = [hostStyles, css`
    :host { display: flex; flex-direction: column; height: 100%; overflow: hidden; }

    /* Tab bar */
    .tab-bar {
      display: flex; flex-shrink: 0; border-bottom: 1px solid #2a2a2e;
      padding: 0 16px; gap: 2px;
    }
    .tab-btn {
      font-family: inherit; font-size: 0.72rem; padding: 7px 12px;
      background: transparent; border: none; border-bottom: 2px solid transparent;
      color: #777; cursor: pointer; text-transform: uppercase; letter-spacing: 0.05em;
      margin-bottom: -1px;
    }
    .tab-btn:hover { color: #d4d4d4; }
    .tab-btn.active { color: #d4d4d4; border-bottom-color: #6b6bff; }

    /* Shared panel */
    .tab-panel { flex: 1; overflow-y: auto; padding: 12px 16px; display: flex; flex-direction: column; gap: 16px; }

    .section-label {
      font-size: 0.67rem; color: #777; text-transform: uppercase;
      letter-spacing: 0.05em; margin-bottom: 6px;
    }

    /* Context tab */
    .seed-turn { display: flex; flex-direction: column; gap: 4px; padding-bottom: 1rem; }
    .seed-turn-header { display: flex; align-items: center; justify-content: space-between; }
    .role-badge { font-size: 0.67rem; color: #777; text-transform: uppercase; letter-spacing: 0.04em; }
    .del-turn-btn {
      font-family: inherit; font-size: 0.65rem; padding: 1px 5px;
      border: 1px solid #3a3a3e; background: transparent; color: #777;
      border-radius: 2px; cursor: pointer;
    }
    .del-turn-btn:hover { color: #e87070; border-color: #e87070; }

    .model-row { display: flex; align-items: center; gap: 8px; }
    .model-select {
      font-family: inherit; font-size: 0.78rem; background: #18181b;
      border: 1px solid #2a2a2e; color: #d4d4d4; padding: 3px 8px;
      border-radius: 3px; flex: 1; max-width: 260px;
    }
    .model-warn { font-size: 0.67rem; color: #f59e0b; }
    .ctrl-label { font-size: 0.72rem; color: #aaa; }

    .commit-row { display: flex; gap: 8px; justify-content: flex-start; flex-direction: row-reverse; }

    /* Settings tab */
    .options-col { display: flex; flex-direction: column; gap: 14px; }
    .opt-field { display: flex; align-items: center; gap: 6px; }
    .opt-input {
      font-family: inherit; font-size: 0.78rem; background: #18181b;
      border: 1px solid #2a2a2e; color: #d4d4d4; padding: 3px 6px;
      border-radius: 3px; width: 70px;
    }
    .think-toggle { display: flex; align-items: center; gap: 6px; }
    .think-btn {
      font-family: inherit; font-size: 0.72rem; padding: 3px 10px;
      border: 1px solid #3a3a3e; background: #18181b; color: #aaa;
      border-radius: 3px; cursor: pointer;
    }
    .think-btn.on { border-color: #6b6bff; color: #6b6bff; background: #1a1a2e; }
    .think-note { font-size: 0.67rem; color: #777; }

    /* Settings help entries */
    .param-entry { display: flex; flex-direction: column; gap: 4px; padding-top: 12px; border-top: 1px solid #2a2a2e; }
    .param-entry:first-child { border-top: none; padding-top: 0; }
    .param-name { font-size: 0.78rem; color: #d4d4d4; font-weight: 500; }
    .param-desc { font-size: 0.78rem; color: #aaa; line-height: 1.5; }
    .param-example { font-size: 0.72rem; color: #6b9cff; margin-top: 2px; }
    .settings-help { display: flex; flex-direction: column; gap: 0; margin-top: 8px; }
    .settings-help-label { font-size: 0.67rem; color: #555; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 8px; }

    /* Test tab */
    .draft-test-controls { display: flex; gap: 8px; align-items: flex-end; }
    .test-input-wrap { flex: 1; }
    .draft-result {
      background: #18181b; border: 1px solid #2a2a2e; border-radius: 3px;
      padding: 8px 10px; min-height: 48px; max-height: 300px; overflow-y: auto;
    }
    .draft-result-running { color: #6b6bff; font-size: 0.72rem; animation: pulse 1s infinite; }
    @keyframes pulse { 0%,100% { opacity:1 } 50% { opacity:0.4 } }
    .draft-metrics { display: flex; gap: 12px; font-size: 0.7rem; color: rgb(186, 186, 186); flex-wrap: wrap; }
    .draft-error { color: #ff6b6b; font-size: 0.78rem; }
  `]

  private _emit(type: string, detail?: unknown) {
    this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }))
  }

  private _patch(patch: Partial<DraftTemplate>) {
    this._emit('draft-change', patch)
  }

  private _addTurn() {
    const chat = this.draft.seedChat
    const role = chat.length === 0 || chat[chat.length - 1].role === 'assistant' ? 'user' : 'assistant'
    this._patch({ seedChat: [...chat, { role, blocks: [] }] })
  }

  private _removeTurn(i: number) {
    this._patch({ seedChat: this.draft.seedChat.filter((_, idx) => idx !== i) })
  }

  private _setOpt(key: string, raw: string) {
    const trimmed = raw.trim()
    const val = trimmed === '' ? null : Number(trimmed)
    this._patch({ options: { ...this.draft.options, [key]: val !== null && isNaN(val) ? null : val } })
  }

  private _runDraftTest() {
    this._emit('draft-test', this._testInput)
  }

  render() {
    const d = this.draft
    const modelAvailable = d.model ? this.availableModels.includes(d.model) : false
    const modelMissing = d.model && this.availableModels.length > 0 && !modelAvailable
    const canCommit = !!d.model
    const canTest = !!d.model

    const dr = this.draftRun
    const isRunning = dr && !dr.done
    const isDone = dr && dr.done

    return html`
      <div class="tab-bar">
        ${(['context', 'settings', 'test'] as Tab[]).map(t => html`
          <button class="tab-btn ${this._tab === t ? 'active' : ''}" @click=${() => { this._tab = t }}>${t}</button>
        `)}
      </div>

      ${this._tab === 'context' ? html`
        <div class="tab-panel">
          <div>
            <div class="section-label">Model</div>
            <div class="model-row">
              <select class="model-select"
                .value=${d.model ?? ''}
                @change=${(e: Event) => { if (e.target instanceof HTMLSelectElement) this._patch({ model: e.target.value || null }) }}>
                <option value="">Select model…</option>
                ${this.availableModels.map(m => html`<option value=${m} ?selected=${m === d.model}>${m}</option>`)}
              </select>
              ${modelMissing ? html`<span class="model-warn">Model no longer available — reselect before committing</span>` : ''}
            </div>
          </div>

          <div>
            <div class="section-label">System prompt</div>
            <ctx-block-editor
              .blocks=${d.systemBlocks}
              @blocks-change=${(e: CustomEvent) => this._patch({ systemBlocks: e.detail })}
            ></ctx-block-editor>
          </div>

          <div>
            <div class="section-label">Seed chat</div>
            ${d.seedChat.map((turn, i) => html`
              <div class="seed-turn">
                <div class="seed-turn-header">
                  <span class="role-badge">${turn.role}</span>
                  <button class="del-turn-btn" title="Remove turn" @click=${() => this._removeTurn(i)}><ctx-icon icon=${Icon.RM}></ctx-icon></button>
                </div>
                <ctx-block-editor
                  .blocks=${turn.blocks}
                  @blocks-change=${(e: CustomEvent) => {
                    const chat = d.seedChat.map((t, idx) => idx === i ? { ...t, blocks: e.detail } : t)
                    this._patch({ seedChat: chat })
                  }}
                ></ctx-block-editor>
              </div>
            `)}
            <ctx-button label="+ Add turn" variant="ghost" size="sm" @ctx-click=${this._addTurn}></ctx-button>
          </div>

          <div class="commit-row">
            <ctx-button label="Commit" variant="primary" size="sm" ?disabled=${!canCommit}
              @ctx-click=${() => this._emit('commit')}></ctx-button>
            <ctx-button label="Discard" variant="ghost" size="sm" @ctx-click=${() => this._emit('discard')}></ctx-button>
          </div>
        </div>
      ` : ''}

      ${this._tab === 'settings' ? html`
        <div class="tab-panel">
          <div class="options-col">
            <div class="think-toggle">
              <label class="ctrl-label">Think</label>
              <button class="think-btn ${d.think ? 'on' : ''}" @click=${() => this._patch({ think: !d.think })}>
                ${d.think ? 'on' : 'off'}
              </button>
              ${d.think ? html`<span class="think-note">Model must support thinking</span>` : ''}
            </div>
            ${(['temperature', 'top_k', 'top_p', 'min_p'] as const).map(key => html`
              <div class="opt-field">
                <label class="ctrl-label">${key}</label>
                <input class="opt-input" inputmode="decimal" placeholder="default"
                  .value=${d.options[key] === null ? '' : String(d.options[key])}
                  @change=${(e: Event) => { if (e.target instanceof HTMLInputElement) this._setOpt(key, e.target.value) }}
                />
              </div>
            `)}
          </div>

          <div class="settings-help">
            <div class="settings-help-label">Settings reference</div>
            <div class="param-entry">
              <div class="param-name">Think</div>
              <div class="param-desc">When turned on, the model works through its reasoning step by step before writing the final answer — similar to how a person might sketch out their thoughts before writing. This can improve accuracy on complex tasks, but it uses more tokens and takes longer. Only certain models support this; if your model doesn't, turning it on has no effect.</div>
              <div class="param-example">Tip: useful for tasks that require careful reasoning, like comparing options or answering tricky questions. Leave it off for straightforward tasks like summarizing or formatting text.</div>
            </div>
            <div class="param-entry">
              <div class="param-name">Temperature</div>
              <div class="param-desc">Controls how creative or predictable the model's responses are. At 0, the model always picks the most likely next word — very consistent, but can feel repetitive. Higher values (e.g. 0.7–1.0) introduce more variety and spontaneity. If you leave this blank, the model uses its built-in default.</div>
              <div class="param-example">Try: 0 for factual extraction or classification. 0.7 for natural writing. 1.0+ for brainstorming or creative tasks.</div>
            </div>
            <div class="param-entry">
              <div class="param-name">top_k</div>
              <div class="param-desc">At each step, the model considers many possible next words. top_k limits how many candidates it's allowed to choose from — only the top K most likely options are considered. A lower value (e.g. 20) keeps responses focused and on-topic. A higher value allows more variety. Leave blank to use the model's default.</div>
              <div class="param-example">Try: 10–40 for focused, reliable output. 80–100 for more varied phrasing.</div>
            </div>
            <div class="param-entry">
              <div class="param-name">top_p</div>
              <div class="param-desc">Similar to top_k, but instead of limiting by count it limits by probability. The model only considers the smallest group of words whose combined likelihood adds up to at least P (e.g. 0.9 = 90%). This keeps high-confidence choices in play while still cutting off very unlikely words. Leave blank to use the model's default.</div>
              <div class="param-example">Try: 0.9 is a common starting point. Lower values (0.5–0.7) make output more predictable.</div>
            </div>
            <div class="param-entry">
              <div class="param-name">min_p</div>
              <div class="param-desc">Sets a minimum probability threshold — any word less likely than this fraction of the most likely word is filtered out. For example, 0.05 means a word must be at least 5% as likely as the top choice to be considered. This quietly removes very unlikely words without strongly constraining the rest of the distribution. Leave blank to use the model's default.</div>
              <div class="param-example">Try: 0.05–0.1 as a gentle filter. Most users can leave this blank unless output seems random or incoherent.</div>
            </div>
          </div>
        </div>
      ` : ''}

      ${this._tab === 'test' ? html`
        <div class="tab-panel">
          <div class="draft-test-controls">
            <div class="test-input-wrap">
              <ctx-textarea label="Input" rows="2"
                .value=${this._testInput}
                @ctx-change=${(e: CustomEvent) => { this._testInput = e.detail }}
              ></ctx-textarea>
            </div>
            <ctx-button label="Test Draft" variant="secondary" size="sm"
              ?disabled=${!canTest || isRunning}
              title=${!canTest ? 'Select a model to test' : ''}
              @ctx-click=${this._runDraftTest}
            ></ctx-button>
          </div>

          ${dr ? html`
            <div class="draft-result">
              ${isRunning
                ? html`<span class="draft-result-running">● running…</span><div style="color:#d4d4d4;font-size:0.82rem;white-space:pre-wrap">${dr.tokens}</div>`
                : dr.error
                  ? html`<div class="draft-error">${dr.error}</div>`
                  : html`<ctx-token-heatmap .logprobs=${dr.logprobs} .output=${dr.tokens}></ctx-token-heatmap>`
              }
            </div>
            ${isDone && dr.metrics ? html`
              <div class="draft-metrics">
                <span>in: ${dr.metrics.tokens_in}</span>
                <span>out: ${dr.metrics.tokens_out}</span>
                <span>latency: ${dr.metrics.latency_ms}ms</span>
                ${dr.metrics.logprobAvailable ? html`<span>mean logprob: ${dr.metrics.mean_logprob!.toFixed(3)}</span>` : ''}
              </div>
            ` : ''}
          ` : ''}
        </div>
      ` : ''}
    `
  }
}
