import { getDb } from './schema.js'

function rowToObj(row) {
  if (!row) return null
  return {
    slug: row.slug,
    name: row.name,
    defaultVersionId: row.default_version_id,
    tags: JSON.parse(row.tags),
    createdAt: row.created_at,
  }
}

export function getObjectives() {
  return getDb().prepare('SELECT * FROM objectives ORDER BY created_at ASC').all().map(rowToObj)
}

export function getObjective(slug) {
  return rowToObj(getDb().prepare('SELECT * FROM objectives WHERE slug = ?').get(slug))
}

export function upsertObjective(obj) {
  getDb().prepare(`
    INSERT INTO objectives (slug, name, default_version_id, tags, created_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(slug) DO UPDATE SET
      name = excluded.name,
      default_version_id = excluded.default_version_id,
      tags = excluded.tags
  `).run(
    obj.slug,
    obj.name,
    obj.defaultVersionId ?? null,
    JSON.stringify(obj.tags ?? []),
    obj.createdAt ?? new Date().toISOString()
  )
  return obj
}
