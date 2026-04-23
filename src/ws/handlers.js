import { randomUUID } from 'crypto'
import { getStatus } from '../system/status.js'
import { getObjective } from '../db/objectives.js'
import { getVersion, getVersions } from '../db/versions.js'
import { getTestCase } from '../db/test-cases.js'
import { getDraft } from '../db/drafts.js'
import { insertRun } from '../db/runs.js'
import * as broker from './broker.js'
import { runStream } from '../ollama/client.js'

// Sequential run queue — one run at a time to avoid overwhelming Ollama.
const _queue = []
let _running = false

function enqueue(fn) {
  return new Promise((resolve, reject) => {
    _queue.push({ fn, resolve, reject })
    if (!_running) _drain()
  })
}

function _drain() {
  if (_queue.length === 0) { _running = false; return }
  _running = true
  const { fn, resolve, reject } = _queue.shift()
  fn().then(resolve, reject).finally(_drain)
}

export function handleMessage(socket, raw) {
  let msg
  try { msg = JSON.parse(raw) } catch { return }

  switch (msg.type) {
    case 'sub':
      broker.sub(socket, msg.channels ?? [])
      break
    case 'unsub':
      broker.unsub(socket, msg.channels ?? [])
      break
    case 'run': {
      const { db, ollama } = getStatus()
      if (!db) { err(socket, 'Database not configured'); break }
      if (!ollama) { err(socket, 'Ollama unavailable'); break }
      enqueue(() => handleRun(socket, msg)).catch(err => {
        console.error('run error', err)
      })
      break
    }
    default:
      console.warn('unknown message type', msg.type)
  }
}

function err(socket, message) {
  socket.send(JSON.stringify({ type: 'error', run_id: null, message, channels: ['firehose'] }))
}

function assembleBlocks(blocks) {
  return (blocks ?? []).map(block => {
    if (block.type === 'text') return block.content
    if (block.type === 'data') return JSON.stringify(block.content)
    return ''
  }).join('\n')
}

async function handleRun(socket, msg) {
  const { objective: slug, input: rawInput = '', caller_id, versionId, testCaseId, draft: isDraft = false } = msg

  const objective = getObjective(slug)
  if (!objective) return err(socket, `Unknown objective: ${slug}`)

  let version = null
  let systemBlocks, seedChatBlocks, think, options, model

  if (isDraft) {
    const draft = getDraft(slug)
    if (!draft) return err(socket, `No draft for objective "${slug}"`)
    if (!draft.model) return err(socket, 'Draft has no model selected')
    systemBlocks = draft.systemBlocks
    seedChatBlocks = draft.seedChat
    think = draft.think
    options = draft.options
    model = draft.model
  } else {
    if (versionId) {
      version = getVersion(versionId)
      if (!version) return err(socket, `Unknown version: ${versionId}`)
    } else {
      const versions = getVersions(slug)
      version = versions.length > 0 ? versions[versions.length - 1] : null
    }
    if (!version) return err(socket, `No committed version for objective "${slug}". Commit a version first.`)
    systemBlocks = version.systemBlocks
    seedChatBlocks = version.seedChat
    think = version.think
    options = version.options
    model = version.model
  }

  const systemPrompt = assembleBlocks(systemBlocks)
  const seedChat = (seedChatBlocks ?? []).map(turn => ({
    role: turn.role,
    content: assembleBlocks(turn.blocks),
  }))

  let userInput = rawInput
  if (testCaseId) {
    const tc = getTestCase(testCaseId)
    if (!tc) return err(socket, `Unknown test case: ${testCaseId}`)
    userInput = assembleBlocks(tc.inputBlocks)
  }

  const obj = { slug, systemPrompt, seedChat }
  const run_id = randomUUID()

  let channels
  if (isDraft) {
    channels = [`run:${run_id}`, `objective:${slug}:draft`]
  } else {
    const tagChannels = (objective.tags ?? []).map(t => `tag:${t}`)
    channels = ['firehose', `run:${run_id}`, `objective:${slug}`, ...tagChannels]
  }

  broker.sub(socket, [`run:${run_id}`])

  broker.send(channels, {
    type: 'run.start',
    run_id,
    objective: slug,
    versionId: version?.id ?? null,
    testCaseId: testCaseId ?? null,
    input: userInput,
    context: { system: systemPrompt, seedChat, userInput },
    model,
    draft: isDraft,
    channels,
  })

  try {
    const onToken = ({ delta }) => {
      broker.send(channels, { type: 'run.token', run_id, delta, draft: isDraft, channels })
    }

    const result = await runStream(
      obj,
      userInput,
      model,
      onToken,
      { think: think ?? false, options: options ?? {} }
    )

    broker.send(channels, {
      type: 'run.done',
      run_id,
      output: result.output,
      logprobs: result.logprobs ?? null,
      testCaseId: testCaseId ?? null,
      metrics: result.metrics,
      draft: isDraft,
      channels,
    })

    if (!isDraft) {
      try {
        insertRun({
          id: run_id,
          objectiveSlug: slug,
          versionId: version?.id ?? null,
          testCaseId: testCaseId ?? null,
          callerId: caller_id ?? null,
          input: userInput,
          output: result.output,
          tokensIn: result.metrics.tokens_in,
          tokensOut: result.metrics.tokens_out,
          logprobs: result.logprobs,
          latencyMs: result.metrics.latency_ms,
        })
      } catch (insertErr) {
        console.error('insertRun failed:', insertErr)
      }
    }
  } catch (err_) {
    broker.send(channels, { type: 'error', run_id, message: err_.message, channels })
  }
}
