import { existsSync } from 'node:fs'
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { writeComment } from './comment.ts'
import { compareAll, type Comparison, differencesOf } from './compare.ts'
import { config } from './config.ts'
import { openRun } from './open.ts'
import { renderReport } from './report.ts'
import { saveRun, type SaveRunInput } from './save-run.ts'

const USAGE = `使い方:
  node vrt.mjs --base ディレクトリ --head ディレクトリ --out ファイル.html
    [--title 見出し] [--min-diff-pixels ${config.minDiffPixels}] [--color-threshold ${config.colorThreshold}] [--comment ディレクトリ]
    [--save --base-sha SHA --head-sha SHA [--pr 番号] [--repo-dir ディレクトリ] [--open]]

  2 つのディレクトリの同じ名前の PNG を比べ、差分のある画面だけを 1 ファイルの HTML にまとめる。
  標準出力は要約だけ。画像を開かずに、どの画面がどれだけ変わったかを判断できる

  比べるのは直下の .png だけ。サブディレクトリの画像や .PNG があれば失敗にする
  色は既定では少しでも違えば差分に数える。サイズの変化は、画素数にかかわらず変更に数える
  --min-diff-pixels: この画素数以下の差分は、描画の揺らぎとして変更に数えない
  --color-threshold: 無視する色の差（0〜1）。描画の揺らぎで色がわずかに変わる環境で上げる
  --out に前回のファイルがあれば、比較の前に消す（失敗時に古い結果を残さない）
  --comment: PR コメントの本文 comment.md と画像を書き出す。空でないディレクトリなら失敗にする
  --save: 結果を保存する（$GITHUB_VRT_STATE_DIR/runs、
    $XDG_STATE_HOME/github-vrt/runs、~/.local/state/github-vrt/runs の順に決める）。同じ PR かブランチの
    前回分と、新しい順で 20 件を超える分は消す。保存に失敗しても終了コードは変えない
  --base-sha・--head-sha: 比べたコミット（7〜40 桁の 16 進）。--save では必須
  --pr: PR 番号。--repo-dir: 対象のリポジトリ（既定はカレント）
  --open: 保存した比較をブラウザの一覧画面に出す。--save が必須。画面を開いていれば新着が出て、
    無ければ既定のブラウザで開く（GITHUB_VRT_BROWSER で、開くのに使う実行ファイルを指定できる）。
    CI と SSH の接続先では、GITHUB_VRT_BROWSER が無ければ何も表示しない。表示に失敗しても終了コードは変えない
  PR へ載せる: gh pr-artifact publish <PR> 'ファイル.html#VRT'`

const STATUS_LABELS = { changed: '変更', added: '追加', removed: '削除', unchanged: '一致' } as const

const fail = (message: string): never => {
  console.error(message)
  process.exit(1)
}

const describe = ({ key, status, diffPixels, diffRatio, sizeChanged }: Comparison) => {
  const amount = status === 'changed' ? ` ${(diffRatio * 100).toFixed(2)}% (${diffPixels}px)` : ''
  return `  ${STATUS_LABELS[status]} ${key}${amount}${sizeChanged ? ' サイズ変化あり' : ''}`
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error))

const trySave = async (input: SaveRunInput) => {
  try {
    const destination = await saveRun(input)
    console.log(`保存: ${destination}`)
    return destination
  } catch (error) {
    console.error(`保存に失敗: ${messageOf(error)}`)
    return undefined
  }
}

const tryOpen = async (destination: string) => {
  try {
    await openRun(basename(destination))
  } catch (error) {
    console.error(`表示に失敗: ${messageOf(error)}`)
  }
}

const parseSaveOptions = ({
  pr,
  'base-sha': baseSha,
  'head-sha': headSha,
  'repo-dir': repoDir,
}: Partial<Record<'pr' | 'base-sha' | 'head-sha' | 'repo-dir', string>>) => {
  if (pr !== undefined && !/^\d+$/.test(pr)) fail('--pr は数字で指定する')
  const sha = (name: string, value = '') =>
    /^[0-9a-f]{7,40}$/i.test(value) ? value : fail(`${name} は 7〜40 桁の 16 進で指定する`)
  return {
    pullRequest: pr === undefined ? undefined : Number(pr),
    baseSha: sha('--base-sha', baseSha),
    headSha: sha('--head-sha', headSha),
    repoDir: resolve(repoDir ?? '.'),
  }
}

const { values } = parseArgs({
  options: {
    base: { type: 'string' },
    head: { type: 'string' },
    out: { type: 'string' },
    comment: { type: 'string' },
    title: { type: 'string', default: 'VRT' },
    'min-diff-pixels': { type: 'string', default: String(config.minDiffPixels) },
    'color-threshold': { type: 'string', default: String(config.colorThreshold) },
    help: { type: 'boolean', default: false },
    save: { type: 'boolean', default: false },
    open: { type: 'boolean', default: false },
    pr: { type: 'string' },
    'base-sha': { type: 'string' },
    'head-sha': { type: 'string' },
    'repo-dir': { type: 'string' },
  },
})
if (values.help) {
  console.log(USAGE)
  process.exit(0)
}

const baselineDir = resolve(values.base ?? fail(USAGE))
const currentDir = resolve(values.head ?? fail(USAGE))
const outFile = resolve(values.out ?? fail(USAGE))
await rm(outFile, { force: true })
const commentDir = values.comment === undefined ? undefined : resolve(values.comment)
if (commentDir && existsSync(commentDir) && (await readdir(commentDir)).length > 0) {
  fail(`--comment のディレクトリが空でない: ${commentDir}`)
}
const minDiffPixels = Number(values['min-diff-pixels'])
if (!(minDiffPixels >= 0)) fail('--min-diff-pixels は 0 以上の数で指定する')
const colorThreshold = Number(values['color-threshold'])
if (!(colorThreshold >= 0 && colorThreshold <= 1)) fail('--color-threshold は 0 以上 1 以下の数で指定する')
if (values.open && !values.save) fail('--open は --save と一緒に指定する')
const saveOptions = values.save ? parseSaveOptions(values) : undefined
for (const dir of [baselineDir, currentDir]) {
  if (!existsSync(dir)) fail(`ディレクトリが無い: ${dir}`)
}

try {
  const report = await compareAll({ baselineDir, currentDir, minDiffPixels, colorThreshold })
  const html = await renderReport({ report, baselineDir, currentDir, title: values.title })
  await mkdir(dirname(outFile), { recursive: true })
  await writeFile(outFile, html)
  if (commentDir) await writeComment({ report, baselineDir, currentDir, outDir: commentDir })

  const differences = differencesOf(report)
  const omitted = (limit: number, place: string) =>
    differences.length > limit ? [`  ${place}では ${differences.length - limit} 件を省略`] : []
  console.log(
    [
      `${report.total} 画面中 変更 ${report.changed}・追加 ${report.added}・削除 ${report.removed}・一致 ${report.unchanged}`,
      ...differences.slice(0, config.summaryLimit).map(describe),
      ...omitted(config.summaryLimit, 'この一覧'),
      ...omitted(config.reportLimit, 'レポート'),
      `レポート: ${outFile}（${(Buffer.byteLength(html) / 1024 / 1024).toFixed(1)}MB）`,
    ].join('\n'),
  )
  if (saveOptions) {
    const input = { ...saveOptions, report, baselineDir, currentDir, reportFile: outFile, title: values.title }
    const destination = await trySave(input)
    if (destination && values.open) await tryOpen(destination)
  }
} catch (error) {
  console.error(`比較に失敗: ${messageOf(error)}`)
  process.exitCode = 1
}
