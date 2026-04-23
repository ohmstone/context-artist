import { getObjectives } from '../db/objectives.js'

export async function registerTagsRoutes(fastify) {
  fastify.get('/api/tags', async (_req, reply) => {
    const all = getObjectives()
    const tags = [...new Set(all.flatMap(o => o.tags ?? []))].sort()
    return reply.send(tags)
  })

  fastify.get('/api/tags/:tag/objectives', async (req, reply) => {
    const { tag } = req.params
    const matching = getObjectives().filter(o => (o.tags ?? []).includes(tag))
    return reply.send(matching)
  })
}
