import { getDb } from './schema.js'

function rowToDraft(row) {
  if (!row) return null
  return {
    model: row.model ?? null,
    systemBlocks: JSON.parse(row.system_blocks),
    seedChat: JSON.parse(row.seed_chat),
    think: row.think === 1,
    options: JSON.parse(row.options),
  }
}

export function getDraft(slug) {
  return rowToDraft(getDb().prepare('SELECT * FROM drafts WHERE objective_slug = ?').get(slug))
}

export function setDraft(slug, draft) {
  getDb().prepare(`
    INSERT INTO drafts (objective_slug, model, system_blocks, seed_chat, think, options)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(objective_slug) DO UPDATE SET
      model = excluded.model,
      system_blocks = excluded.system_blocks,
      seed_chat = excluded.seed_chat,
      think = excluded.think,
      options = excluded.options
  `).run(
    slug,
    draft.model ?? null,
    JSON.stringify(draft.systemBlocks ?? []),
    JSON.stringify(draft.seedChat ?? []),
    draft.think ? 1 : 0,
    JSON.stringify(draft.options ?? {})
  )
  return getDraft(slug)
}

export function deleteDraft(slug) {
  getDb().prepare('DELETE FROM drafts WHERE objective_slug = ?').run(slug)
}
