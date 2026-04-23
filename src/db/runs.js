import { randomUUID } from 'crypto'
import { getDb } from './schema.js'

function rowToRun(row) {
  if (!row) return null
  return {
    id: row.id,
    objectiveSlug: row.objective_slug,
    versionId: row.version_id,
    testCaseId: row.test_case_id ?? null,
    callerId: row.caller_id,
    input: row.input,
    output: row.output,
    tokensIn: row.tokens_in,
    tokensOut: row.tokens_out,
    logprobs: row.logprobs ? JSON.parse(row.logprobs) : null,
    thinkContent: row.think_content,
    thinkTokens: row.think_tokens,
    latencyMs: row.latency_ms,
    createdAt: row.created_at,
  }
}

export function insertRun({ id, objectiveSlug, versionId, testCaseId, callerId, input, output, tokensIn, tokensOut, logprobs, thinkContent, thinkTokens, latencyMs }) {
  const runId = id ?? randomUUID()
  getDb().prepare(`
    INSERT INTO runs (id, objective_slug, version_id, test_case_id, caller_id, input, output, tokens_in, tokens_out, logprobs, think_content, think_tokens, latency_ms, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    runId,
    objectiveSlug,
    versionId ?? null,
    testCaseId ?? null,
    callerId ?? null,
    input ?? null,
    output ?? null,
    tokensIn ?? null,
    tokensOut ?? null,
    logprobs ? JSON.stringify(logprobs) : null,
    thinkContent ?? null,
    thinkTokens ?? null,
    latencyMs ?? null,
    new Date().toISOString()
  )
  return rowToRun(getDb().prepare('SELECT * FROM runs WHERE id = ?').get(runId))
}

export function getRunsByObjective(slug, limit = 20) {
  return getDb().prepare('SELECT * FROM runs WHERE objective_slug = ? ORDER BY created_at DESC LIMIT ?').all(slug, limit).map(rowToRun)
}

export function getRunsByVersion(versionId, limit = 20) {
  return getDb().prepare('SELECT * FROM runs WHERE version_id = ? ORDER BY created_at DESC LIMIT ?').all(versionId, limit).map(rowToRun)
}
