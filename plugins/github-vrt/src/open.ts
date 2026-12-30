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

/** 知らせの結果。画面に届いたか、起動中のブラウザを待つか、呼び出し側が URL を開くか。 */
export type Announcement = { state: 'delivered' } | { state: 'queued' } | { state: 'unopened'; url: string }

const requestControl = (method: 'GET' | 'POST', path: string, payload?: object) =>
  new Promise<Reply | undefined>((done) => {
    const client = request({ socketPath: socketPath(), method, path, agent: false, timeout: 5000 }, (response) => {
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

const SERVER_ENV = ['PATH', 'HOME', 'TZ', 'LANG', 'GITHUB_VRT_IDLE_MS', 'GITHUB_VRT_SETTLE_MS']

/** サーバーに渡す環境変数。 */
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
    const isReplaced = async () => {
      const status = await serverStatus()
      return !status || !isOlder(status.version, VERSION)
    }
    if (!(await waitUntil(isReplaced))) {
      throw new Error('一覧画面の古いサーバーが終了しません。少し待って、もう一度実行してください')
    }
  }
  startServer()
  if (!(await waitUntil(async () => Boolean(await serverStatus())))) {
    throw new Error('一覧画面のサーバーを起動できません。ポート 47831〜47835 が空いているか確かめてください')
  }
}

/** 既定のブラウザで開く。一定時間内に失敗しなければ成功とみなす。 */
const launchBrowser = (url: string) =>
  new Promise<void>((done, reject) => {
    const command = process.env.GITHUB_VRT_BROWSER || (process.platform === 'darwin' ? 'open' : 'xdg-open')
    const child = spawn(command, [url], { detached: true, stdio: 'ignore' })
    const timer = setTimeout(() => {
      child.unref()
      done()
    }, WAIT_MS)
    child.on('error', (cause) => {
      clearTimeout(timer)
      const message = `ブラウザを開くコマンド（${command}）を実行できません。GITHUB_VRT_BROWSER に実行ファイルを指定してください`
      reject(new Error(message, { cause }))
    })
    child.on('exit', (code) => {
      clearTimeout(timer)
      if (code === 0) return done()
      reject(new Error(`ブラウザを開くコマンド（${command}）が失敗しました（終了コード ${code}）`))
    })
  })

const announce = async (id: string, retries = 4): Promise<Reply> => {
  await ensureServer()
  const reply = await requestControl('POST', '/announce', { id })
  if (reply?.status === 200) return reply
  if ((reply && reply.status !== 503) || retries === 0) throw new Error('一覧画面のサーバーが応答しません。もう一度実行してください')
  return announce(id, retries - 1)
}

/** 保存した比較を一覧画面に出す。必要ならサーバーを起動し、画面が無ければブラウザで開く。 */
export async function openRun(id: string) {
  const { CI, SSH_CONNECTION, GITHUB_VRT_BROWSER } = process.env
  if (!GITHUB_VRT_BROWSER && (CI || SSH_CONNECTION)) {
    console.log('表示: 省略しました（環境変数 CI か SSH_CONNECTION があるため）')
    return
  }
  const reply = await announce(id)
  const result = JSON.parse(reply.body) as Announcement
  if (result.state === 'delivered') {
    console.log('表示: 開いている一覧画面に新着を出しました')
    return
  }
  if (result.state === 'queued') {
    console.log('表示: ほかの比較が開いている途中の一覧画面に、新着として出します')
    return
  }
  await launchBrowser(result.url).catch(async (error: unknown) => {
    await requestControl('POST', '/launch-failed')
    throw error
  })
  console.log('表示: ブラウザで開きました')
}
