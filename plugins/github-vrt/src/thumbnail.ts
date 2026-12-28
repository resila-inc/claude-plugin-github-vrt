import { PNG } from 'pngjs'

const HEIGHT = 108
const NARROW_WIDTH = 600
const PIXEL_DENSITY = 2
const RATIO = { wide: 4 / 3, narrow: 3 / 4 }
const CHANNELS = [0, 1, 2, 3]

/** 画像の上端から縦横比に合わせて切り出し、縮小した PNG を返す。幅の狭い画面は縦長に切り出す。 */
export function createThumbnail(source: Buffer): Buffer {
  const image = PNG.sync.read(source)
  const ratio = ratioOf(image.width)
  const cropped = Math.min(image.height, Math.round(image.width / ratio))
  const scale = Math.min(1, HEIGHT / (image.width / ratio))
  const thumbnail = new PNG({
    width: Math.max(1, Math.round(image.width * scale)),
    height: Math.max(1, Math.round(cropped * scale)),
  })
  const columns = spans(thumbnail.width, image.width)
  const sums = new Float64Array(CHANNELS.length)
  for (const [y, rows] of spans(thumbnail.height, cropped).entries()) {
    for (const [x, column] of columns.entries()) {
      writeAverage(thumbnail, (y * thumbnail.width + x) * 4, { image, columns: column, rows, sums })
    }
  }
  return PNG.sync.write(thumbnail)
}

const ratioOf = (width: number) => (width < NARROW_WIDTH ? RATIO.narrow : RATIO.wide)

/** 元の画像の幅から、サムネイルを表示する幅を求める。 */
export const thumbnailWidth = (width: number) => (HEIGHT / PIXEL_DENSITY) * ratioOf(width)

/** 長さ total の並びを length 個に分け、区画ごとの元の位置を返す。 */
const spans = (length: number, total: number) =>
  Array.from({ length }, (_, index) => {
    const start = Math.floor((index * total) / length)
    const size = Math.max(1, Math.floor(((index + 1) * total) / length) - start)
    return Array.from({ length: size }, (_, offset) => start + offset)
  })

type Area = { image: PNG; columns: number[]; rows: number[]; sums: Float64Array }

/** 元の画像の区画の平均色を、出力画像の offset の画素に書き込む。sums は作業領域として使い回す。 */
const writeAverage = (target: PNG, offset: number, { image, columns, rows, sums }: Area) => {
  sums.fill(0)
  for (const y of rows) {
    for (const x of columns) {
      const source = (y * image.width + x) * 4
      for (const channel of CHANNELS) sums[channel] += image.data[source + channel]
    }
  }
  for (const channel of CHANNELS) {
    target.data[offset + channel] = Math.round(sums[channel] / (rows.length * columns.length))
  }
}
