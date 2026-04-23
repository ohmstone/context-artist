import { getObjective } from '../db/objectives.js'
import { getVersions, createVersion } from '../db/versions.js'

export async function registerVersionsRoutes(fastify) {
  fastify.get('/api/objectives/:slug/versions', async (req, reply) => {
    const { slug } = req.params
    if (!getObjective(slug)) return reply.status(404).send({ error: 'Not found' })
    return reply.send(getVersions(slug))
  })

  fastify.post('/api/objectives/:slug/versions', async (req, reply) => {
    const { slug } = req.params
    if (!getObjective(slug)) return reply.status(404).send({ error: 'Not found' })
    const version = createVersion(slug, req.body)
    return reply.status(201).send(version)
  })
}
