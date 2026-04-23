import { getObjectives, getObjective, upsertObjective } from '../db/objectives.js'
import { getDraft, setDraft, deleteDraft } from '../db/drafts.js'

export async function registerObjectivesRoutes(fastify) {
  fastify.get('/api/objectives', async (_req, reply) => {
    return reply.send(getObjectives())
  })

  fastify.post('/api/objectives', async (req, reply) => {
    const body = req.body
    const slug = body.slug ?? body.name.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
    const obj = {
      slug,
      name: body.name ?? slug,
      defaultVersionId: null,
      tags: body.tags ?? [],
      createdAt: new Date().toISOString(),
    }
    if (getObjective(slug)) {
      return reply.status(409).send({ error: 'Objective already exists' })
    }
    upsertObjective(obj)
    return reply.status(201).send(obj)
  })

  fastify.patch('/api/objectives/:slug', async (req, reply) => {
    const { slug } = req.params
    const obj = getObjective(slug)
    if (!obj) return reply.status(404).send({ error: 'Not found' })
    const { tags, defaultVersionId } = req.body ?? {}
    if (tags !== undefined) obj.tags = tags
    if (defaultVersionId !== undefined) obj.defaultVersionId = defaultVersionId
    upsertObjective(obj)
    return reply.send(obj)
  })

  // --- draft endpoints ---

  fastify.get('/api/objectives/:slug/draft', async (req, reply) => {
    const { slug } = req.params
    if (!getObjective(slug)) return reply.status(404).send({ error: 'Not found' })
    return reply.send(getDraft(slug))
  })

  fastify.patch('/api/objectives/:slug/draft', async (req, reply) => {
    const { slug } = req.params
    if (!getObjective(slug)) return reply.status(404).send({ error: 'Not found' })
    const draft = setDraft(slug, req.body)
    return reply.send(draft)
  })

  fastify.delete('/api/objectives/:slug/draft', async (req, reply) => {
    const { slug } = req.params
    if (!getObjective(slug)) return reply.status(404).send({ error: 'Not found' })
    deleteDraft(slug)
    return reply.status(204).send()
  })
}
