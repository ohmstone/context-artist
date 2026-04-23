import './system/ctx-app.ts'
import { createConnection } from './system/connection.ts'
import { setSend } from './state/send-store.ts'

const conn = createConnection()

setSend((msg: unknown) => conn.send(msg))

window.addEventListener('unload', () => conn.close())
