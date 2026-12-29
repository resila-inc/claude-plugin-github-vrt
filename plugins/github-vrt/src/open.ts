import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { request } from 'node:http'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import plugin from '../.claude-plugin/plugin.json' with { type: 'json' }
import { stateDir } from './run.ts'

/** このビルドのプラグインの版。 */
export const VERSION: string = plugin.version

/** 制御 API を受ける Unix ソケットの絶対パス。 */
export const socketPath = () => join(resolve(stateDir()), 'server.sock')

const SOCKET_PATH_LIMIT = 103
const WAIT_MS = 5000
const POLL_MS = 50

type Reply = { status: number; body: string }

const requestControl = (method: 'GET' | 'POST', path: string, payload?: object) =>
  new Promise<Reply | undefined>((done) => {
    const client = request({ socketPath: socketPath(), method, path, agent: false, timeout: 2000 }, (response) => {
      const chunks: Buffer[] = []
      response.on('data', (chunk: Buffer) => chunks.push(chunk))
      response.on('end', () => done({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString() }))
      response.on('error', () => done(undefined))
    })
    client.on('timeout', () => client.destroy())
    client.on('error', () => done(undefined))
    client.on('close', () => done(undefined))
    client.end(payload && JSON.stringify(payload))
  })

/** 動いているサーバーの状態。応答が無ければ undefined。 */
export const serverStatus = async () => {
  const reply = await requestControl('GET', '/status')
  return reply?.status === 200 ? (JSON.parse(reply.body) as { version: string; port: number }) : undefined
}

const isOlder = (version: string, than: string) => {
  const [left, right] = [version, than].map((value) => value.split('.').map(Number))
  const index = right!.findIndex((part, at) => part !== (left![at] ?? 0))
  return index >= 0 && (left![index] ?? 0) < right![index]!
}

const waitUntil = async (isDone: () => Promise<boolean>, deadline = Date.now() + WAIT_MS): Promise<boolean> => {
  if (await isDone()) return true
  if (Date.now() > deadline) return false
  await sleep(POLL_MS)
  return waitUntil(isDone, deadline)
}

const SERVER_ENV = ['PATH', 'HOME', 'TZ', 'LANG', 'GITHUB_VRT_IDLE_MS']

/** サーバーは比較の後も残るので、起動した側の認証情報などを引き継がせない。 */
const serverEnv = () => Object.fromEntries(SERVER_ENV.map((name) => [name, process.env[name]]))

const startServer = () => {
  const root = resolve(stateDir())
  mkdirSync(root, { recursive: true, mode: 0o700 })
  const child = spawn(process.execPath, [fileURLToPath(new URL('./serve.mjs', import.meta.url))], {
    cwd: root,
    env: { ...serverEnv(), GITHUB_VRT_STATE_DIR: root },
    detached: true,
    stdio: 'ignore',
  })
  child.on('error', () => {})
  child.unref()
}

const ensureServer = async () => {
  if (Buffer.byteLength(socketPath()) > SOCKET_PATH_LIMIT) {
    throw new Error(`保存先のパスが長すぎます（${socketPath()}）。GITHUB_VRT_STATE_DIR を短いパスにしてください`)
  }
  const running = await serverStatus()
  if (running && !isOlder(running.version, VERSION)) return
  if (running) {
    await requestControl('POST', '/shutdown')
    if (!(await waitUntil(async () => !(await serverStatus())))) throw new Error('古いサーバーが終了しません')
  }
  startServer()
  if (!(await waitUntil(async () => Boolean(await serverStatus())))) throw new Error('サーバーを起動できません')
}

/** 開くコマンドがブラウザの終了まで戻らない環境があるので、一定時間で成功とみなす。 */
const launchBrowser = (url: string) =>
  new Promise<void>((done, reject) => {
    const command = process.env.GITHUB_VRT_BROWSER || (process.platform === 'darwin' ? 'open' : 'xdg-open')
    const child = spawn(command, [url], { detached: true, stdio: 'ignore' })
    const timer = setTimeout(() => {
      child.unref()
      done()
    }, WAIT_MS)
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      if (code === 0) return done()
      reject(new Error(`ブラウザを開くコマンドが失敗しました（終了コード ${code}）`))
    })
  })

/** 保存した比較を一覧画面に出す。必要ならサーバーを起動し、画面が無ければブラウザで開く。 */
export async function openRun(id: string) {
  const { CI, SSH_CONNECTION, GITHUB_VRT_BROWSER } = process.env
  if (!GITHUB_VRT_BROWSER && (CI || SSH_CONNECTION)) {
    console.log('表示: この環境ではブラウザを開きません')
    return
  }
  await ensureServer()
  const reply = await requestControl('POST', '/announce', { id })
  if (reply?.status !== 200) throw new Error('サーバーに比較を知らせられません')
  const result = JSON.parse(reply.body) as { delivered: true } | { delivered: false; url: string }
  if (result.delivered) {
    console.log('表示: 開いている画面に新着を出しました')
    return
  }
  await launchBrowser(result.url)
  console.log('表示: ブラウザで開きました')
}
