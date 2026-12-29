import assert from 'node:assert/strict'
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, describe, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'
import { PNG } from 'pngjs'

const VIEW = path.join(import.meta.dirname, '../dist/view.mjs')
const DRIVER = path.join(import.meta.dirname, 'pty-drive.py')
const COLS = 180
const ROWS = 50
const CELL = [16, 34]
const LIST = 36
const DOWN = '\x1b[B'
const BYTES_PER_DRAW = 8 * 1024 * 1024
const BYTES_KEPT = 40 * 1024 * 1024
const root = mkdtempSync(path.join(tmpdir(), 'view-test-'))
after(() => rmSync(root, { recursive: true, force: true }))

// #region fixture

const pattern = (blue, step) => (x, y) => [(y >> 6) * step, (y % 64) * 4, blue + (x & 8), 255]
const white = () => [255, 255, 255, 255]

const image = (width, height, color) => {
  const png = new PNG({ width, height })
  for (const y of Array(height).keys()) for (const x of Array(width).keys()) png.data.set(color(x, y), (y * width + x) * 4)
  return png
}

const inMark = (x, y) => x >= 20 && x < 200 && ((y >= 600 && y < 700) || (y >= 1500 && y < 1560))
const mask = (width, height) => image(width, height, (x, y) => (inMark(x, y) ? [255, 0, 0, 255] : [0, 0, 0, 0]))

const overlaid = (head, width, height) =>
  image(width, height, (x, y) => {
    if (inMark(x, y)) return [230, 0, 80, 255]
    if (x >= head.width || y >= head.height) return [255, 255, 255, 255]
    const offset = (y * head.width + x) * 4
    return [...[0, 1, 2].map((channel) => Math.round(head.data[offset + channel] * 0.25 + 191.25)), 255]
  })

const base = image(400, 2400, pattern(40, 6))
const head = image(400, 2200, pattern(120, 6))
const homeMask = mask(400, 2400)
const composite = overlaid(head, 400, 2400)
const added = image(400, 900, pattern(160, 8))
const removed = image(400, 900, pattern(200, 8))
const tallBase = image(1280, 6000, pattern(40, 2))
const tallHead = image(1280, 6000, pattern(120, 2))
const dense = image(2880, 9000, pattern(80, 1))
const blank = image(400, 2400, white)

const sizeOf = ({ width, height }) => ({ width, height })

function git(cwd, ...args) {
  return execFileSync(
    'git',
    ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=/dev/null', ...args],
    { encoding: 'utf8' },
  ).trim()
}

function repository(name, branch) {
  const dir = path.join(root, name)
  mkdirSync(dir)
  git(dir, 'init', '-q', '-b', branch)
  writeFileSync(path.join(dir, 'screen.txt'), 'before\n')
  git(dir, 'add', '-A')
  git(dir, 'commit', '-q', '-m', 'base')
  const baseSha = git(dir, 'rev-parse', 'HEAD')
  writeFileSync(path.join(dir, 'screen.txt'), 'after\n')
  git(dir, 'commit', '-q', '-am', 'head')
  return {
    dir,
    gitDir: git(dir, 'rev-parse', '--path-format=absolute', '--git-common-dir'),
    branch,
    baseSha,
    headSha: git(dir, 'rev-parse', 'HEAD'),
  }
}

const work = repository('work', 'feature/a')
const other = repository('other', 'feature/b')

function changed(key, before, after, extra = {}) {
  const size = { width: Math.max(before.width, after.width), height: Math.max(before.height, after.height) }
  return {
    screen: {
      key,
      status: 'changed',
      diffRatio: 0.0123,
      diffRegions: [600, 1500],
      baselineSize: sizeOf(before),
      currentSize: sizeOf(after),
      diffSize: size,
      ...extra,
    },
    files: { base: before, head: after, diff: mask(size.width, size.height) },
  }
}

const only = (key, side, png) => ({
  screen: {
    key,
    status: side === 'head' ? 'added' : 'removed',
    diffRatio: 0,
    diffRegions: [],
    [side === 'head' ? 'currentSize' : 'baselineSize']: sizeOf(png),
  },
  files: { [side]: png },
})

const encoded = new Map()
const encode = (png) => {
  if (!encoded.has(png)) encoded.set(png, PNG.sync.write(png))
  return encoded.get(png)
}

function saveRun(state, id, { screens, repo = work, ...overrides }) {
  const dir = path.join(state, 'runs', id)
  for (const side of ['base', 'head', 'diff']) mkdirSync(path.join(dir, side), { recursive: true })
  for (const { screen, files } of screens) {
    for (const [side, png] of Object.entries(files)) writeFileSync(path.join(dir, side, `${screen.key}.png`), encode(png))
  }
  const run = {
    version: 1,
    id,
    savedAt: '2026-01-01T00:00:00.000Z',
    title: id,
    repository: `acme/${id}`,
    identity: `example.com/acme/${id}`,
    gitDir: repo.gitDir,
    branch: repo.branch,
    baseSha: repo.baseSha,
    headSha: repo.headSha,
    screens: screens.map(({ screen }) => screen),
    ...overrides,
  }
  writeFileSync(path.join(dir, 'run.json'), JSON.stringify(run))
  writeFileSync(path.join(dir, 'report.html'), '<!doctype html>')
  return dir
}

const stateOf = (name, runs) => {
  const state = path.join(root, name)
  mkdirSync(path.join(state, 'runs'), { recursive: true })
  for (const [id, options] of Object.entries(runs)) saveRun(state, id, options)
  return state
}

const twoWorks = () => ({
  alpha: {
    pullRequest: 12,
    screens: [changed('home', base, head), only('added', 'head', added), only('removed', 'base', removed)],
  },
  beta: { savedAt: '2026-02-01T00:00:00.000Z', repo: other, screens: [changed('list', base, head)] },
})

// #region 実行と出力の解析

function environment(name, state, extra = {}) {
  const temporary = path.join(root, `${name}-tmp`)
  mkdirSync(temporary)
  return {
    PATH: process.env.PATH,
    HOME: root,
    TERM: 'xterm-ghostty',
    TMPDIR: temporary,
    GITHUB_VRT_STATE_DIR: state,
    GIT_PAGER: 'cat',
    ...extra,
  }
}

async function drive(name, state, { steps = [], env = {}, cwd = work.dir, graphics = true, size = true, quit = true } = {}) {
  const capture = path.join(root, `${name}-capture`)
  mkdirSync(capture)
  const spec = {
    argv: [process.execPath, VIEW],
    cwd,
    env: environment(name, state, env),
    cols: COLS,
    rows: ROWS,
    cell: CELL,
    graphics,
    size,
    capture,
    steps: quit && graphics ? [...steps, { keys: 'q', settle: false }] : steps,
  }
  const child = spawn('python3', [DRIVER], { stdio: ['pipe', 'pipe', 'pipe'] })
  const stdout = []
  const stderr = []
  child.stdout.on('data', (data) => stdout.push(data))
  child.stderr.on('data', (data) => stderr.push(data))
  child.stdin.end(JSON.stringify(spec))
  const code = await new Promise((resolve) => child.on('close', resolve))
  assert.equal(code, 0, Buffer.concat(stderr).toString())
  const result = JSON.parse(Buffer.concat(stdout).toString())
  const bytes = Buffer.from(result.output, 'base64')
  assert.equal(result.hung, false, bytes.subarray(-500).toString())
  assert.deepEqual(result.missed, [], bytes.subarray(-500).toString())
  return {
    ...result,
    text: bytes.toString(),
    upTo: (step) => bytes.subarray(0, result.marks[step]).toString(),
    tile: (id) => readFileSync(path.join(capture, `${id}.rgba`)),
    leftovers: () => readdirSync(spec.env.TMPDIR),
  }
}

const framesOf = (text) => [...text.matchAll(/\x1b\[\?2026h([\s\S]*?)\x1b\[\?2026l/g)].map(([, frame]) => frame)

function commandsOf(frame) {
  const position = { row: 1, col: 1 }
  return [...frame.matchAll(/\x1b_G([^;\x1b]*)(?:;[^\x1b]*)?\x1b\\|\x1b\[(\d+);(\d+)H/g)].flatMap(([, control, row, col]) => {
    if (control === undefined) {
      Object.assign(position, { row: Number(row), col: Number(col) })
      return []
    }
    const values = Object.fromEntries(control.split(',').map((pair) => pair.split('=')))
    return [{ ...values, ...position }]
  })
}

function screenOf(frame) {
  const grid = Array.from({ length: 60 }, () => [])
  const position = { row: 0, col: 0 }
  for (const [, row, col, clear, char] of frame.matchAll(
    /\x1b\[(\d+);(\d+)H|(\x1b\[K)|\x1b\[[\d;?]*[a-zA-Z]|\x1b_G[^\x1b]*\x1b\\|([^\x1b])/gu,
  )) {
    if (row) Object.assign(position, { row: Number(row) - 1, col: Number(col) - 1 })
    if (clear) grid[position.row].length = position.col
    if (!char) continue
    grid[position.row][position.col] = char
    const wide = char.codePointAt(0) > 0x2e7f
    if (wide) grid[position.row][position.col + 1] = ''
    position.col += wide ? 2 : 1
  }
  return grid.map((line) => Array.from(line, (char) => char ?? ' ').join(''))
}

const lastFrame = (result, step) => framesOf(result.upTo(step)).at(-1)
const shown = (result, step) => screenOf(lastFrame(result, step)).join('\n')

/** 断片が画像の何 px 目から切り出されたかを返す。一致する位置が無ければ undefined。 */
function locate(pixels, source) {
  const stride = source.width * 4
  const rows = pixels.length / stride
  const matches = (start) =>
    Array.from({ length: rows }, (_, row) => row).every((row) => {
      const inside = start + row < source.height
      return pixels
        .subarray(row * stride, (row + 1) * stride)
        .every((value, offset) => Math.abs(value - (inside ? source.data[(start + row) * stride + offset] : 0)) <= 1)
    })
  const sameFirst = (start) => [0, 1, 2].every((c) => pixels[36 + c] === source.data[start * stride + 36 + c])
  return Array.from({ length: source.height }, (_, start) => start).find((start) => sameFirst(start) && matches(start))
}

/** 画面に置かれた断片を、面ごとに画像の何 px から何 px を見せているかへ直す。 */
function visible(result, step, sources) {
  const frames = framesOf(result.upTo(step))
  const widths = new Map(frames.flatMap(commandsOf).filter((c) => c.a === 't').map((c) => [c.i, Number(c.s)]))
  const placements = commandsOf(frames.at(-1)).filter((c) => c.a === 'p')
  const columns = [...new Set(placements.map(({ col }) => col))].sort((a, b) => a - b)
  assert.equal(columns.length, sources.length, `面の数: ${columns}`)
  return columns.map((col, index) => {
    const spans = placements
      .filter((placement) => placement.col === col)
      .map((p) => {
        assert.ok(p.row >= 3 && p.row + Number(p.r) - 1 <= ROWS - 1, `縦のはみ出し ${JSON.stringify(p)}`)
        assert.ok(p.col >= LIST + 3 && p.col + Number(p.c) - 1 <= COLS, `横のはみ出し ${JSON.stringify(p)}`)
        assert.equal(Number(p.w), widths.get(p.i))
        const pixels = result.tile(p.i)
        const start = locate(pixels, sources[index])
        assert.notEqual(start, undefined, `${index} 番目の面の断片 ${p.i} が元の画像と一致しない`)
        const height = pixels.length / (Number(p.w) * 4)
        assert.ok(Number(p.y) + Number(p.h) <= height, '断片の外を指している')
        return { top: start + Number(p.y), bottom: start + Number(p.y) + Number(p.h), row: p.row }
      })
    return { top: Math.min(...spans.map((s) => s.top)), bottom: Math.max(...spans.map((s) => s.bottom)) }
  })
}

function assertWithinLimits(result) {
  assert.ok(!result.text.includes('\x1b[2J'))
  const live = new Map()
  for (const frame of framesOf(result.text)) {
    const sent = []
    for (const command of commandsOf(frame)) {
      if (command.a === 't') {
        const bytes = Number(command.s) * Number(command.v) * 4
        sent.push(bytes)
        live.set(command.i, bytes)
      }
      if (command.a === 'd' && command.i) live.delete(command.i)
    }
    const total = sent.reduce((sum, bytes) => sum + bytes, 0)
    assert.ok(total <= BYTES_PER_DRAW || sent.length === 1, `1 描画で ${total} バイト`)
    assert.ok([...live.values()].reduce((sum, bytes) => sum + bytes, 0) <= BYTES_KEPT, '保持の上限を超えた')
  }
}

const sentIds = (text) => framesOf(text).flatMap(commandsOf).filter((c) => c.a === 't').map((c) => c.i)

const shim = (name, script) => {
  const dir = path.join(root, `${name}-bin`)
  mkdirSync(dir, { recursive: true })
  for (const command of Object.keys(script)) {
    writeFileSync(path.join(dir, command), `#!/bin/sh\n${script[command]}\n`)
    chmodSync(path.join(dir, command), 0o755)
  }
  return `${dir}${path.delimiter}${process.env.PATH}`
}

// #region テスト

describe('view', { concurrency: true }, () => {
  describe('2 作業を保存している場合', () => {
    test('両方の見出しが並び、今いるリポジトリとブランチの作業を選ぶ', async () => {
      const result = await drive('select', stateOf('select', twoWorks()))
      const screen = shown(result, 0)
      assert.match(screen, /\[1\/1\] beta feature\/b/)
      assert.match(screen, /\[3\/3\] alpha #12/)
      assert.match(screen, new RegExp(`home {2}feature/a {2}${work.baseSha.slice(0, 7)}\\.\\.${work.headSha.slice(0, 7)}`))
    })

    test('git の外では新しい作業を選ぶ', async () => {
      const result = await drive('outside', stateOf('outside', twoWorks()), { cwd: root })
      assert.match(shown(result, 0), /list {2}feature\/b/)
    })

    test('表示とスクロールと移動のキーで、正しい側の画像が範囲内に置かれる', async () => {
      const keys = ['2', '3', ' ', '1', 'g', 'G', 'g', 'n', 'p', 'j', DOWN, DOWN, '2', '1', '[', ']']
      const result = await drive('keys', stateOf('keys', twoWorks()), { steps: keys.map((key) => ({ keys: key })) })
      const after = (number) => number + 1

      const start = visible(result, 0, [base, head])
      assert.ok(start[0].top > 0 && start[0].top <= 600, '最初の差分へ送られている')

      visible(result, after(0), [composite])
      assert.match(shown(result, after(0)), /差分（赤が変わった所）/)
      visible(result, after(1), [head])
      visible(result, after(2), [base])
      visible(result, after(3), [base, head])

      assert.equal(visible(result, after(4), [base, head])[0].top, 0)
      assert.ok(visible(result, after(5), [base, head])[0].bottom >= base.height - 20)

      const [n, p, j] = [after(7), after(8), after(9)].map((step) => visible(result, step, [base, head])[0].top)
      assert.ok(n > 0 && n <= 600)
      assert.ok(p <= n)
      assert.ok(j > p)

      visible(result, after(10), [added])
      assert.match(shown(result, after(10)), /変更後/)
      visible(result, after(11), [removed])
      visible(result, after(12), [removed])
      assert.match(shown(result, after(14)), /list {2}feature\/b/)
      assert.match(shown(result, after(15)), /home {2}feature\/a/)
      assertWithinLimits(result)
      assert.equal(result.status, 0)
      assert.deepEqual(result.leftovers(), [])
    })

    test('差分画像が無い画面の差分表示は、変更後をそのまま出して「差分なし」と示す', async () => {
      const same = changed('same', head, head, { status: 'unchanged', diffRegions: [], diffSize: undefined })
      const result = await drive('nodiff', stateOf('nodiff', { alpha: { screens: [same] } }), { steps: [{ keys: '2' }] })
      visible(result, 1, [head])
      assert.match(shown(result, 1), /変更後（差分なし）/)
    })
  })

  describe('長い画像の場合', () => {
    test('上限を守りながら分けて送り、下端までの全体が送られる', async () => {
      const state = stateOf('tall', { alpha: { screens: [changed('tall', tallBase, tallHead, { diffRegions: [] })] } })
      const steps = [...'dddd', 'G'].map((keys) => ({ keys }))
      const result = await drive('tall', state, { steps })
      assertWithinLimits(result)
      const tiles = new Map()
      const commands = framesOf(result.text).flatMap(commandsOf).filter((c) => c.a === 't')
      for (const { i, s, v } of commands) tiles.set(i, { width: Number(s), height: Number(v) })
      const covered = [tallBase, tallHead].map((source) => new Set())
      for (const [id, { height }] of tiles) {
        const pixels = result.tile(id)
        const side = pixels[38] >= 120 ? 1 : 0
        const start = locate(pixels, [tallBase, tallHead][side])
        assert.notEqual(start, undefined, `断片 ${id}`)
        for (const offset of Array(Math.min(height, 6000 - start)).keys()) covered[side].add(start + offset)
      }
      assert.deepEqual(covered.map((rows) => rows.size), [6000, 6000])
    })

    test('高解像度の画像は縮めて送り、保持の上限を守る', async () => {
      const state = stateOf('dense', { alpha: { screens: [changed('dense', dense, dense, { diffRegions: [] })] } })
      const result = await drive('dense', state, { steps: [{ keys: 'd' }, { keys: 'G' }] })
      assertWithinLimits(result)
      const [first] = framesOf(result.text).flatMap(commandsOf).filter((c) => c.a === 't')
      assert.equal(Number(first.s), 1440)
      const pixels = result.tile(first.i)
      const averaged = [2, 2, 2, 3].map((_, channel) => {
        const at = (x, y) => dense.data[(y * dense.width + x) * 4 + channel]
        return Math.round((at(100, 20) + at(101, 20) + at(100, 21) + at(101, 21)) / 4)
      })
      const row = 10 * 1440 * 4 + 50 * 4
      averaged.forEach((value, channel) => assert.ok(Math.abs(pixels[row + channel] - value) <= 4, `${channel}: ${pixels[row + channel]} と ${value}`))
      const bottom = commandsOf(framesOf(result.text).at(-1)).filter((c) => c.a === 'p')
      assert.ok(bottom.length > 0 && bottom.every((p) => p.row + Number(p.r) - 1 <= ROWS - 1))
    })

    test('中身が同じ断片でも、先頭・中央・末尾の 4096 バイトの組が重ならない', async () => {
      const state = stateOf('blank', { alpha: { screens: [changed('blank', blank, blank, { diffRegions: [] })] } })
      const result = await drive('blank', state, { steps: [{ keys: 'G' }, { keys: '2' }] })
      const ids = sentIds(result.text)
      const samples = ids.map((id) => {
        const pixels = result.tile(id)
        const middle = Math.floor(pixels.length / 2) - 2048
        return Buffer.concat([pixels.subarray(0, 4096), pixels.subarray(middle, middle + 4096), pixels.subarray(-4096)]).toString('base64')
      })
      assert.ok(samples.length > 4)
      assert.equal(new Set(samples).size, samples.length)
    })
  })

  describe('端末の大きさが変わる場合', () => {
    test('80 桁でも終わり方が見える', async () => {
      const result = await drive('narrow', stateOf('narrow', twoWorks()), { steps: [{ resize: [80, 20] }] })
      assert.match(shown(result, 1), /q 終了.*o レポート/)
    })

    test('狭いと案内を出し、広げると画像を送り直す。文字の大きさは ioctl でも取れる', async () => {
      const state = stateOf('resize', twoWorks())
      const result = await drive('resize', state, { size: false, steps: [{ resize: [70, 20] }, { resize: [COLS, ROWS] }] })
      assert.match(shown(result, 1), /ターミナルを広げてください/)
      assert.ok(!lastFrame(result, 1).includes('a=p'))
      visible(result, 2, [base, head])
      const before = sentIds(result.upTo(0))
      const after = sentIds(result.upTo(2)).slice(before.length)
      assert.ok(after.length >= before.length)
      assert.ok(after.every((id) => !before.includes(id)))
    })
  })

  describe('読めないものがある場合', () => {
    test('その分だけ理由を出し、ほかは見られて、不正な値は git に渡らない', async () => {
      const state = stateOf('broken', {
        good: { savedAt: '2026-05-01T00:00:00.000Z', screens: [changed('gone', base, head), changed('fine', base, head)] },
        traversal: { screens: [changed('ok', base, head)] },
        option: { headSha: '--output=injected', screens: [changed('ok', base, head)] },
      })
      const runs = path.join(state, 'runs')
      rmSync(path.join(runs, 'good/head/gone.png'))
      writeFileSync(path.join(runs, 'good/base/gone.png'), 'not a png')
      const traversal = JSON.parse(readFileSync(path.join(runs, 'traversal/run.json'), 'utf8'))
      traversal.screens[0].key = '../ok'
      writeFileSync(path.join(runs, 'traversal/run.json'), JSON.stringify(traversal))
      mkdirSync(path.join(runs, 'json'))
      writeFileSync(path.join(runs, 'json/run.json'), '{')
      mkdirSync(path.join(runs, '.partial'))
      symlinkSync(path.join(runs, 'good'), path.join(runs, 'link'))
      const log = path.join(root, 'broken-git.log')
      const real = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim()
      const PATH = shim('broken', { git: `echo "$@" >> "${log}"\nexec "${real}" "$@"` })

      const steps = [DOWN, DOWN, 's', DOWN, 's', DOWN, 's'].map((keys) => ({ keys }))
      const result = await drive('broken', state, { env: { PATH }, steps })

      assert.equal(shown(result, 0).match(/読めない: 画像ファイルがありません/g)?.length, 1)
      assert.match(shown(result, 0), /読めない: 画像が壊れています/)
      visible(result, 1, [base, head])
      const reasons = [2, 4, 6].map((step) => screenOf(lastFrame(result, step))[0]).join('\n')
      for (const reason of [/画面名に \/ が入っています/, /SHA が不正です/, /run\.json を読めません。不要なら消せます: .*json/]) assert.match(reasons, reason)
      for (const step of [2, 4, 6]) assert.ok(!lastFrame(result, step).includes('a=p'))
      assert.equal(shown(result, 0).match(/読めない: /g).length, 5)
      assert.ok(!readFileSync(log, 'utf8').includes('--output'))
      assert.ok(!existsSync(path.join(work.dir, 'injected')))
    })

    test('外から来る文字列の制御文字は画面に出さない', async () => {
      const state = stateOf('escape', {
        alpha: {
          repository: 'acme/re\x1b]0;repo\x07po',
          branch: 'br\x1b[2Janch\u009b',
          screens: [only('na\x1b]0;key\x07me', 'head', added)],
        },
      })
      mkdirSync(path.join(state, 'runs/json'))
      writeFileSync(path.join(state, 'runs/json/run.json'), '\x1b]0;json\x07')
      const result = await drive('escape', state, { steps: [{ keys: DOWN }] })
      for (const sequence of ['\x1b]', '\x1b[2J', '\u009b', '\x07']) assert.ok(!result.text.includes(sequence), JSON.stringify(sequence))
      assert.match(shown(result, 0), /na\]0;keyme/)
    })
  })

  describe('ブランチ名が無い場合', () => {
    test('見出しに変更後の SHA を出す', async () => {
      const state = stateOf('detached', { alpha: { branch: '', screens: [changed('home', base, head)] } })
      const result = await drive('detached', state)
      assert.ok(shown(result, 0).includes(`alpha ${work.headSha.slice(0, 7)}`))
    })
  })

  describe('s を押した場合', () => {
    test('ソースの差分を出してから一覧へ戻る', async () => {
      const state = stateOf('source', { alpha: { screens: [changed('home', base, head)] } })
      const steps = [{ keys: 's', until: 'diff --git', redraws: false }, { keys: 'q' }]
      const result = await drive('source', state, { env: { LESS: '-FRX', TERM: 'xterm-256color' }, steps })
      assert.match(result.text.replace(/\x1b\[[\d;]*m/g, ''), /\+after/)
      assert.equal(framesOf(result.upTo(1)).length, framesOf(result.upTo(0)).length, 'q を押す前に一覧へ戻った')
      visible(result, 2, [base, head])
    })

    test('コミットが無ければ理由を情報行に出す', async () => {
      const state = stateOf('nocommit', { alpha: { headSha: 'deadbeef'.repeat(5), screens: [changed('home', base, head)] } })
      const result = await drive('nocommit', state, { steps: [{ keys: 's' }] })
      assert.match(screenOf(lastFrame(result, 1))[0], /コミットが手元にありません。git fetch/)
    })
  })

  describe('o を押した場合', () => {
    const command = process.platform === 'darwin' ? 'open' : 'xdg-open'

    test('report.html を既定のアプリで開く', async () => {
      const state = stateOf('open', { alpha: { screens: [changed('home', base, head)] } })
      const log = path.join(root, 'open.log')
      const PATH = shim('open', { [command]: `printf %s "$1" > "${log}"` })
      await drive('open', state, { env: { PATH }, steps: [{ keys: 'o' }] })
      for (const _ of Array(50)) if (!existsSync(log)) await sleep(100)
      assert.equal(readFileSync(log, 'utf8'), path.join(state, 'runs/alpha/report.html'))
    })

    test('開けなければ理由を情報行に出す', async () => {
      const state = stateOf('openfail', { alpha: { screens: [changed('home', base, head)] } })
      const PATH = shim('openfail', { [command]: 'exit 3' })
      const result = await drive('openfail', state, { env: { PATH }, steps: [{ keys: 'o', until: '終了コード 3' }] })
      assert.match(screenOf(lastFrame(result, 1))[0], /レポートを開けません/)
    })
  })

  describe('起動できない場合', () => {
    test('画像の応答が無い端末では案内を出して 1 で終わる', async () => {
      const result = await drive('nographics', stateOf('nographics', twoWorks()), { graphics: false })
      assert.equal(result.status, 1)
      assert.match(result.text, /このターミナルでは画像を表示できません（画像: 応答なし、文字サイズ: 取得）。Kitty graphics protocol/)
      assert.deepEqual(result.leftovers(), [])
    })

    test('herdr では設定を案内する', async () => {
      const result = await drive('herdr', stateOf('herdr', twoWorks()), { graphics: false, env: { HERDR_ENV: '1' } })
      assert.match(result.text, /kitty_graphics = true/)
    })

    test('保存が無ければ保存先を示して 0 で終わる', async () => {
      const state = path.join(root, 'none')
      const result = await drive('none', state, { graphics: false })
      assert.equal(result.status, 0)
      assert.ok(result.text.includes('保存した比較がありません。/github-vrt:compare を実行すると、ここに並びます'))
      assert.ok(result.text.includes(path.join(state, 'runs')))
    })

    test('TTY でなければ 1 で終わる', () => {
      const { status, stderr } = spawnSync(process.execPath, [VIEW], { encoding: 'utf8', env: environment('pipe', root) })
      assert.equal(status, 1)
      assert.match(stderr, /ターミナルで直接実行してください/)
    })
  })

  describe('終了する場合', () => {
    const endings = {
      q: { keys: 'q', settle: false },
      'Ctrl-C': { keys: '\x03', settle: false },
      SIGTERM: { signal: 'SIGTERM' },
      SIGINT: { signal: 'SIGINT' },
      SIGHUP: { close: true },
    }
    for (const [name, step] of Object.entries(endings)) {
      test(`${name} で一時ディレクトリを消して終わる`, async () => {
        const result = await drive(`end-${name}`, stateOf(`end-${name}`, twoWorks()), { steps: [step], quit: false })
        assert.equal(result.status, 0)
        assert.deepEqual(result.leftovers(), [])
        if (name !== 'SIGHUP') assert.ok(result.text.endsWith('\x1b[?1049l'))
      })
    }
  })
})
