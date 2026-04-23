import { LitElement, html, css, type PropertyValues } from 'lit'
import { customElement, state } from 'lit/decorators.js'
import { hostStyles } from '../shared/styles.ts'
import { appStore, type CurrentView } from '../state/app-store.ts'
import { objectiveStore, type Version } from '../state/objective-store.ts'
import { runStore } from '../state/run-store.ts'
import { send } from '../state/send-store.ts'
import '../components/ctx-tab-bar.ts'
import '../components/ctx-empty-state.ts'
import './ctx-editor-view.ts'
import './ctx-versions-view.ts'
import './ctx-runs-view.ts'
import './ctx-metrics-view.ts'
import './ctx-config-view.ts'

const TABS = [
  { id: 'editor',   label: 'Editor'   },
  { id: 'versions', label: 'Versions' },
  { id: 'runs',     label: 'Runs'     },
  { id: 'metrics',  label: 'Metrics'  },
  { id: 'config',   label: 'Config'   },
] as const

const VALID_VIEWS = new Set<string>(['editor', 'versions', 'runs', 'metrics', 'config'])

function isCurrentView(v: unknown): v is CurrentView {
  return typeof v === 'string' && VALID_VIEWS.has(v)
}

function isVersion(v: unknown): v is Version {
  return typeof v === 'object' && v !== null && 'id' in v && 'version' in v && 'objectiveSlug' in v
}

@customElement('ctx-objective-shell')
export class CtxObjectiveShell extends LitElement {
  @state() private _subscribedSlug: string | null = null

  static styles = [hostStyles, css`
    :host { display: flex; flex-direction: column; height: 100%; overflow: hidden; }
    .tabs { padding: 0 16px; flex-shrink: 0; }
    .view { flex: 1; overflow: hidden; display: flex; flex-direction: column; }
    .view > * { flex: 1; overflow-y: auto; padding: 16px; }
    ctx-editor-view, ctx-versions-view { overflow: hidden; padding: 0; }
  `]

  constructor() {
    super()
    appStore.connect(this, () => this.requestUpdate())
    objectiveStore.connect(this, () => this.requestUpdate())
    runStore.connect(this, () => this.requestUpdate())
  }

  private _updateDraftSubscription(slug: string | null) {
    if (slug === this._subscribedSlug) return
    if (this._subscribedSlug) {
      send({ type: 'unsub', channels: [`objective:${this._subscribedSlug}:draft`] })
    }
    if (slug) {
      send({ type: 'sub', channels: [`objective:${slug}:draft`] })
    }
    this._subscribedSlug = slug
  }

  updated(_changed: PropertyValues) {
    this._updateDraftSubscription(appStore.currentObjectiveSlug)
  }

  render() {
    const slug = appStore.currentObjectiveSlug
    const view = appStore.currentView
    const objective = slug ? objectiveStore.objectives.find(o => o.slug === slug) ?? null : null

    if (!slug || !objective) {
      return html`<ctx-empty-state message="Select an objective or create one"></ctx-empty-state>`
    }

    const versions = objectiveStore.versions.get(slug) ?? []
    const tests = objectiveStore.testCases.get(slug) ?? []
    const draft = objectiveStore.getDraft(slug)
    const runs = runStore.getRunsForObjective(slug)
    const draftRun = runStore.getDraftRun(slug)
    const availableModels = objectiveStore.availableModels

    return html`
      <div class="tabs">
        <ctx-tab-bar
          .tabs=${TABS}
          active=${view}
          @tab-change=${(e: CustomEvent) => { if (isCurrentView(e.detail)) appStore.setView(e.detail) }}
        ></ctx-tab-bar>
      </div>
      <div class="view">
        ${view === 'editor' ? html`
          <ctx-editor-view
            .draft=${draft}
            .availableModels=${availableModels}
            .draftRun=${draftRun}
            @draft-change=${(e: CustomEvent) => objectiveStore.setDraft(slug, e.detail)}
            @commit=${() => objectiveStore.commitDraft(slug)}
            @discard=${() => objectiveStore.discardDraft(slug)}
            @draft-test=${(e: CustomEvent) => send({ type: 'run', objective: slug, input: e.detail, draft: true })}
          ></ctx-editor-view>
        ` : ''}
        ${view === 'versions' ? html`
          <ctx-versions-view
            slug=${slug}
            .versions=${versions}
            .defaultVersionId=${objective.defaultVersionId}
            .availableModels=${availableModels}
            @set-default=${(e: CustomEvent) => objectiveStore.patchObjective(slug, { defaultVersionId: e.detail })}
            @fork=${(e: CustomEvent) => { if (isVersion(e.detail)) { objectiveStore.forkVersion(slug, e.detail); appStore.setView('editor') } }}
          ></ctx-versions-view>
        ` : ''}
        ${view === 'runs' ? html`
          <ctx-runs-view
            slug=${slug}
            .runs=${runs}
            .versions=${versions}
            .tests=${tests}
            .availableModels=${availableModels}
            @save-test=${(e: CustomEvent) => objectiveStore.saveTestCase({ ...e.detail, objectiveSlug: slug, isTest: true })}
            @delete-test=${(e: CustomEvent) => objectiveStore.deleteTestCase(slug, e.detail)}
            @run-test=${(e: CustomEvent) => send({ type: 'run', objective: slug, testCaseId: e.detail.testCaseId, versionId: e.detail.versionId })}
          ></ctx-runs-view>
        ` : ''}
        ${view === 'metrics' ? html`
          <ctx-metrics-view slug=${slug} .runs=${runs} .versions=${versions}></ctx-metrics-view>
        ` : ''}
        ${view === 'config' ? html`
          <ctx-config-view
            slug=${slug}
            .tags=${objective.tags ?? []}
            .allTags=${[...new Set(objectiveStore.objectives.flatMap(o => o.tags ?? []))].sort()}
            @tags-change=${(e: CustomEvent) => objectiveStore.patchObjective(slug, { tags: e.detail })}
          ></ctx-config-view>
        ` : ''}
      </div>
    `
  }
}
