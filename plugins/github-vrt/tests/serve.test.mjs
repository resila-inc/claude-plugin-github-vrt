import assert from 'node:assert/strict'
import { execFile, execFileSync, spawn } from 'node:child_process'
import {
  chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync,
} from 'node:fs'
import { createServer, request } from 'node:http'
import { connect, createServer as createTcpServer } from 'node:net'
import { networkInterfaces, tmpdir } from 'node:os'
import path from 'node:path'
import { after, afterEach, describe, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { PNG } from 'pngjs'

const VRT = path.join(import.meta.dirname, '../dist/vrt.mjs')
const SERVE = path.join(import.meta.dirname, '../dist/serve.mjs')
const { version } = JSON.parse(readFileSync(path.join(import.meta.dirname, '../.claude-plugin/plugin.json'), 'utf8'))
const root = mkdtempSync(path.join(tmpdir(), 'sv-'))

// #region fixture

const fakeBin = path.join(root, 'bin')
mkdirSync(fakeBin)
const FROM_PAGE = `sed -n 's/.*url=\\(http[^"]*\\)".*/\\1/p' "$1" | sed 's/&amp;/\\&/g' >> "$FAKE_LOG"`
const FROM_STDIN = `sed -n 's/^open location "\\(.*\\)"$/\\1/p' >> "$FAKE_LOG"`
const LAUNCHERS = { browser: FROM_PAGE, 'xdg-open': FROM_PAGE, osascript: FROM_STDIN }
for (const [name, record] of Object.entries(LAUNCHERS)) {
  writeFileSync(path.join(fakeBin, name), `#!/bin/sh\necho "$*" >> "$FAKE_LOG.args"\n${record}\n`)
  chmodSync(path.join(fakeBin, name), 0o755)
}
const clean = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !/^(GIT_|GITHUB_VRT_|XDG_|CI$|SSH_CONNECTION$)/.test(name)),
)

const hasIpv6 = Object.values(networkInterfaces()).flat().some(({ address }) => address === '::1')
const states = []
const children = []
const closers = []
const temp = () => mkdtempSync(path.join(root, 'd-'))

const stateOf = () => {
  const dir = path.join(root, `s${states.length}`)
  states.push(dir)
  return dir
}

const environment = (state, extra = {}) => ({
  ...clean,
  PATH: `${fakeBin}:${clean.PATH}`,
  GITHUB_VRT_STATE_DIR: state,
  GITHUB_VRT_BROWSER: path.join(fakeBin, 'browser'),
  GITHUB_VRT_IDLE_MS: '60000',
  FAKE_LOG: `${state}.log`,
  ...extra,
})

const opened = (state) => (existsSync(`${state}.log`) ? readFileSync(`${state}.log`, 'utf8').split('\n').filter(Boolean) : [])

const git = (dir, ...args) =>
  execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=/dev/null', ...args], { env: clean, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()

function repository(origin) {
  const dir = temp()
  git(dir, 'init', '-q', '-b', 'main')
  for (const content of ['a', 'b']) {
    writeFileSync(path.join(dir, 'file.txt'), content)
    git(dir, 'add', '-A')
    git(dir, 'commit', '-q', '-m', content)
  }
  git(dir, 'remote', 'add', 'origin', origin)
  return { dir, baseSha: git(dir, 'rev-parse', 'HEAD~1'), headSha: git(dir, 'rev-parse', 'HEAD') }
}

const first = repository('https://github.com/acme/first.git')
const second = repository('git@github.com:acme/second.git')
const elsewhere = repository('https://example.com/acme/third.git')

const images = { base: temp(), head: temp() }
for (const [side, shade] of [['base', 255], ['head', 0]]) {
  const png = new PNG({ width: 20, height: 20 })
  png.data.fill(shade)
  writeFileSync(path.join(images[side], 'home.png'), PNG.sync.write(png))
}

// #region 実行

function compare(state, { script = VRT, repo = first, title = 'VRT', args = ['--open'], save = true, env = {} } = {}) {
  const out = path.join(temp(), 'report.html')
  const saveArgs = save ? ['--save', '--base-sha', repo.baseSha, '--head-sha', repo.headSha, '--repo-dir', repo.dir] : []
  const argv = [script, '--base', images.base, '--head', images.head, '--out', out, '--title', title, ...saveArgs, ...args]
  return new Promise((resolve) =>
    execFile(process.execPath, argv, { env: environment(state, env), timeout: 20000 }, (error, stdout, stderr) =>
      resolve({ status: error ? error.code : 0, stdout, stderr, out, id: stdout.match(/^保存: .*\/(.+)$/m)?.[1] }),
    ),
  )
}

const http = (options, body) =>
  new Promise((resolve, reject) => {
    const client = request({ agent: false, timeout: 3000, ...options }, (response) => {
      const chunks = []
      response.on('data', (chunk) => chunks.push(chunk))
      response.on('end', () =>
        resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(chunks).toString() }),
      )
    })
    client.on('timeout', () => client.destroy(new Error('timeout')))
    client.on('error', reject)
    client.end(body)
  })

const socketOf = (state) => path.join(state, 'server.sock')
const control = (state, method, url, body) => http({ socketPath: socketOf(state), method, path: url }, body)
const statusOf = async (state) => {
  try {
    return JSON.parse((await control(state, 'GET', '/status')).body)
  } catch {
    return undefined
  }
}

const hosts = new Map()
const hostOf = (port) => hosts.get(port) ?? `github-vrt.localhost:${port}`
const get = (port, url, { cookie, host = hostOf(port), method = 'GET' } = {}) =>
  http({ host: '127.0.0.1', port, path: url, method, headers: { Host: host, ...(cookie && { Cookie: cookie }) } })

const serversOf = (state) =>
  execFileSync('ps', ['axeww', '-o', 'command='], { encoding: 'utf8', maxBuffer: 1 << 28 })
    .split('\n')
    .filter((line) => line.includes('serve.mjs') && line.split(' ').includes(`GITHUB_VRT_STATE_DIR=${state}`))

async function until(check, limit = 8000) {
  const deadline = Date.now() + limit
  while (!(await check())) {
    assert.ok(Date.now() < deadline, '条件を満たさないまま時間切れ')
    await sleep(50)
  }
}

/** 偽ブラウザに渡った URL を開き、cookie を受け取る。 */
async function signIn(url) {
  const { port, host, pathname, search } = new URL(url)
  hosts.set(Number(port), host)
  const response = await get(Number(port), pathname + search)
  assert.equal(response.status, 200)
  return { port: Number(port), cookie: response.headers['set-cookie'][0].split(';')[0], response, url }
}

async function ticketFor(state, id) {
  const { url } = JSON.parse((await control(state, 'POST', '/announce', JSON.stringify({ id }))).body)
  hosts.set(Number(new URL(url).port), new URL(url).host)
  return url
}

function serve(state, { env = {}, nodeArgs = [] } = {}) {
  mkdirSync(state, { recursive: true })
  const child = spawn(process.execPath, [...nodeArgs, SERVE], { env: environment(state, env), stdio: 'ignore' })
  children.push(child)
  return child
}

const started = async (state, options) => {
  const child = serve(state, options)
  await until(() => statusOf(state))
  return child
}

function subscribe({ port, cookie }) {
  const stream = { text: '', ended: false }
  const client = request({ agent: false, host: '127.0.0.1', port, path: '/events', headers: { Host: hostOf(port), Cookie: cookie } })
  stream.ready = new Promise((resolve) =>
    client.on('response', (response) => {
      response.on('data', (data) => {
        stream.text += data
      })
      response.on('end', () => {
        stream.ended = true
      })
      resolve(response)
    }),
  )
  client.on('error', () => {})
  client.end()
  stream.close = () => client.destroy()
  closers.push(stream.close)
  return stream
}

const linksIn = (body) => [...body.matchAll(/<a href="\/runs\/([^"]+)"/g)].map((match) => match[1])
const externalLinksIn = (body) => [...body.matchAll(/<a href="(https:[^"]+)" target="_blank" rel="noreferrer">([^<]+)<svg/g)].map((match) => [match[2], match[1]])

afterEach(async () => {
  closers.splice(0).forEach((close) => close())
  for (const state of states) {
    if (!existsSync(socketOf(state))) continue
    await control(state, 'POST', '/shutdown').catch(() => {})
    await until(async () => !(await statusOf(state)))
  }
  children.splice(0).forEach((child) => child.kill('SIGKILL'))
})
after(() => rmSync(root, { recursive: true, force: true }))

// #region 仕様

describe('--save --open', () => {
  test('サーバーが無ければ起動し、ブラウザに渡した URL から比較とレポートを見られる', async () => {
    const state = stateOf()
    const result = await compare(state)
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /^表示: ブラウザで開きました$/m)
    assert.doesNotMatch(result.stdout + result.stderr, /ticket/)
    assert.equal(opened(state).length, 1)
    assert.match(opened(state)[0], /^http:\/\/github-vrt-[0-9a-f]{32}\.localhost:\d+\/open\?ticket=[0-9a-f]{64}&run=/)

    const { port, cookie, response } = await signIn(opened(state)[0])
    assert.match(response.body, new RegExp(`content="0;url=/runs/${result.id}"`))
    assert.match(response.headers['set-cookie'][0], /^github_vrt=[0-9a-f]{64}; HttpOnly; SameSite=Strict; Path=\/$/)

    const page = await get(port, `/runs/${result.id}`, { cookie })
    assert.equal(page.status, 200)
    assert.match(page.headers['content-security-policy'], /^default-src 'none'; style-src 'nonce-[^']+'; script-src 'nonce-[^']+'; frame-src 'self'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'$/)
    assert.match(page.body, new RegExp(`<iframe src="/runs/${result.id}/report#title" sandbox="allow-scripts" title="VRT の比較レポート">`))

    const report = await get(port, `/runs/${result.id}/report`, { cookie })
    assert.equal(report.status, 200)
    assert.equal(report.body, readFileSync(result.out, 'utf8'))
    assert.match(report.headers['content-security-policy'], /^sandbox allow-scripts; default-src 'none';.*connect-src 'none'; frame-ancestors 'self'$/)
    for (const { headers } of [response, page, report, await get(port, '/', {})]) {
      assert.deepEqual(
        [headers['cache-control'], headers['x-content-type-options'], headers['referrer-policy'], headers['cross-origin-resource-policy']],
        ['no-store', 'nosniff', 'no-referrer', 'same-origin'],
      )
    }
    const root = await get(port, '/', { cookie })
    assert.deepEqual([root.status, root.headers.location], [303, `/runs/${result.id}`])
  })

  test('画面がつながっていればブラウザを開かず、新着を配って一覧に並べる', async () => {
    const state = stateOf()
    const before = await compare(state)
    const session = await signIn(opened(state)[0])
    const stream = subscribe(session)
    await stream.ready
    const result = await compare(state, { repo: second })
    assert.match(result.stdout, /^表示: 開いている一覧画面に新着を出しました$/m)
    assert.equal(opened(state).length, 1)
    await until(() => stream.text.includes(`event: run\ndata: ${result.id}\n\n`))
    const page = await get(session.port, `/runs/${before.id}`, { cookie: session.cookie })
    assert.deepEqual(linksIn(page.body), [result.id, before.id])
  })

  test('同時に 3 件実行しても、サーバーは 1 つで 3 件とも知らせられる', async () => {
    const state = stateOf()
    const results = await Promise.all([first, second, elsewhere].map((repo) => compare(state, { repo })))
    for (const result of results) assert.match(result.stdout, /^表示: ブラウザで開きました$/m, result.stderr)
    const urls = opened(state)
    assert.equal(urls.length, 3)
    const { port } = await statusOf(state)
    assert.deepEqual(urls.map((url) => Number(new URL(url).port)), [port, port, port])
    await until(() => serversOf(state).length === 1)
    for (const url of urls) await signIn(url)
  })

  test('開いている画面は 4 本までで、5 本目が来たら最も古い画面を退ける', async () => {
    const state = stateOf()
    await compare(state)
    const session = await signIn(opened(state)[0])
    const streams = []
    for (const _ of Array(5).keys()) {
      streams.push(subscribe(session))
      await streams.at(-1).ready
    }
    await until(() => streams[0].ended)
    assert.match(streams[0].text, /event: retire\n/)
    assert.deepEqual(streams.slice(1).map((stream) => stream.ended), [false, false, false, false])
  })
})

describe('読み取りの保護', () => {
  test('cookie・Host・チケット・メソッド・id のどれかが違えば、保存した内容を返さない', async () => {
    const state = stateOf()
    const result = await compare(state, { title: 'secret-title' })
    const url = opened(state)[0]
    const { port, cookie } = await signIn(url)
    const paths = ['/', `/runs/${result.id}`, `/runs/${result.id}/report`, '/events']
    const denied = []
    for (const target of paths) {
      denied.push(await get(port, target))
      denied.push(await get(port, target, { cookie: `github_vrt=${'0'.repeat(64)}` }))
      for (const host of [`127.0.0.1:${port}`, `evil.example:${port}`, 'evil.example', `localhost:${port}`, `github-vrt.localhost:${port}`]) {
        denied.push(await get(port, target, { cookie, host }))
      }
    }
    denied.push(await get(port, new URL(url).pathname + new URL(url).search))
    denied.push(await get(port, `/open?ticket=${'0'.repeat(64)}&run=${result.id}`))
    for (const response of denied) {
      assert.equal(response.status, 403)
      assert.doesNotMatch(response.body, /secret-title|acme/)
      assert.equal(response.headers['set-cookie'], undefined)
    }
    const fresh = new URL(await ticketFor(state, result.id))
    assert.equal((await get(port, fresh.pathname + fresh.search, { host: `127.0.0.1:${port}` })).status, 403)

    assert.equal((await get(port, '/', { cookie, method: 'POST' })).status, 405)
    for (const target of ['/announce', '/shutdown']) {
      assert.equal((await get(port, target, { cookie, method: 'POST' })).status, 405)
    }
    for (const target of ['/announce', '/shutdown', '/status', '/runs/..%2f..', '/runs/../../server.sock', '/runs/x', `/runs/${result.id}/run.json`]) {
      const response = await get(port, target, { cookie })
      assert.equal(response.status, 404, target)
    }
    assert.ok(await statusOf(state))
  })

  test('保存の形式でない名前のディレクトリは、中身が揃っていても返さない', async () => {
    const state = stateOf()
    const result = await compare(state)
    const { port, cookie } = await signIn(opened(state)[0])
    execFileSync('cp', ['-R', path.join(state, 'runs', result.id), path.join(state, 'runs', 'handmade')])
    for (const target of ['/runs/handmade', '/runs/handmade/report']) {
      assert.equal((await get(port, target, { cookie })).status, 404, target)
    }
    const ticket = new URL(await ticketFor(state, result.id))
    ticket.searchParams.set('run', '../handmade')
    assert.equal((await get(port, ticket.pathname + ticket.search)).status, 403)
  })

  test('チケットは 60 秒で使えなくなる', async () => {
    const state = stateOf()
    const later = 'const now = Date.now; process.on("SIGUSR2", () => { Date.now = () => now() + 61000 })'
    const child = await started(state, { nodeArgs: ['--import', `data:text/javascript,${encodeURIComponent(later)}`] })
    const url = new URL(await ticketFor(state, '20260101T000000000Z-00000000'))
    child.kill('SIGUSR2')
    await sleep(200)
    assert.equal((await get(Number(url.port), url.pathname + url.search)).status, 403)
  })

  test('待ち受けはループバックだけで、状態は本人だけが読める', async () => {
    const state = stateOf()
    await started(state)
    const { port } = await statusOf(state)
    const others = Object.values(networkInterfaces()).flat().filter(({ family, internal }) => family === 'IPv4' && !internal)
    assert.ok(others.length > 0)
    for (const { address: host } of others) {
      const reached = await new Promise((resolve) => {
        const socket = connect({ host, port, timeout: 500 })
        socket.on('connect', () => resolve(true))
        socket.on('error', () => resolve(false))
        socket.on('timeout', () => resolve(false))
        socket.on('close', () => resolve(false))
        closers.push(() => socket.destroy())
      })
      assert.equal(reached, false, host)
    }
    const { page } = JSON.parse((await control(state, 'POST', '/announce', '{"id":"20260101T000000000Z-00000000"}')).body)
    const mode = (file) => statSync(file).mode & 0o777
    assert.deepEqual(
      [mode(state), mode(socketOf(state)), mode(page)],
      [0o700, 0o600, 0o600],
    )
  })
})

describe('サーバーの起動と終了', () => {
  async function fakeServer(state, fakeVersion) {
    mkdirSync(state, { recursive: true })
    const calls = []
    const server = createServer((incoming, response) => {
      calls.push(`${incoming.method} ${incoming.url}`)
      if (incoming.url === '/status') return response.end(JSON.stringify({ version: fakeVersion, port: 1 }))
      if (incoming.url === '/announce') return response.end(JSON.stringify({ delivered: true }))
      response.writeHead(204).end(() => server.close())
    })
    await new Promise((resolve) => server.listen(socketOf(state), resolve))
    closers.push(() => server.close())
    return calls
  }

  test('古い版のサーバーは終了させて置き換える', async () => {
    const state = stateOf()
    const calls = await fakeServer(state, '0.0.1')
    const result = await compare(state)
    assert.match(result.stdout, /^表示: ブラウザで開きました$/m, result.stderr)
    assert.ok(calls.includes('POST /shutdown'))
    assert.equal((await statusOf(state)).version, version)
  })

  test('新しい版のサーバーはそのまま使う', async () => {
    const state = stateOf()
    const calls = await fakeServer(state, '99.0.0')
    const result = await compare(state)
    assert.match(result.stdout, /^表示: 開いている一覧画面に新着を出しました$/m, result.stderr)
    assert.deepEqual(calls, ['GET /status', 'POST /announce'])
    closers.splice(0).forEach((close) => close())
    rmSync(socketOf(state), { force: true })
  })

  test('古い版と新しい版を同時に実行しても、どちらの比較も表示する', async () => {
    const older = temp()
    for (const name of ['vrt.mjs', 'serve.mjs']) {
      const source = readFileSync(path.join(path.dirname(VRT), name), 'utf8')
      const replaced = source.replace(`version: "${version}"`, 'version: "0.0.9"')
      assert.notEqual(source, replaced)
      writeFileSync(path.join(older, name), replaced)
    }
    const old = path.join(older, 'vrt.mjs')
    for (const _ of Array(3).keys()) {
      const state = stateOf()
      await compare(state, { script: old })
      const results = await Promise.all([VRT, old, VRT, old, VRT, VRT].map((script) => compare(state, { script })))
      for (const result of results) assert.match(result.stdout, /^表示: ブラウザで開きました$/m, result.stderr)
      await until(() => serversOf(state).length === 1)
    }
  })

  test('先頭の 3 ポートを無関係のプログラムが使っていても、初回から表示する', async () => {
    for (const port of [47831, 47832, 47833]) {
      const occupant = createTcpServer((socket) => socket.destroy())
      await new Promise((resolve) => occupant.on('error', resolve).listen(port, '127.0.0.1', resolve))
      closers.push(() => occupant.close())
    }
    const state = stateOf()
    const result = await compare(state)
    assert.match(result.stdout, /^表示: ブラウザで開きました$/m, result.stderr)
    const { port } = await statusOf(state)
    assert.ok(port > 47833)
    await signIn(opened(state)[0])
  })

  test('::1 だけを無関係のプログラムが使っているポートは避け、両方のアドレスを自分で押さえる', { skip: !hasIpv6 }, async () => {
    const state = stateOf()
    const probe = await started(state)
    const { port: usual } = await statusOf(state)
    probe.kill()
    await new Promise((resolve) => probe.on('exit', resolve))
    const occupant = createTcpServer((socket) => socket.destroy())
    await new Promise((resolve, reject) => occupant.on('error', reject).listen(usual, '::1', resolve))
    closers.push(() => occupant.close())

    await started(state)
    const { port } = await statusOf(state)
    assert.notEqual(port, usual)
    for (const host of ['127.0.0.1', '::1']) {
      assert.equal((await http({ host, port, path: '/', headers: { Host: hostOf(port) } })).status, 403, host)
    }
  })

  test('起動した側の環境変数を、残り続けるサーバーに引き継がない', async () => {
    const state = stateOf()
    await compare(state, { env: { SAMPLE_CREDENTIAL: 'dummy-value' } })
    const [server] = serversOf(state)
    assert.ok(server)
    assert.doesNotMatch(server, /SAMPLE_CREDENTIAL/)
  })

  test('強制終了で server.sock が残っていても起動でき、前のアドレスと cookie は使えない', async () => {
    const state = stateOf()
    const child = await started(state)
    const id = '20260101T000000000Z-00000000'
    const { cookie, port: before } = await signIn(await ticketFor(state, id))
    const host = hostOf(before)
    child.kill('SIGKILL')
    await new Promise((resolve) => child.on('exit', resolve))
    assert.ok(existsSync(socketOf(state)))
    const result = await compare(state)
    assert.match(result.stdout, /^表示: ブラウザで開きました$/m, result.stderr)
    const session = await signIn(opened(state)[0])
    const target = `/runs/${result.id}`
    assert.equal((await get(session.port, target, session)).status, 200)
    assert.equal((await get(session.port, target, { cookie })).status, 403)
    assert.equal((await get(session.port, target, { cookie: session.cookie, host })).status, 403)
  })

  test('画面も要求も無い状態が続くと終了し、画面があるうちは残る', async () => {
    const state = stateOf()
    const child = await started(state, { env: { GITHUB_VRT_IDLE_MS: '1000' } })
    const stream = subscribe(await signIn(await ticketFor(state, '20260101T000000000Z-00000000')))
    await stream.ready
    await sleep(2000)
    assert.equal(child.exitCode, null)
    stream.close()
    await until(() => child.exitCode !== null)
    assert.deepEqual([child.exitCode, existsSync(socketOf(state))], [0, false])
  })

  for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
    test(`${signal} で server.sock を消して終了する`, async () => {
      const state = stateOf()
      const child = await started(state)
      child.kill(signal)
      await new Promise((resolve) => child.on('exit', resolve))
      assert.equal(existsSync(socketOf(state)), false)
    })
  }
})

describe('画面の内容', () => {
  test('GitHub のリポジトリにだけ、PR・コードの差分・コミットへのリンクを出す', async () => {
    const state = stateOf()
    const withPr = await compare(state, { args: ['--open', '--pr', '12'] })
    const withoutPr = await compare(state, { repo: second, args: [] })
    const other = await compare(state, { repo: elsewhere, args: [] })
    const { port, cookie } = await signIn(opened(state)[0])
    const linksOf = async (result) => externalLinksIn((await get(port, `/runs/${result.id}`, { cookie })).body)
    const one = 'https://github.com/acme/first'
    const two = 'https://github.com/acme/second'
    assert.deepEqual(await linksOf(withPr), [
      ['PR #12', `${one}/pull/12`],
      ['コードの差分', `${one}/pull/12/files`],
      [`コミット ${first.headSha.slice(0, 7)}`, `${one}/commit/${first.headSha}`],
    ])
    assert.deepEqual(await linksOf(withoutPr), [
      ['コードの差分', `${two}/compare/${second.baseSha}...${second.headSha}`],
      [`コミット ${second.headSha.slice(0, 7)}`, `${two}/commit/${second.headSha}`],
    ])
    assert.deepEqual(await linksOf(other), [])
  })

  test('題名の HTML は文字列のまま出し、壊れた保存は理由を出し、消えた比較は 404 で知らせる', async () => {
    const state = stateOf()
    const result = await compare(state, { title: '<img src=x onerror=alert(1)>"' })
    const broken = path.join(state, 'runs', '20260101T000000000Z-11111111')
    mkdirSync(broken)
    writeFileSync(path.join(broken, 'run.json'), '{')
    const { port, cookie } = await signIn(opened(state)[0])
    const page = await get(port, `/runs/${result.id}`, { cookie })
    assert.doesNotMatch(page.body, /<img src=x/)
    assert.match(page.body, /<b>&lt;img src=x onerror=alert\(1\)&gt;&quot;<\/b>/)
    assert.match(page.body, /読めません: run\.json を読めません/)
    assert.deepEqual(linksIn(page.body), [result.id])
    for (const [id, notice] of [
      ['20260101T000000000Z-11111111', 'この比較を読めません: run.json を読めません'],
      ['20260101T000000000Z-22222222', 'この比較は残っていません。新しい結果に置き換わったか、保存の上限を超えました'],
    ]) {
      const gone = await get(port, `/runs/${id}`, { cookie })
      assert.equal(gone.status, 404)
      assert.ok(gone.body.includes(notice), notice)
      assert.deepEqual(linksIn(gone.body), [result.id])
    }
  })

  test('比較が 0 件なら、その旨を出す', async () => {
    const state = stateOf()
    await started(state)
    const { port, cookie } = await signIn(await ticketFor(state, '20260101T000000000Z-00000000'))
    const page = await get(port, '/', { cookie })
    assert.equal(page.status, 200)
    assert.match(page.body, /表示できる比較がありません/)
  })
})

describe('--open を使えない場合', () => {
  for (const [name, command] of [['開くコマンドが無い', '/nonexistent/browser'], ['開くコマンドが失敗する', 'false']]) {
    test(`${name}ときは理由を出し、比較の終了コードは変えない`, async () => {
      const state = stateOf()
      const result = await compare(state, { env: { GITHUB_VRT_BROWSER: command } })
      assert.equal(result.status, 0)
      assert.match(result.stderr, /^表示に失敗: /m)
      assert.doesNotMatch(result.stdout + result.stderr, /ticket/)
    })
  }

  test('既定のコマンドで開くとき、URL を引数に載せず、受け渡しのファイルを残さない', async () => {
    const state = stateOf()
    const result = await compare(state, { env: { GITHUB_VRT_BROWSER: '' } })
    assert.match(result.stdout, /^表示: ブラウザで開きました$/m, result.stderr)
    assert.doesNotMatch(readFileSync(`${state}.log.args`, 'utf8'), /ticket|localhost/)
    const pages = () => readdirSync(state).filter((name) => name.endsWith('.html'))
    assert.equal(pages().length, 1)
    await signIn(opened(state)[0])
    assert.deepEqual(pages(), [])
  })

  test('--save が無ければ、比較の前に失敗する', async () => {
    const state = stateOf()
    const result = await compare(state, { save: false })
    assert.equal(result.status, 1)
    assert.match(result.stderr, /--open は --save と一緒に指定する/)
    assert.deepEqual([result.stdout, existsSync(result.out), existsSync(socketOf(state))], ['', false, false])
  })

  for (const name of ['CI', 'SSH_CONNECTION']) {
    test(`${name} があれば、サーバーもブラウザも起動しない`, async () => {
      const state = stateOf()
      const result = await compare(state, { env: { [name]: '1', GITHUB_VRT_BROWSER: '' } })
      assert.equal(result.status, 0)
      assert.match(result.stdout, /^表示: 省略しました（環境変数 CI か SSH_CONNECTION があるため）$/m)
      assert.deepEqual([existsSync(socketOf(state)), opened(state)], [false, []])
    })
  }
})
