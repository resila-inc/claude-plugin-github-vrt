import { spawnSync } from 'node:child_process'
import { writeFileSync, writeSync } from 'node:fs'
import { join } from 'node:path'

/** 端末の 1 文字の大きさ（px）。 */
export type Cell = { width: number; height: number }

/** 画像 1 枚を表示する面。rowPx は端末の 1 行にあたる画像の縦 px。 */
export type Pane = { side: string; width: number; height: number; cols: number; rowPx: number; shrink: number }

/**
 * 面を 8 行ずつに区切った断片と、そのうち画面に見える行の範囲（from から to）。
 * startPx と sourcePx は元の画像の範囲、width と tilePx は 1/shrink に縮めて送る画素の大きさ。
 */
export type Tile = {
  key: string
  width: number
  cols: number
  startPx: number
  sourcePx: number
  sourceWidth: number
  shrink: number
  tilePx: number
  from: number
  to: number
  row: number
}

export const TILE_ROWS = 8
const STAMP_BITS = 24
const WRITE_WAIT_MS = 2
const WRITE_WAIT_LIMIT = 2500
const PROBE_TIMEOUT_MS = 1500
const PROBE_ID = 31
const WINSIZE_REQUEST: Partial<Record<NodeJS.Platform, string>> = { darwin: '0x40087468', linux: '0x5413' }

/** 端末への命令として解釈される C0・DEL・C1 の制御文字を除く。 */
export const clean = (text: string) => text.replace(/[\u0000-\u001f\u007f-\u009f]/g, '')

const widthOf = (char: string) => {
  if (/[\p{Mn}\p{Me}\u200b-\u200f]/u.test(char)) return 0
  return /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1f64f}\u{1f900}-\u{1f9ff}\u{20000}-\u{3fffd}]/u.test(
    char,
  )
    ? 2
    : 1
}

/** 制御文字を除いたうえで、表示幅がちょうど width 桁になるように切るか空白で埋める。 */
export const fit = (text: string, width: number) => {
  const fitted = [...clean(text)].reduce(
    (line, char) =>
      line.full || line.used + widthOf(char) > width
        ? { ...line, full: true }
        : { text: line.text + char, used: line.used + widthOf(char), full: false },
    { text: '', used: 0, full: false },
  )
  return fitted.text + ' '.repeat(Math.max(0, width - fitted.used))
}

export const at = (row: number, col: number) => `\x1b[${row};${col}H`

/** Kitty graphics の命令。 */
export const graphics = (control: string, payload = '') => `\x1b_G${control}${payload ? `;${payload}` : ''}\x1b\\`

const pathPayload = (path: string) => Buffer.from(path).toString('base64')

/** RGBA の一時ファイルをパスで渡して、画像を端末に送る。 */
export const transmit = (id: number, width: number, height: number, path: string) =>
  graphics(`a=t,t=f,f=32,s=${width},v=${height},i=${id},q=2`, pathPayload(path))

/** 送信済みの断片のうち、見える範囲を left 桁目に置く。 */
export const place = (id: number, { width, cols, tilePx, from, to, row }: Tile, top: number, left: number) => {
  const y = Math.round((from * tilePx) / TILE_ROWS)
  const h = Math.round((to * tilePx) / TILE_ROWS) - y
  return at(top + row, left) + graphics(`a=p,i=${id},p=1,x=0,y=${y},w=${width},h=${h},c=${cols},r=${to - from},C=1,q=2`)
}

/** 縦に scroll px 送った面の、rows 行に見える断片。 */
export const tilesOf = ({ side, width, height, cols, rowPx, shrink }: Pane, scroll: number, rows: number): Tile[] => {
  const total = Math.ceil(height / rowPx)
  const top = Math.min(Math.round(scroll / rowPx), total)
  const bottom = Math.min(top + rows, total)
  const first = Math.floor(top / TILE_ROWS)
  return Array.from({ length: Math.max(0, Math.ceil(bottom / TILE_ROWS) - first) }, (_, offset) => {
    const index = first + offset
    const startRow = index * TILE_ROWS
    const startPx = Math.round(startRow * rowPx)
    const sourcePx = Math.round((startRow + TILE_ROWS) * rowPx) - startPx
    const from = Math.max(top, startRow) - startRow
    const to = Math.min(bottom, startRow + TILE_ROWS) - startRow
    return {
      key: `${side}:${cols}:${shrink}:${index}`,
      width: Math.floor(width / shrink),
      tilePx: Math.max(1, Math.round(sourcePx / shrink)),
      sourceWidth: width,
      startPx,
      sourcePx,
      shrink,
      cols,
      from,
      to,
      row: startRow + from - top,
    }
  })
}

/** 先頭 8 画素の RGB の最下位ビットへ通し番号を埋め、断片ごとに中身を変える。 */
const stamp = (pixels: Buffer, id: number) =>
  Array.from({ length: STAMP_BITS }, (_, bit) => bit).forEach((bit) => {
    const offset = Math.floor(bit / 3) * 4 + (bit % 3)
    pixels[offset] = (pixels[offset]! & 0xfe) | ((id >> bit) & 1)
  })

/** 元の画素を shrink 四方ずつ平均して縮める。 */
const shrunk = (source: Buffer, { width, tilePx, sourcePx, sourceWidth, shrink }: Tile) => {
  const pixels = Buffer.alloc(width * tilePx * 4)
  const area = shrink * shrink
  const offsets = Array.from({ length: area }, (_, i) => (Math.floor(i / shrink) * sourceWidth + (i % shrink)) * 4)
  pixels.forEach((_, index) => {
    const pixel = index >> 2
    const row = Math.min(sourcePx - shrink, Math.floor((Math.floor(pixel / width) * sourcePx) / tilePx))
    const origin = (Math.max(0, row) * sourceWidth + (pixel % width) * shrink) * 4 + (index & 3)
    pixels[index] = Math.round(offsets.reduce((sum, offset) => sum + (source[origin + offset] ?? 0), 0) / area)
  })
  return pixels
}

/** 画像から断片の画素を切り出す。画像の下端より先は透明になる。 */
export const tilePixels = (data: Buffer, tile: Tile, id: number) => {
  const { sourceWidth, startPx, sourcePx } = tile
  const source = Buffer.alloc(sourceWidth * sourcePx * 4)
  data.copy(source, 0, startPx * sourceWidth * 4, (startPx + sourcePx) * sourceWidth * 4)
  const pixels = tile.shrink === 1 ? source : shrunk(source, tile)
  stamp(pixels, id)
  return pixels
}

/** 標準出力へ書き切る。端末がもう無いなど書けない場合は、例外にせず諦める。 */
export const write = (text: string) => {
  const bytes = Buffer.from(text)
  const wait = new Int32Array(new SharedArrayBuffer(4))
  const cursor = { offset: 0, waited: 0 }
  while (cursor.offset < bytes.length && cursor.waited < WRITE_WAIT_LIMIT) {
    try {
      cursor.offset += writeSync(1, bytes, cursor.offset)
      cursor.waited = 0
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EAGAIN') return
      cursor.waited += 1
      Atomics.wait(wait, 0, 0, WRITE_WAIT_MS)
    }
  }
}

/** ioctl で文字の大きさを調べる。端末が px を返さなければ undefined。 */
export const cellFromKernel = (): Cell | undefined => {
  const request = WINSIZE_REQUEST[process.platform]
  if (!request) return undefined
  const { stdout } = spawnSync(
    'perl',
    ['-e', `my $b = "\\0" x 8; ioctl(STDIN, ${request}, $b); print join(",", unpack("S4", $b))`],
    { stdio: ['inherit', 'pipe', 'ignore'], encoding: 'utf8' },
  )
  const [rows = 0, cols = 0, width = 0, height = 0] = (stdout ?? '').split(',').map(Number)
  return rows > 0 && cols > 0 && width > 0 && height > 0 ? { width: width / cols, height: height / rows } : undefined
}

/** 画像の表示に対応するかと文字の大きさを端末に尋ねる。raw モードで呼ぶ。 */
export const probe = (directory: string) =>
  new Promise<{ supported: boolean; cell: Cell | undefined }>((resolve) => {
    const reply: string[] = []
    const finish = () => {
      clearTimeout(timer)
      process.stdin.off('data', collect)
      const text = reply.join('')
      const size = text.match(/\x1b\[6;(\d+);(\d+)t/)
      const cell = size ? { height: Number(size[1]), width: Number(size[2]) } : undefined
      resolve({
        supported: text.includes(`\x1b_Gi=${PROBE_ID};OK`),
        cell: cell && cell.width > 0 && cell.height > 0 ? cell : cellFromKernel(),
      })
    }
    const collect = (data: Buffer) => {
      reply.push(data.toString())
      if (/\x1b\[\?[\d;]*c/.test(reply.join(''))) finish()
    }
    const timer = setTimeout(finish, PROBE_TIMEOUT_MS)
    process.stdin.on('data', collect)
    const path = join(directory, 'probe.rgb')
    writeFileSync(path, Buffer.alloc(3))
    write(`${graphics(`i=${PROBE_ID},s=1,v=1,a=q,t=f,f=24`, pathPayload(path))}\x1b[16t\x1b[c`)
  })
