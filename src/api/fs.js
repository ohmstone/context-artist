import path from 'path'
import fs from 'fs/promises'

const isWindows = process.platform === 'win32'

async function getWindowsRoots() {
  const drives = []
  for (let c = 65; c <= 90; c++) {
    const drive = String.fromCharCode(c) + ':\\'
    try { await fs.access(drive); drives.push({ name: drive, path: drive }) } catch {}
  }
  return drives
}

export async function registerFsRoutes(fastify) {
  fastify.get('/api/fs/roots', async (_req, reply) => {
    if (isWindows) {
      return reply.send({ roots: await getWindowsRoots() })
    }
    return reply.send({ roots: [{ name: '/', path: '/' }] })
  })

  fastify.get('/api/fs/list', async (req, reply) => {
    const { dir } = req.query
    if (!dir || typeof dir !== 'string') {
      return reply.status(400).send({ error: 'dir is required' })
    }
    const resolved = path.resolve(dir)
    const parsed = path.parse(resolved)
    const parent = resolved === parsed.root ? null : path.dirname(resolved)
    try {
      const raw = await fs.readdir(resolved, { withFileTypes: true })
      const entries = raw
        .filter(e => e.isDirectory() || e.name.endsWith('.db'))
        .map(e => ({ name: e.name, isDir: e.isDirectory(), path: path.join(resolved, e.name) }))
        .sort((a, b) => {
          if (a.isDir !== b.isDir) return a.isDir ? -1 : 1
          return a.name.localeCompare(b.name)
        })
      return reply.send({ dir: resolved, parent, sep: path.sep, entries })
    } catch (err) {
      return reply.status(400).send({ error: err.message })
    }
  })
}
