import { readdir, readFile } from 'node:fs/promises'
import { join, sep } from 'node:path'
import pixelmatch from 'pixelmatch'
import { PNG } from 'pngjs'
import { config } from './config.ts'

export type ComparisonStatus = 'unchanged' | 'changed' | 'added' | 'removed'

export type Size = { width: number; height: number }

export type Comparison = {
  key: string
  status: ComparisonStatus
  diffPixels: number
  diffRatio: number
  width: number
  height: number
  sizeChanged: boolean
  diffRegions: number[]
  baselineSize?: Size
  currentSize?: Size
}

export type CompareReport = {
  generatedAt: string
  total: number
  changed: number
  added: number
  removed: number
  unchanged: number
  comparisons: Comparison[]
  diffImages: Map<string, Buffer>
}

export type CompareInput = {
  baselineDir: string
  currentDir: string
  minDiffPixels: number
  colorThreshold: number
}

/** 一致した画面を除き、見落としの影響が大きい順（追加・削除、差分の割合が大きい変更）に並べて返す。 */
export const differencesOf = ({ comparisons }: CompareReport) =>
  comparisons
    .filter(({ status }) => status !== 'unchanged')
    .sort(
      (a, b) =>
        Number(a.status === 'changed') - Number(b.status === 'changed') || b.diffRatio - a.diffRatio,
    )

export async function compareAll({
  baselineDir,
  currentDir,
  minDiffPixels,
  colorThreshold,
}: CompareInput): Promise<CompareReport> {
  const [baselineKeys, currentKeys] = await Promise.all([
    listPngKeys(baselineDir),
    listPngKeys(currentDir),
  ])
  if (currentKeys.size === 0) {
    throw new Error(`撮影結果が 1 枚もありません: ${currentDir}`)
  }

  const keys = [...new Set([...baselineKeys, ...currentKeys])].sort()
  const results = await Array.fromAsync(keys, (key) =>
    compareOne({
      key,
      baselineDir,
      currentDir,
      baselineKeys,
      currentKeys,
      minDiffPixels,
      colorThreshold,
    }),
  )
  const comparisons = results.map(({ comparison }) => comparison)

  const countOf = (status: ComparisonStatus) =>
    comparisons.filter((comparison) => comparison.status === status).length

  return {
    generatedAt: new Date().toISOString(),
    total: comparisons.length,
    changed: countOf('changed'),
    added: countOf('added'),
    removed: countOf('removed'),
    unchanged: countOf('unchanged'),
    comparisons,
    diffImages: new Map(
      results.flatMap(({ comparison, diffImage }) =>
        diffImage ? [[comparison.key, diffImage] as const] : [],
      ),
    ),
  }
}

type CompareOneInput = CompareInput & {
  key: string
  baselineKeys: Set<string>
  currentKeys: Set<string>
}

type CompareOneResult = { comparison: Comparison; diffImage?: Buffer }

async function compareOne(input: CompareOneInput): Promise<CompareOneResult> {
  const inBaseline = input.baselineKeys.has(input.key)
  const inCurrent = input.currentKeys.has(input.key)

  if (!inBaseline || !inCurrent) {
    const directory = inCurrent ? input.currentDir : input.baselineDir
    const image = await readPng(join(directory, `${input.key}.png`))
    return {
      comparison: {
        key: input.key,
        status: inCurrent ? 'added' : 'removed',
        diffPixels: 0,
        diffRatio: 0,
        width: image.width,
        height: image.height,
        sizeChanged: false,
        diffRegions: [],
        [inCurrent ? 'currentSize' : 'baselineSize']: sizeOf(image),
      },
    }
  }

  const baseline = await readPng(join(input.baselineDir, `${input.key}.png`))
  const current = await readPng(join(input.currentDir, `${input.key}.png`))
  const width = Math.max(baseline.width, current.width)
  const height = Math.max(baseline.height, current.height)
  const diff = new PNG({ width, height })
  const diffPixels = pixelmatch(
    pad(baseline, width, height).data,
    pad(current, width, height).data,
    diff.data,
    width,
    height,
    {
      threshold: input.colorThreshold,
      includeAA: config.pixelmatchIncludeAA,
      diffMask: true,
      diffColor: [...config.diffColor],
    },
  )

  const sizeChanged = baseline.width !== current.width || baseline.height !== current.height
  const changed = sizeChanged || diffPixels > input.minDiffPixels

  return {
    comparison: {
      key: input.key,
      status: changed ? 'changed' : 'unchanged',
      diffPixels,
      diffRatio: diffPixels / (width * height),
      width,
      height,
      sizeChanged,
      diffRegions: changed ? regionStartsOf(diff) : [],
      baselineSize: sizeOf(baseline),
      currentSize: sizeOf(current),
    },
    diffImage: changed ? PNG.sync.write(diff) : undefined,
  }
}

async function listPngKeys(dir: string) {
  const images = (await readdir(dir, { recursive: true })).filter((name) => /\.png$/i.test(name))
  const unsupported = images.filter((name) => name.includes(sep) || !name.endsWith('.png'))
  if (unsupported.length > 0) {
    throw new Error(`比較できない置き方の画像があります（直下の .png だけを比べる）: ${join(dir, unsupported[0])} など ${unsupported.length} 件`)
  }
  return new Set(images.map((name) => name.slice(0, -4)))
}

const REGION_GAP = 40

/** 差分の画素がある行をまとまりに区切り、各まとまりが始まる行を返す。 */
function regionStartsOf({ data, width, height }: PNG) {
  const rows = Array.from({ length: height }, (_, y) => y).filter((y) =>
    data.subarray(y * width * 4, (y + 1) * width * 4).some((value, i) => i % 4 === 3 && value > 0),
  )
  return rows.filter((y, i) => i === 0 || y - rows[i - 1] > REGION_GAP)
}

const sizeOf = ({ width, height }: PNG): Size => ({ width, height })

async function readPng(path: string) {
  try {
    return PNG.sync.read(await readFile(path))
  } catch (error) {
    throw new Error(`PNG を読めません: ${path}`, { cause: error })
  }
}

function pad(image: PNG, width: number, height: number) {
  if (image.width === width && image.height === height) return image
  const padded = new PNG({ width, height, fill: true })
  PNG.bitblt(image, padded, 0, 0, image.width, image.height, 0, 0)
  return padded
}
