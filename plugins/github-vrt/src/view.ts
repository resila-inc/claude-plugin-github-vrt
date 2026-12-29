import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { initialIndex, listRuns, type RunEntry } from './list-runs.ts'
import { REPORT_FILE, runsDir, type Run, type SavedScreen } from './run.ts'
import {
  at,
  cellFromKernel,
  clean,
  fit,
  graphics,
  place,
  probe,
  tilePixels,
  tilesOf,
  transmit,
  write,
  type Cell,
  TILE_ROWS,
  type Tile,
} from './terminal.ts'

type Side = 'base' | 'head' | 'diff'
type Mode = 'side' | 'diff' | 'flip'
type Item = { entry: RunEntry; screen?: SavedScreen }
type Picture = { data: Buffer; width: number } | { error: string }

const LIST = 36
const MIN_COLS = 80
const MIN_ROWS = 12
const IMAGE_TOP = 3
const MIN_IMAGE_WIDTH = 8
const BYTES_PER_DRAW = 8 * 1024 * 1024
const BYTES_KEPT = 40 * 1024 * 1024
const BYTES_VISIBLE = BYTES_KEPT - BYTES_PER_DRAW
const CONTINUE_MS = 60
const FADE = 0.75
const MARK_COLOR = [230, 0, 80, 255]

const LABELS = { base: '変更前', head: '変更後', diff: '差分（赤が変わった所）' } as const satisfies Record<Side, string>
const SIZE_OF = { base: 'baselineSize', head: 'currentSize', diff: 'diffSize' } as const satisfies Record<
  Side,
  keyof SavedScreen
>
const HELP = 'q 終了  ↑↓ 画面  [ ] 比較  jk 縦  n/p 差分  1-3 表示  s ソース  o レポート'

if (!process.stdin.isTTY || !process.stdout.isTTY) {
  console.error('ターミナルで直接実行してください（Claude Code の ! からは動きません）')
  process.exit(1)
}
const entries = listRuns()
if (entries.length === 0) {
  console.log(`保存した比較がありません。/github-vrt:compare を実行すると、ここに並びます\n保存先: ${clean(runsDir())}`)
  process.exit(0)
}

const items: Item[] = entries.flatMap((entry): Item[] =>
  'run' in entry && entry.run.screens.length > 0 ? entry.run.screens.map((screen) => ({ entry, screen })) : [{ entry }],
)
const firstItemOf = (entry: RunEntry) => items.findIndex((item) => item.entry === entry)

const temporary = mkdtempSync(join(tmpdir(), 'vrt-view-'))

const state = {
  index: firstItemOf(entries[initialIndex(entries)]!),
  mode: 'side' as Mode,
  flip: 'head' as 'base' | 'head',
  y: 0,
  cell: { width: 1, height: 1 } as Cell,
  tiles: new Map<string, { id: number; path: string; bytes: number }>(),
  pictures: new Map<Side, Picture>(),
  nextId: 101,
  timer: undefined as NodeJS.Timeout | undefined,
  notice: '',
  entered: false,
  exiting: false,
  external: false,
}

const current = () => items[state.index]!

// #region 端末の状態

const enter = () => {
  state.entered = true
  process.stdin.setRawMode(true)
  process.stdin.resume()
  write('\x1b[?1049h\x1b[?25l\x1b[?1000h\x1b[?1006h')
}

const forget = (keys: string[]) =>
  keys
    .map((key) => {
      const { id, path } = state.tiles.get(key)!
      state.tiles.delete(key)
      rmSync(path, { force: true })
      return graphics(`a=d,d=I,i=${id},q=2`)
    })
    .join('')

const leave = () => {
  if (!state.entered) return
  state.entered = false
  clearTimeout(state.timer)
  write(`${forget([...state.tiles.keys()])}${graphics('a=d,d=A,q=2')}\x1b[?1006l\x1b[?1000l\x1b[?25h\x1b[?1049l`)
  try {
    process.stdin.setRawMode(false)
  } catch {
    return
  }
  process.stdin.pause()
}

process.on('exit', () => {
  state.exiting = true
  rmSync(temporary, { recursive: true, force: true })
  leave()
})
const quit = () => {
  if (!state.exiting) process.exit(0)
}
process.on('SIGTERM', quit)
process.on('SIGHUP', quit)
process.on('SIGINT', () => {
  if (!state.external) quit()
})
process.stdin.on('end', quit)
process.stdin.on('error', quit)
process.stdout.on('error', quit)
process.on('uncaughtException', (error) => {
  leave()
  console.error(String(error.stack ?? error).split('\n').map(clean).join('\n'))
  process.exit(1)
})

// #region 画像

const parse = (bytes: Buffer) => {
  try {
    return PNG.sync.read(bytes)
  } catch {
    throw new Error('画像が壊れています')
  }
}

const readImage = (dir: string, side: Side, { key }: SavedScreen, width: number, height: number) => {
  const image = parse(readFileSync(join(dir, side, `${key}.png`)))
  if (image.width !== width || image.height !== height) throw new Error('画像の大きさが記録と違います')
  return image
}

/** 変更後を白に寄せ、マスクの不透明な画素を赤で塗る。 */
const overlay = (mask: PNG, head: PNG) => {
  const data = Buffer.alloc(mask.width * mask.height * 4, 255)
  data.forEach((_, index) => {
    const channel = index & 3
    const pixel = index >> 2
    if (mask.data[pixel * 4 + 3]) {
      data[index] = MARK_COLOR[channel]!
      return
    }
    const x = pixel % mask.width
    const y = (pixel - x) / mask.width
    if (channel === 3 || x >= head.width || y >= head.height) return
    data[index] = Math.round(head.data[(y * head.width + x) * 4 + channel]! * (1 - FADE) + 255 * FADE)
  })
  return data
}

const decode = (side: Side, dir: string, screen: SavedScreen): Picture => {
  const { width, height } = screen[SIZE_OF[side]]!
  if (width < MIN_IMAGE_WIDTH) return { error: '画像が小さすぎます' }
  try {
    const image = readImage(dir, side, screen, width, height)
    if (side !== 'diff') return { data: image.data, width }
    const size = screen.currentSize
    if (!size) return { error: '変更後の画像がありません' }
    return { data: overlay(image, readImage(dir, 'head', screen, size.width, size.height)), width }
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === 'ENOENT'
    return { error: missing ? '画像ファイルがありません' : (error as Error).message }
  }
}

const pictureOf = (side: Side, screen: SavedScreen) => {
  const cached = state.pictures.get(side)
  if (cached) return cached
  const picture = decode(side, current().entry.dir, screen)
  state.pictures.set(side, picture)
  return picture
}

const upload = (data: Buffer, tile: Tile) => {
  const id = state.nextId++
  const path = join(temporary, `${id}.rgba`)
  const pixels = tilePixels(data, tile, id)
  writeFileSync(path, pixels)
  state.tiles.set(tile.key, { id, path, bytes: pixels.length })
  return transmit(id, tile.width, tile.tilePx, path)
}

const evict = (visible: Set<string>, incoming: number) => {
  const kept = [...state.tiles.values()].reduce((sum, { bytes }) => sum + bytes, 0)
  return kept + incoming > BYTES_KEPT ? forget([...state.tiles.keys()].filter((key) => !visible.has(key))) : ''
}

// #region 描画

const tooSmall = () => process.stdout.columns < MIN_COLS || process.stdout.rows < MIN_ROWS

const sidesOf = (screen: SavedScreen): Side[] => {
  const wanted: Record<Mode, Side[]> = {
    side: ['base', 'head'],
    diff: [screen.diffSize ? 'diff' : 'head'],
    flip: [state.flip],
  }
  const present = (side: Side) => Boolean(screen[SIZE_OF[side]])
  const sides = wanted[state.mode].filter(present)
  return sides.length > 0 ? sides : (['base', 'head'] as const).filter(present)
}

/** 見えている断片だけで保持の上限を超えないよう、送る画像を縦横何分の 1 にするか。 */
const shrinkOf = (sizes: number[]) =>
  Math.max(1, Math.ceil(Math.sqrt(sizes.reduce((sum, size) => sum + size, 0) / BYTES_VISIBLE)))

const layout = () => {
  const { screen } = current()
  const sides = screen ? sidesOf(screen) : []
  const rows = Math.max(1, process.stdout.rows - 4)
  const paneCols = Math.max(1, Math.floor((process.stdout.columns - LIST - 2 - 2 * (sides.length - 1)) / sides.length))
  const shapes = sides.map((side, index) => {
    const { width, height } = screen![SIZE_OF[side]]!
    const cols = Math.max(1, Math.min(paneCols, Math.floor((width * 2) / state.cell.width)))
    const scale = (cols * state.cell.width) / width
    return {
      side,
      width,
      height,
      cols,
      paneCols,
      rowPx: state.cell.height / scale,
      visible: Math.floor((rows * state.cell.height) / scale),
      left: LIST + 3 + index * (paneCols + 2),
    }
  })
  const shrink = shrinkOf(shapes.map(({ width, rowPx }) => width * rowPx * (rows + 2 * TILE_ROWS) * 4))
  const panes = shapes.map((shape) => ({ ...shape, shrink }))
  return {
    panes,
    rows,
    maxY: Math.max(0, ...panes.map(({ height, visible }) => height - visible)),
    page: panes.length > 0 ? Math.min(...panes.map(({ visible }) => visible)) : 0,
  }
}

const headingOf = ({ repository, branch, pullRequest, headSha, screens }: Run) => {
  const changed = screens.filter(({ status }) => status !== 'unchanged').length
  const name = repository.slice(repository.indexOf('/') + 1)
  return `[${changed}/${screens.length}] ${name} ${pullRequest === undefined ? branch || headSha.slice(0, 7) : `#${pullRequest}`}`
}

const rowOf = ({ entry, screen }: Item, selected: boolean) => {
  const highlight = selected ? '\x1b[7m' : ''
  if ('error' in entry) return `${highlight || '\x1b[2m'}${fit(`読めない: ${entry.error}`, LIST)}\x1b[0m`
  if (!screen) return `${highlight || '\x1b[2m'}${fit(' 画面がありません', LIST)}\x1b[0m`
  const mark = { added: '追加', removed: '削除', changed: `${(screen.diffRatio * 100).toFixed(2)}%`, unchanged: '一致' }[
    screen.status
  ]
  const style = highlight || (screen.status === 'unchanged' ? '\x1b[2m' : '\x1b[33m')
  return `${style} ${fit(screen.key, LIST - 9)}${mark.padStart(mark.endsWith('%') ? 7 : 5)} \x1b[0m`
}

const listLines = () =>
  items.flatMap((item, index) => {
    const row = { index, text: rowOf(item, index === state.index) }
    if (!('run' in item.entry) || items[index - 1]?.entry === item.entry) return [row]
    return [{ index: -1, text: `\x1b[1;36m${fit(headingOf(item.entry.run), LIST)}\x1b[0m` }, row]
  })

const listText = () => {
  const lines = listLines()
  const selected = lines.findIndex(({ index }) => index === state.index)
  const rows = process.stdout.rows - 1
  const from = Math.max(0, Math.min(lines.length - rows, selected - Math.floor(rows / 2)))
  return lines
    .slice(from, from + rows)
    .map(({ text }, row) => at(row + 1, 1) + text)
    .join('')
}

const infoOf = (maxY: number, page: number) => {
  const { entry, screen } = current()
  if ('error' in entry) return `読めない: ${entry.error}。不要なら消せます: ${entry.dir}`
  const { branch, baseSha, headSha } = entry.run
  const source = `${branch || '（ブランチなし）'}  ${baseSha.slice(0, 7)}..${headSha.slice(0, 7)}`
  if (!screen) return `${state.notice}  ${source}`
  const regions = screen.diffRegions
  const passed = state.y >= maxY ? regions.length : regions.filter((y) => y <= state.y + page / 3 + 1).length
  const position = regions.length ? `（${passed}/${regions.length}）` : ''
  const notice = state.notice ? `${state.notice}  ` : ''
  return `${notice}${screen.key}  ${source}  差分 ${regions.length} か所${position}  縦 ${state.y}/${maxY}px`
}

const clearedScreen = () =>
  `${graphics('a=d,d=a,q=2')}\x1b[0m${Array.from({ length: process.stdout.rows }, (_, row) => `${at(row + 1, 1)}\x1b[K`).join('')}`

const labelOf = (side: Side, { status }: SavedScreen) =>
  state.mode === 'diff' && side === 'head' && status !== 'added' ? `${LABELS.head}（差分なし）` : LABELS[side]

const draw = () => {
  clearTimeout(state.timer)
  if (tooSmall()) {
    write(`\x1b[?2026h${clearedScreen()}${at(1, 1)}${fit('ターミナルを広げてください', process.stdout.columns)}\x1b[?2026l`)
    return
  }
  const { screen } = current()
  const { panes, rows, maxY, page } = layout()
  state.y = Math.max(0, Math.min(maxY, Math.round(state.y)))
  const views = panes.map((pane) => ({ pane, picture: pictureOf(pane.side, screen!) }))
  const wanted = views.flatMap(({ pane, picture }) =>
    'error' in picture
      ? []
      : tilesOf(pane, state.y, rows).map((tile) => ({ tile, data: picture.data, left: pane.left })),
  )
  const missing = wanted.filter(({ tile }) => !state.tiles.has(tile.key))
  const sizes = missing.map(({ tile }) => tile.width * tile.tilePx * 4)
  const batch = missing.filter(
    (_, index) => index === 0 || sizes.slice(0, index + 1).reduce((sum, size) => sum + size, 0) <= BYTES_PER_DRAW,
  )
  const removed = evict(
    new Set(wanted.map(({ tile }) => tile.key)),
    sizes.slice(0, batch.length).reduce((sum, size) => sum + size, 0),
  )
  const uploads = removed + batch.map(({ data, tile }) => upload(data, tile)).join('')
  const images = wanted
    .flatMap(({ tile, left }) => {
      const sent = state.tiles.get(tile.key)
      return sent ? [place(sent.id, tile, IMAGE_TOP, left)] : []
    })
    .join('')
  if (batch.length < missing.length) state.timer = setTimeout(draw, CONTINUE_MS)
  const titles = views
    .map(({ pane, picture }) => {
      const title = `${at(2, pane.left)}\x1b[1m${fit(labelOf(pane.side, screen!), pane.paneCols)}\x1b[0m`
      return 'error' in picture ? title + at(IMAGE_TOP, pane.left) + fit(`読めない: ${picture.error}`, pane.paneCols) : title
    })
    .join('')
  write(
    `\x1b[?2026h${uploads}${clearedScreen()}${listText()}` +
      at(1, LIST + 3) +
      fit(infoOf(maxY, page), process.stdout.columns - LIST - 3) +
      titles +
      images +
      `${at(process.stdout.rows, 1)}\x1b[2m${fit(HELP, process.stdout.columns - 1)}\x1b[0m\x1b[?2026l`,
  )
}

// #region 操作

const jump = (direction: 1 | -1, first = false) => {
  const offset = layout().page / 3
  const targets = (current().screen?.diffRegions ?? []).map((y) => Math.max(0, y - offset))
  const ahead = () =>
    direction > 0 ? targets.find((y) => y > state.y + 1) : targets.findLast((y) => y < state.y - 1)
  const target = first ? targets[0] : ahead()
  if (target !== undefined) {
    state.y = target
    return
  }
  if (!first) state.notice = 'これ以上の差分はありません'
}

const reset = () => {
  state.pictures.clear()
  state.y = 0
  state.flip = 'head'
  jump(1, true)
}

const select = (index: number) => {
  const next = Math.max(0, Math.min(items.length - 1, index))
  if (next === state.index) return
  state.index = next
  write(forget([...state.tiles.keys()]))
  reset()
}

const selectWork = (direction: 1 | -1) => {
  const entry = entries[entries.indexOf(current().entry) + direction]
  if (entry) select(firstItemOf(entry))
}

const sourceProblem = ({ gitDir, baseSha, headSha }: Run) => {
  if (!existsSync(gitDir)) return `リポジトリが見つかりません: ${gitDir}`
  const checks = [baseSha, headSha].map((sha) => spawnSync('git', [`--git-dir=${gitDir}`, 'cat-file', '-e', `${sha}^{commit}`]))
  const failed = checks.find(({ error }) => error)
  if (failed) return `git を実行できません: ${failed.error!.message}`
  return checks.some(({ status }) => status !== 0) ? 'コミットが手元にありません。git fetch を試してください' : undefined
}

const showSource = () => {
  const { entry } = current()
  if (!('run' in entry)) return
  const { gitDir, baseSha, headSha } = entry.run
  const problem = sourceProblem(entry.run)
  if (problem) {
    state.notice = problem
    return
  }
  leave()
  state.external = true
  const { status, stderr, error } = spawnSync(
    'git',
    [
      '--paginate',
      `--git-dir=${gitDir}`,
      '-c',
      'color.ui=always',
      'diff',
      '--no-ext-diff',
      '--stat',
      '--patch',
      baseSha,
      headSha,
      '--',
    ],
    { stdio: ['inherit', 'inherit', 'pipe'], encoding: 'utf8', env: { ...process.env, GIT_PAGER: 'less -R -+F' } },
  )
  enter()
  setTimeout(() => (state.external = false), 100)
  if (error) state.notice = `git を実行できません: ${error.message}`
  if (status) state.notice = `ソースの差分を出せません: ${stderr.trim().split('\n')[0] || `終了コード ${status}`}`
}

const openReport = () => {
  const { entry } = current()
  if (!('run' in entry)) return
  const report = join(entry.dir, REPORT_FILE)
  if (!existsSync(report)) {
    state.notice = `${REPORT_FILE} がありません`
    return
  }
  const command = process.platform === 'darwin' ? 'open' : 'xdg-open'
  const fail = (reason: string) => {
    state.notice = `レポートを開けません: ${reason}`
    if (state.entered) draw()
  }
  const child = spawn(command, [report], { stdio: 'ignore', detached: true })
  child.on('error', (error) => fail(error.message))
  child.on('exit', (code) => {
    if (code) fail(`${command} が終了コード ${code} で失敗しました`)
  })
  child.unref()
}

const flip = () => {
  state.flip = state.mode === 'flip' && state.flip === 'head' ? 'base' : 'head'
  state.mode = 'flip'
}
const scroll = (pages: number) => {
  state.y += layout().page * pages
}

const actions: Partial<Record<string, () => unknown>> = {
  '\x1b[A': () => select(state.index - 1),
  '\x1b[B': () => select(state.index + 1),
  '[': () => selectWork(-1),
  ']': () => selectWork(1),
  j: () => scroll(0.15),
  k: () => scroll(-0.15),
  d: () => scroll(0.8),
  u: () => scroll(-0.8),
  g: () => (state.y = 0),
  G: () => (state.y = layout().maxY),
  n: () => jump(1),
  p: () => jump(-1),
  1: () => (state.mode = 'side'),
  2: () => (state.mode = 'diff'),
  3: () => (state.mode = 'flip'),
  ' ': flip,
  s: showSource,
  o: openReport,
  q: quit,
  '\x03': quit,
}

const onInput = (data: Buffer) => {
  const tokens =
    data.toString().match(/\x1b\[<\d+;\d+;\d+[Mm]|\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b_[^\x1b]*\x1b\\|\x1bO.|\x1b.|[^\x1b]/g) ??
    []
  const handled = tokens.map((token) => {
    const wheel = token.match(/^\x1b\[<(64|65);/)
    const action = wheel ? () => scroll(wheel[1] === '65' ? 0.04 : -0.04) : actions[token]
    if (!action) return false
    state.notice = ''
    action()
    if (!tooSmall()) state.y = Math.max(0, Math.min(layout().maxY, state.y))
    return true
  })
  if (handled.includes(true)) draw()
}

const onResize = () => {
  state.cell = cellFromKernel() ?? state.cell
  write(forget([...state.tiles.keys()]))
  draw()
}

enter()
const { supported, cell } = await probe(temporary)
if (!supported || !cell) {
  leave()
  const reason = `画像: ${supported ? '対応' : '応答なし'}、文字サイズ: ${cell ? '取得' : '応答なし'}`
  const hint = process.env.HERDR_ENV
    ? 'herdr 0.7 系では ~/.config/herdr/config.toml の [experimental] に kitty_graphics = true を足し、herdr server reload-config を実行してから、つなぎ直して新しいペインで開いてください。直らなければ、herdr を通さず Ghostty で開いてください'
    : 'Kitty graphics protocol に対応したターミナル（Ghostty など）で、tmux などを通さずに開いてください'
  console.error(`このターミナルでは画像を表示できません（${reason}）。${hint}`)
  process.exit(1)
}
state.cell = cell
reset()
process.stdin.on('data', onInput)
process.stdout.on('resize', onResize)
draw()
