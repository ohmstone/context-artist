import { getObjective } from '../db/objectives.js'
import { getTestCases, upsertTestCase, deleteTestCase } from '../db/test-cases.js'

export async function registerTestsRoutes(fastify) {
  fastify.get('/api/objectives/:slug/tests', async (req, reply) => {
    const { slug } = req.params
    if (!getObjective(slug)) return reply.status(404).send({ error: 'Not found' })
    return reply.send(getTestCases(slug))
  })

  fastify.post('/api/objectives/:slug/tests', async (req, reply) => {
    const { slug } = req.params
    if (!getObjective(slug)) return reply.status(404).send({ error: 'Not found' })
    const tc = upsertTestCase({ ...req.body, objectiveSlug: slug })
    return reply.status(201).send(tc)
  })

  fastify.patch('/api/objectives/:slug/tests/:id', async (req, reply) => {
    const { slug, id } = req.params
    const existing = getTestCases(slug).find(tc => tc.id === id)
    if (!existing) return reply.status(404).send({ error: 'Not found' })
    const tc = upsertTestCase({ ...existing, ...req.body, id, objectiveSlug: slug })
    return reply.send(tc)
  })

  fastify.delete('/api/objectives/:slug/tests/:id', async (req, reply) => {
    deleteTestCase(req.params.id)
    return reply.status(204).send()
  })
}
