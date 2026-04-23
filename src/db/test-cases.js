import { randomUUID } from 'crypto'
import { getDb } from './schema.js'

function rowToTC(row) {
  if (!row) return null
  return {
    id: row.id,
    objectiveSlug: row.objective_slug,
    name: row.name,
    inputBlocks: JSON.parse(row.input_blocks),
  }
}

export function getTestCases(slug) {
  return getDb().prepare('SELECT * FROM test_cases WHERE objective_slug = ?').all(slug).map(rowToTC)
}

export function getTestCase(id) {
  return rowToTC(getDb().prepare('SELECT * FROM test_cases WHERE id = ?').get(id))
}

export function upsertTestCase(tc) {
  if (!tc.id) tc = { ...tc, id: randomUUID() }
  getDb().prepare(`
    INSERT INTO test_cases (id, objective_slug, name, input_blocks)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      input_blocks = excluded.input_blocks
  `).run(
    tc.id,
    tc.objectiveSlug,
    tc.name,
    JSON.stringify(tc.inputBlocks ?? [])
  )
  return rowToTC(getDb().prepare('SELECT * FROM test_cases WHERE id = ?').get(tc.id))
}

export function deleteTestCase(id) {
  getDb().prepare('DELETE FROM test_cases WHERE id = ?').run(id)
}
