import type { ReactiveControllerHost } from 'lit'
import { StoreController } from './store-controller.ts'

export interface RunMetrics {
  tokens_in: number
  tokens_out: number
  mean_logprob: number | null
  latency_ms: number
  logprobAvailable: boolean
  coldStart: boolean
}

export interface RunContext {
  system: string
  seedChat: { role: string; content: string }[]
  userInput: string
}

export interface LogprobToken {
  token: string
  logprob: number
}

export interface RunEntry {
  run_id: string
  objective: string
  versionId: string | null
  testCaseId: string | null
  input: string
  context: RunContext | null
  tokens: string
  done: boolean
  metrics: RunMetrics | null
  logprobs: LogprobToken[] | null
  error: string | null
  draft: boolean
}

type RunStartEvent = {
  type: 'run.start'
  run_id: string
  objective: string
  versionId?: string | null
  testCaseId?: string | null
  input?: string
  context?: RunContext | null
  draft?: boolean
}

type RunTokenEvent = {
  type: 'run.token'
  run_id: string
  delta: string
  draft?: boolean
}

type RunDoneEvent = {
  type: 'run.done'
  run_id: string
  testCaseId?: string | null
  metrics: RunMetrics
  logprobs?: LogprobToken[] | null
  draft?: boolean
}

type RunErrorEvent = {
  type: 'error'
  run_id: string
  message: string
  draft?: boolean
}

export type RunEvent = RunStartEvent | RunTokenEvent | RunDoneEvent | RunErrorEvent

export function isRunEvent(v: unknown): v is RunEvent {
  if (typeof v !== 'object' || v === null) return false
  const t = (v as Record<string, unknown>).type
  return t === 'run.start' || t === 'run.token' || t === 'run.done' || t === 'error'
}

class RunStore extends EventTarget {
  activeRuns: RunEntry[] = []
  testRuns: Map<string, RunEntry[]> = new Map()
  // Latest draft test run per objective slug — not added to activeRuns
  draftRuns: Map<string, RunEntry> = new Map()

  handleEvent(event: RunEvent) {
    const draft = !!event.draft

    switch (event.type) {
      case 'run.start': {
        const entry: RunEntry = {
          run_id: event.run_id,
          objective: event.objective,
          versionId: event.versionId ?? null,
          testCaseId: event.testCaseId ?? null,
          input: event.input ?? '',
          context: event.context ?? null,
          tokens: '',
          done: false,
          metrics: null,
          logprobs: null,
          error: null,
          draft,
        }
        if (draft) {
          this.draftRuns.set(entry.objective, entry)
        } else {
          this.activeRuns = [entry, ...this.activeRuns]
        }
        this.dispatch()
        break
      }
      case 'run.token': {
        const { run_id, delta } = event
        if (draft) {
          // Find the draft run this token belongs to by run_id
          for (const [slug, dr] of this.draftRuns) {
            if (dr.run_id === run_id) {
              this.draftRuns.set(slug, { ...dr, tokens: dr.tokens + delta })
              break
            }
          }
        } else {
          this.activeRuns = this.activeRuns.map(r =>
            r.run_id === run_id ? { ...r, tokens: r.tokens + delta } : r
          )
        }
        this.dispatch()
        break
      }
      case 'run.done': {
        const { run_id, metrics } = event
        const testCaseId = event.testCaseId ?? null
        const logprobs = event.logprobs ?? null
        if (draft) {
          for (const [slug, dr] of this.draftRuns) {
            if (dr.run_id === run_id) {
              this.draftRuns.set(slug, { ...dr, done: true, metrics, logprobs })
              break
            }
          }
        } else {
          this.activeRuns = this.activeRuns.map(r => {
            if (r.run_id !== run_id) return r
            const updated = { ...r, done: true, metrics, logprobs }
            if (testCaseId) {
              const list = this.testRuns.get(testCaseId) ?? []
              this.testRuns.set(testCaseId, [...list, updated])
            }
            return updated
          })
        }
        this.dispatch()
        break
      }
      case 'error': {
        const { run_id, message } = event
        if (!run_id) break
        let found = false
        for (const [slug, dr] of this.draftRuns) {
          if (dr.run_id === run_id) {
            this.draftRuns.set(slug, { ...dr, done: true, error: message })
            found = true
            break
          }
        }
        if (!found) {
          this.activeRuns = this.activeRuns.map(r =>
            r.run_id === run_id ? { ...r, done: true, error: message } : r
          )
        }
        this.dispatch()
        break
      }
    }
  }

  getRunsForObjective(slug: string): RunEntry[] {
    return this.activeRuns.filter(r => r.objective === slug)
  }

  getTestRuns(testCaseId: string): RunEntry[] {
    return this.testRuns.get(testCaseId) ?? []
  }

  getDraftRun(slug: string): RunEntry | null {
    return this.draftRuns.get(slug) ?? null
  }

  connect(host: ReactiveControllerHost, cb: () => void) {
    new StoreController(host, this, cb)
  }

  private dispatch() {
    this.dispatchEvent(new Event('change'))
  }
}

export const runStore = new RunStore()
