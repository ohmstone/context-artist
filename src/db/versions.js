import { randomUUID } from 'crypto'
import { getDb } from './schema.js'
import { getObjective, upsertObjective } from './objectives.js'

function rowToVersion(row) {
  if (!row) return null
  return {
    id: row.id,
    objectiveSlug: row.objective_slug,
    version: row.version,
    label: row.label,
    model: row.model,
    systemBlocks: JSON.parse(row.system_blocks),
    seedChat: JSON.parse(row.seed_chat),
    think: row.think === 1,
    options: JSON.parse(row.options),
    committedAt: row.committed_at,
  }
}

export function getVersions(slug) {
  return getDb().prepare('SELECT * FROM versions WHERE objective_slug = ? ORDER BY version ASC').all(slug).map(rowToVersion)
}

export function getVersion(id) {
  return rowToVersion(getDb().prepare('SELECT * FROM versions WHERE id = ?').get(id))
}

export function createVersion(slug, draft) {
  const existing = getVersions(slug)
  const versionNumber = existing.length + 1
  const id = randomUUID()
  const now = new Date().toISOString()
  getDb().prepare(`
    INSERT INTO versions (id, objective_slug, version, label, model, system_blocks, seed_chat, think, options, committed_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    slug,
    versionNumber,
    draft.label ?? null,
    draft.model ?? '',
    JSON.stringify(draft.systemBlocks ?? []),
    JSON.stringify((draft.seedChat ?? []).map(t => ({ role: t.role, blocks: t.blocks ?? [] }))),
    draft.think ? 1 : 0,
    JSON.stringify({
      temperature: draft.options?.temperature ?? null,
      top_k: draft.options?.top_k ?? null,
      top_p: draft.options?.top_p ?? null,
      min_p: draft.options?.min_p ?? null,
    }),
    now
  )
  const v = getVersion(id)
  const obj = getObjective(slug)
  if (obj) upsertObjective({ ...obj, defaultVersionId: id })
  return v
}
