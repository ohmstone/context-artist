import { getObjective } from '../db/objectives.js'
import { getVersions } from '../db/versions.js'
import { getRunsByObjective, getRunsByVersion } from '../db/runs.js'

export async function registerRunsRoutes(fastify) {
  fastify.get('/api/objectives/:slug/runs', async (req, reply) => {
    const { slug } = req.params
    if (!getObjective(slug)) return reply.status(404).send({ error: 'Not found' })
    return reply.send(getRunsByObjective(slug))
  })

  fastify.get('/api/objectives/:slug/versions/:v/runs', async (req, reply) => {
    const { slug, v } = req.params
    if (!getObjective(slug)) return reply.status(404).send({ error: 'Not found' })
    const versions = getVersions(slug)
    const version = versions.find(ver => String(ver.version) === String(v))
    if (!version) return reply.status(404).send({ error: 'Version not found' })
    return reply.send(getRunsByVersion(version.id))
  })
}
