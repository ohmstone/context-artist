import type { ReactiveControllerHost } from 'lit'
import { StoreController } from './store-controller.ts'
import type { JsonObject, JsonArray } from '../shared/json.ts'

export type TextBlock = { type: 'text'; content: string }
export type DataBlock = { type: 'data'; content: JsonObject | JsonArray }
export type Block = TextBlock | DataBlock

export interface Objective {
  slug: string
  name: string
  defaultVersionId: string | null
  tags: string[]
  createdAt: string
}

export interface Version {
  id: string
  objectiveSlug: string
  version: number
  label: string | null
  model: string
  systemBlocks: Block[]
  seedChat: { role: 'user' | 'assistant'; blocks: Block[] }[]
  think: boolean
  options: { temperature: number | null; top_k: number | null; top_p: number | null; min_p: number | null }
  committedAt: string
}

export interface TestCase {
  id: string
  objectiveSlug: string
  name: string
  inputBlocks: Block[]
  isTest: boolean
}

export interface DraftTemplate {
  model: string | null
  systemBlocks: Block[]
  seedChat: { role: 'user' | 'assistant'; blocks: Block[] }[]
  think: boolean
  options: { temperature: number | null; top_k: number | null; top_p: number | null; min_p: number | null }
  label: string | null
}

function emptyDraft(): DraftTemplate {
  return {
    model: null,
    systemBlocks: [],
    seedChat: [],
    think: false,
    options: { temperature: null, top_k: null, top_p: null, min_p: null },
    label: null,
  }
}

class ObjectiveStore extends EventTarget {
  objectives: Objective[] = []
  versions: Map<string, Version[]> = new Map()
  testCases: Map<string, TestCase[]> = new Map()
  drafts: Map<string, DraftTemplate> = new Map()
  availableModels: string[] = []
  modelsLoading = false

  private _draftTimers: Map<string, ReturnType<typeof setTimeout>> = new Map()

  async load(): Promise<void> {
    const raw = await fetch('/api/objectives').then(r => r.json())
    this.objectives = Array.isArray(raw) ? raw : []
    await Promise.all(
      this.objectives.map(async (o) => {
        const [versions, tests, draft] = await Promise.all([
          fetch(`/api/objectives/${o.slug}/versions`).then(r => r.json()),
          fetch(`/api/objectives/${o.slug}/tests`).then(r => r.json()),
          fetch(`/api/objectives/${o.slug}/draft`).then(r => r.json()),
        ])
        this.versions.set(o.slug, versions)
        this.testCases.set(o.slug, tests)
        if (draft) this.drafts.set(o.slug, draft)
      })
    )
    this.dispatch()
    this.fetchModels()
  }

  async fetchModels(): Promise<void> {
    this.modelsLoading = true
    this.dispatch()
    try {
      const models = await fetch('/api/ollama/models').then(r => r.json())
      this.availableModels = Array.isArray(models) ? models : []
    } catch {
      this.availableModels = []
    }
    this.modelsLoading = false
    this.dispatch()
  }

  async saveObjective(data: { name: string }): Promise<Objective> {
    const obj = await fetch('/api/objectives', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(data),
    }).then(r => r.json())
    this.objectives = [...this.objectives, obj]
    this.versions.set(obj.slug, [])
    this.testCases.set(obj.slug, [])
    this.dispatch()
    return obj
  }

  async patchObjective(slug: string, patch: { tags?: string[]; defaultVersionId?: string }): Promise<void> {
    const obj = await fetch(`/api/objectives/${slug}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(patch),
    }).then(r => r.json())
    const idx = this.objectives.findIndex(o => o.slug === slug)
    if (idx >= 0) this.objectives = this.objectives.map((o, i) => i === idx ? obj : o)
    this.dispatch()
  }

  async commitDraft(slug: string): Promise<Version> {
    const draft = this.getDraft(slug)
    const version = await fetch(`/api/objectives/${slug}/versions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(draft),
    }).then(r => r.json())
    const existing = this.versions.get(slug) ?? []
    this.versions.set(slug, [...existing, version])
    const obj = this.objectives.find(o => o.slug === slug)
    if (obj) {
      const updated = { ...obj, defaultVersionId: version.id }
      this.objectives = this.objectives.map(o => o.slug === slug ? updated : o)
    }
    await fetch(`/api/objectives/${slug}/draft`, { method: 'DELETE' })
    this.drafts.delete(slug)
    this.dispatch()
    return version
  }

  async saveTestCase(tc: Omit<TestCase, 'id'> & { id?: string }): Promise<TestCase> {
    const slug = tc.objectiveSlug
    let saved: TestCase
    if (tc.id) {
      saved = await fetch(`/api/objectives/${slug}/tests/${tc.id}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(tc),
      }).then(r => r.json())
      const list = this.testCases.get(slug) ?? []
      this.testCases.set(slug, list.map(t => t.id === saved.id ? saved : t))
    } else {
      saved = await fetch(`/api/objectives/${slug}/tests`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(tc),
      }).then(r => r.json())
      const list = this.testCases.get(slug) ?? []
      this.testCases.set(slug, [...list, saved])
    }
    this.dispatch()
    return saved
  }

  async deleteTestCase(slug: string, id: string): Promise<void> {
    await fetch(`/api/objectives/${slug}/tests/${id}`, { method: 'DELETE' })
    const list = this.testCases.get(slug) ?? []
    this.testCases.set(slug, list.filter(t => t.id !== id))
    this.dispatch()
  }

  getDraft(slug: string): DraftTemplate {
    if (!this.drafts.has(slug)) {
      this.drafts.set(slug, emptyDraft())
    }
    return this.drafts.get(slug)!
  }

  setDraft(slug: string, patch: Partial<DraftTemplate>): void {
    const current = this.getDraft(slug)
    const next = { ...current, ...patch }
    this.drafts.set(slug, next)
    this.dispatch()
    this._scheduleDraftPersist(slug, next)
  }

  private _scheduleDraftPersist(slug: string, draft: DraftTemplate) {
    const existing = this._draftTimers.get(slug)
    if (existing) clearTimeout(existing)
    const timer = setTimeout(() => {
      this._draftTimers.delete(slug)
      fetch(`/api/objectives/${slug}/draft`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(draft),
      }).catch(e => console.error('draft persist failed', e))
    }, 500)
    this._draftTimers.set(slug, timer)
  }

  forkVersion(slug: string, version: Version): DraftTemplate {
    const draft: DraftTemplate = {
      model: version.model ?? null,
      systemBlocks: [...version.systemBlocks],
      seedChat: version.seedChat.map(t => ({ role: t.role, blocks: [...t.blocks] })),
      think: version.think,
      options: { ...version.options },
      label: null,
    }
    this.drafts.set(slug, draft)
    this._scheduleDraftPersist(slug, draft)
    this.dispatch()
    return draft
  }

  async refreshDraft(slug: string): Promise<void> {
    const draft = await fetch(`/api/objectives/${slug}/draft`).then(r => r.json())
    if (draft) {
      this.drafts.set(slug, draft)
    } else {
      this.drafts.delete(slug)
    }
    this.dispatch()
  }

  async discardDraft(slug: string): Promise<void> {
    const existing = this._draftTimers.get(slug)
    if (existing) { clearTimeout(existing); this._draftTimers.delete(slug) }
    await fetch(`/api/objectives/${slug}/draft`, { method: 'DELETE' })
    this.drafts.delete(slug)
    this.dispatch()
  }

  connect(host: ReactiveControllerHost, cb: () => void) {
    new StoreController(host, this, cb)
  }

  private dispatch() {
    this.dispatchEvent(new Event('change'))
  }
}

export const objectiveStore = new ObjectiveStore()
