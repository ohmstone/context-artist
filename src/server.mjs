import path from 'path'
import fs from 'fs/promises'
import * as esbuild from 'esbuild'
import Fastify from 'fastify'
import FastifyMultipart from '@fastify/multipart'
import FastifyWebsocket from '@fastify/websocket'
import FastifyStatic from '@fastify/static'
import cors from '@fastify/cors'
import { asyncExitHook, gracefulExit } from 'exit-hook'
import { fileURLToPath } from 'url'
import * as broker from './ws/broker.js'
import { handleMessage } from './ws/handlers.js'
import { registerObjectivesRoutes } from './api/objectives.js'
import { registerVersionsRoutes } from './api/versions.js'
import { registerTestsRoutes } from './api/tests.js'
import { registerTagsRoutes } from './api/tags.js'
import { registerRunsRoutes } from './api/runs.js'
import { registerOllamaRoutes } from './api/ollama.js'
import { registerFsRoutes } from './api/fs.js'
import { isDbReady } from './db/schema.js'
import { getStatus, openDb, setBroadcast, startPolling, stopPolling, setOllamaUrl } from './system/status.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

export async function start({ port = 0, db: dbPath = null, ollamaUrl = 'http://localhost:11434' } = {}) {
  if (ollamaUrl !== 'http://localhost:11434') setOllamaUrl(ollamaUrl)
  if (dbPath) openDb(dbPath)

  const fastify = Fastify()

  asyncExitHook(async signal => {
    console.log(`Exiting with signal: ${signal}`)
    stopPolling()
    await fastify.close()
  }, { wait: 1000 })

  await fastify.register(cors, {
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: false,
  })

  fastify.addHook('onRequest', async (req, reply) => {
    if (!req.url.endsWith('.ts')) return
    const filePath = path.join(__dirname, 'ui', req.url)
    const source = await fs.readFile(filePath, 'utf8')
    const { code } = await esbuild.transform(source, {
      loader: 'ts',
      tsconfigRaw: { compilerOptions: { experimentalDecorators: true, useDefineForClassFields: false } },
    })
    reply.type('application/javascript').send(code)
  })

  fastify.register(FastifyStatic, {
    root: path.join(__dirname, 'ui'),
  })

  fastify.register(FastifyStatic, {
    root: path.join(__dirname, '..', 'node_modules'),
    prefix: '/node_modules/',
    decorateReply: false,
  })

  fastify.register(FastifyMultipart)

  // Status + config routes (always available, no db required)
  fastify.get('/api/status', async (_req, reply) => {
    return reply.send(getStatus())
  })

  await registerFsRoutes(fastify)

  fastify.post('/api/config/db', async (req, reply) => {
    const { path: filePath } = req.body ?? {}
    if (!filePath || typeof filePath !== 'string') {
      return reply.status(400).send({ error: 'path is required' })
    }
    try {
      openDb(filePath)
      return reply.send(getStatus())
    } catch (err) {
      return reply.status(500).send({ error: err.message })
    }
  })

  // Middleware gating all data API routes on db readiness
  const requireDb = async (_req, reply) => {
    if (!isDbReady()) {
      return reply.status(503).send({ error: 'Database not configured' })
    }
  }

  await fastify.register(async (f) => {
    f.addHook('preHandler', requireDb)
    await registerObjectivesRoutes(f)
    await registerVersionsRoutes(f)
    await registerTestsRoutes(f)
    await registerTagsRoutes(f)
    await registerRunsRoutes(f)
    await registerOllamaRoutes(f)
  })

  fastify.register(FastifyWebsocket)
  fastify.register(async function (fastify) {
    fastify.get('/socket', { websocket: true }, (socket, _req) => {
      socket.on('message', message => {
        handleMessage(socket, message.toString())
      })
      socket.on('close', () => broker.drop(socket))
      socket.on('error', () => broker.drop(socket))
    })
  })

  // Wire up status broadcasts to the WS firehose once WS is ready
  setBroadcast(msg => broker.send(['firehose'], msg))

  await new Promise((resolve, reject) => {
    fastify.listen({ port, host: '0.0.0.0' }, (err, addr) => {
      if (err) return reject(err)
      resolve(addr)
    })
  })

  const boundPort = fastify.server.address().port
  startPolling()

  return boundPort
}

// Direct execution: parse CLI args and start
if (process.argv[1] === __filename) {
  const args = process.argv.slice(2)
  const get = (flag) => {
    const i = args.indexOf(flag)
    return i !== -1 ? args[i + 1] : null
  }

  const port = parseInt(get('--port') ?? '0', 10)
  const db = get('--db') ?? null
  const ollamaUrl = get('--ollama') ?? 'http://localhost:11434'

  start({ port, db, ollamaUrl }).then(boundPort => {
    console.log('Server running on port', boundPort)
    console.log('Webapp: http://localhost:' + boundPort)
  }).catch(err => {
    console.error('Failed to start:', err)
    gracefulExit(1)
  })
}
