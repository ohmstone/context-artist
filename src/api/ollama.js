export async function registerOllamaRoutes(fastify) {
  fastify.get('/api/ollama/models', async (_req, reply) => {
    try {
      const res = await fetch('http://localhost:11434/api/tags')
      if (!res.ok) return reply.status(502).send({ error: 'Ollama unavailable' })
      const data = await res.json()
      const names = (data.models ?? []).map(m => m.name)
      return reply.send(names)
    } catch {
      return reply.status(502).send({ error: 'Ollama unavailable' })
    }
  })
}
