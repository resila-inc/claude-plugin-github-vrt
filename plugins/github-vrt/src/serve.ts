import { randomBytes } from 'node:crypto'
import { chmodSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { connect, type ListenOptions } from 'node:net'
import { basename, join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { listRuns } from './list-runs.ts'
import { type Announcement, socketPath, VERSION } from './open.ts'
import { renderPage } from './page.ts'
import { REPORT_FILE, RUN_ID, stateDir } from './run.ts'

const PORTS = [47831, 47832, 47833, 47834, 47835]
const STALE_CHECKS = 3
const STALE_INTERVAL_MS = 50
const OPENING_MS = 10 * 1000
const RECONNECT_MS = 1000
const SETTLE_MS = Number(process.env.GITHUB_VRT_SETTLE_MS) || 2 * RECONNECT_MS
const HEARTBEAT_MS = 25 * 1000
const MAX_STREAMS = 4
const IDLE_MS = Number(process.env.GITHUB_VRT_IDLE_MS) || 30 * 60 * 1000
const HOSTS = ['claude-vrt.localhost', 'localhost', '127.0.0.1', '[::1]']

const COMMON_HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Resource-Policy': 'same-origin',
}

const REPORT_CSP =
  "sandbox allow-scripts; default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; frame-ancestors 'self'"

const pageCsp = (nonce: string) =>
  `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; frame-src 'self'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`

const send = (response: ServerResponse, status: number, headers: Record<string, string> = {}, body?: string | Buffer) => {
  response.writeHead(status, { ...COMMON_HEADERS, ...headers })
  response.end(body)
}

const sendHtml = (response: ServerResponse, status: number, render: (nonce: string) => string) => {
  const nonce = randomBytes(16).toString('base64')
  const headers = { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': pageCsp(nonce) }
  send(response, status, headers, render(nonce))
}

const sendJson = (response: ServerResponse, value: object) =>
  send(response, 200, { 'Content-Type': 'application/json' }, JSON.stringify(value))

const readReport = (dir: string) => {
  try {
    return readFileSync(join(dir, REPORT_FILE))
  } catch {
    return undefined
  }
}

const readBody = async (request: IncomingMessage) => {
  const chunks: Buffer[] = []
  for await (const chunk of request) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks).toString()
}

const runEvent = (id: string) => `event: run\ndata: ${id}\n\n`

/** 画面の配信（TCP）と制御（Unix ソケット）の要求を処理する。 */
class Viewer {
  private readonly streams = new Set<ServerResponse>()
  private readonly undelivered = new Set<string>()
  private readonly port: number
  private readonly stop: () => void
  private settled = sleep(SETTLE_MS)
  private openingUntil = 0
  private idle: NodeJS.Timeout | undefined

  constructor(port: number, stop: () => void) {
    this.port = port
    this.stop = stop
    this.touch()
    setInterval(() => this.streams.forEach((stream) => stream.write(':\n\n')), HEARTBEAT_MS)
  }

  handlePublic(request: IncomingMessage, response: ServerResponse) {
    this.touch()
    if (!this.isTrusted(request)) return send(response, 403)
    if (request.method !== 'GET') return send(response, 405, { Allow: 'GET' })
    if (!request.url?.startsWith('/')) return send(response, 404)
    const { pathname } = new URL(`http://localhost${request.url}`)
    if (pathname === '/events') return this.subscribe(response)
    if (pathname === '/') return this.showLatest(response)
    const [, id, report] = /^\/runs\/([^/]+)(\/report)?$/.exec(pathname) ?? []
    if (!id) return send(response, 404)
    return report ? this.showReport(id, response) : this.showRun(id, response)
  }

  async handleControl(request: IncomingMessage, response: ServerResponse) {
    this.touch()
    const route = `${request.method} ${request.url}`
    if (route === 'GET /status') return sendJson(response, { version: VERSION, port: this.port })
    if (route === 'POST /shutdown') {
      response.on('finish', this.stop)
      return send(response, 204)
    }
    if (route === 'POST /launch-failed') {
      this.openingUntil = 0
      return send(response, 204)
    }
    if (route !== 'POST /announce') return send(response, 404)
    const { id } = JSON.parse(await readBody(request)) as { id?: unknown }
    if (typeof id !== 'string' || !RUN_ID.test(id)) return send(response, 400)
    return sendJson(response, await this.announce(id))
  }

  /** ほかの Web サイトからの要求を拒む。リンクをたどって画面を開くことだけは許す。 */
  private isTrusted({ headers }: IncomingMessage) {
    if (!HOSTS.some((host) => headers.host === `${host}:${this.port}`)) return false
    const site = headers['sec-fetch-site']
    return site === undefined || site === 'same-origin' || site === 'none' || headers['sec-fetch-dest'] === 'document'
  }

  private async announce(id: string): Promise<Announcement> {
    if (this.streams.size === 0) await this.settled
    if (this.streams.size > 0) {
      this.streams.forEach((stream) => stream.write(runEvent(id)))
      return { state: 'delivered' }
    }
    if (Date.now() < this.openingUntil) {
      this.undelivered.add(id)
      return { state: 'queued' }
    }
    this.openingUntil = Date.now() + OPENING_MS
    return { state: 'unopened', url: `http://${HOSTS[0]}:${this.port}/runs/${id}` }
  }

  private subscribe(response: ServerResponse) {
    if (this.streams.size >= MAX_STREAMS) {
      const [oldest] = this.streams
      this.streams.delete(oldest!)
      oldest!.end('event: retire\ndata: retire\n\n')
    }
    response.writeHead(200, { ...COMMON_HEADERS, 'Content-Type': 'text/event-stream' })
    response.write(`retry: ${RECONNECT_MS}\n\n`)
    this.undelivered.forEach((id) => response.write(runEvent(id)))
    this.undelivered.clear()
    this.streams.add(response)
    this.openingUntil = 0
    response.on('close', () => {
      this.streams.delete(response)
      if (this.streams.size === 0) this.settled = sleep(SETTLE_MS)
      this.touch()
    })
  }

  private showLatest(response: ServerResponse) {
    const entries = listRuns()
    const latest = entries.find((entry) => 'run' in entry && RUN_ID.test(basename(entry.dir)))
    if (latest) return send(response, 303, { Location: `/runs/${basename(latest.dir)}` })
    sendHtml(response, 200, (nonce) => renderPage({ entries, nonce, notice: '表示できる比較がありません。/github-vrt:compare を実行すると、ここに出ます' }))
  }

  private find(id: string) {
    const entries = listRuns()
    const found = RUN_ID.test(id) ? entries.find((entry) => basename(entry.dir) === id) : undefined
    return found && 'run' in found ? { entries, selected: found } : { entries, error: found?.error }
  }

  private showRun(id: string, response: ServerResponse) {
    const { entries, selected, error } = this.find(id)
    const notice = error
      ? `この比較を読めません: ${error}`
      : 'この比較は残っていません。新しい結果に置き換わったか、保存の上限を超えました'
    sendHtml(response, selected ? 200 : 404, (nonce) =>
      renderPage({ entries, nonce, selected, notice: selected ? undefined : notice }),
    )
  }

  private showReport(id: string, response: ServerResponse) {
    const { selected } = this.find(id)
    const report = selected && readReport(selected.dir)
    if (!report) return send(response, 404)
    send(response, 200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': REPORT_CSP }, report)
  }

  private touch() {
    clearTimeout(this.idle)
    this.idle = setTimeout(() => (this.streams.size > 0 ? this.touch() : this.stop()), IDLE_MS)
  }
}

const listen = (server: Server, options: ListenOptions) =>
  new Promise<boolean>((done, reject) => {
    const onError = (error: NodeJS.ErrnoException) => (error.code === 'EADDRINUSE' ? done(false) : reject(error))
    server.once('error', onError)
    server.listen(options, () => {
      server.off('error', onError)
      done(true)
    })
  })

/** 同じポートで待ち受ける IPv4 と IPv6 のサーバー。 */
type LoopbackServers = { ipv4: Server; ipv6: Server }

const listenIfSupported = (server: Server, options: ListenOptions) =>
  listen(server, options).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRNOTAVAIL' || error.code === 'EAFNOSUPPORT') return true
    throw error
  })

const close = (server: Server) => new Promise<void>((done) => server.close(() => done()))

const listenOnLoopback = async (servers: LoopbackServers, port: number) => {
  if (!(await listen(servers.ipv4, { host: '127.0.0.1', port }))) return false
  if (await listenIfSupported(servers.ipv6, { host: '::1', port })) return true
  await close(servers.ipv4)
  return false
}

/** 空いているポートを取る。 */
const claimPort = async (servers: LoopbackServers, [port, ...rest]: number[]): Promise<number> => {
  if (port === undefined) throw new Error('空いているポートがありません')
  if (await listenOnLoopback(servers, port)) return port
  return claimPort(servers, rest)
}

const identityOf = (file: string) => {
  const stats = statSync(file, { throwIfNoEntry: false })
  return stats && `${stats.ino}:${stats.birthtimeMs}:${stats.ctimeMs}`
}

const isRefused = (path: string) =>
  new Promise<boolean>((done) => {
    const client = connect({ path })
    client.on('connect', () => {
      client.destroy()
      done(false)
    })
    client.on('error', (error: NodeJS.ErrnoException) => done(error.code === 'ECONNREFUSED'))
  })

/** 同じソケットが続けて接続を拒んだら、持ち主が終了しているとみなす。 */
const isAbandoned = async (path: string, identity: string | undefined, checks = STALE_CHECKS): Promise<boolean> => {
  if (checks === 0) return identityOf(path) === identity
  if (!(await isRefused(path))) return false
  await sleep(STALE_INTERVAL_MS)
  return isAbandoned(path, identity, checks - 1)
}

/** 保存先ごとに 1 つのサーバーだけがソケットを取る。ほかのサーバーが持っていれば false。 */
const claimSocket = async (server: Server, path: string): Promise<boolean> => {
  if (await listen(server, { path })) return true
  const identity = identityOf(path)
  if (identity === undefined) return claimSocket(server, path)
  if (!(await isAbandoned(path, identity))) return false
  rmSync(path, { force: true })
  return claimSocket(server, path)
}

async function main() {
  process.umask(0o077)
  const root = resolve(stateDir())
  mkdirSync(root, { recursive: true, mode: 0o700 })
  chmodSync(root, 0o700)

  const socket = socketPath()
  const control = createServer()
  const starting = (_: IncomingMessage, response: ServerResponse) => send(response, 503)
  control.on('request', starting)
  if (!(await claimSocket(control, socket))) process.exit(0)
  chmodSync(socket, 0o600)
  const identity = identityOf(socket)

  const stop = () => {
    if (identityOf(socket) === identity) rmSync(socket, { force: true })
    process.exit(0)
  }
  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP'] as const) process.on(signal, stop)

  const servers = { ipv4: createServer(), ipv6: createServer() }
  const port = await claimPort(servers, PORTS).catch((error: Error) => {
    rmSync(socket, { force: true })
    throw error
  })
  const viewer = new Viewer(port, stop)
  const fail = (response: ServerResponse) => (response.headersSent ? response.end() : send(response, 500))
  for (const server of Object.values(servers)) {
    server.on('request', (request, response) => {
      try {
        viewer.handlePublic(request, response)
      } catch {
        fail(response)
      }
    })
  }
  control.off('request', starting)
  control.on('request', (request, response) => {
    viewer.handleControl(request, response).catch(() => fail(response))
  })
}

await main()
