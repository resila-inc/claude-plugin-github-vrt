import { createHash } from 'node:crypto'
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type Comparison, type CompareReport, type ComparisonStatus, differencesOf } from './compare.ts'
import { config } from './config.ts'
import { describeChange, groupByScreen, nameOf, type Screen } from './describe.ts'

export type CommentInput = {
  report: CompareReport
  baselineDir: string
  currentDir: string
  outDir: string
}

const SIDES = {
  before: { label: '変更前', directory: 'baselineDir' },
  after: { label: '変更後', directory: 'currentDir' },
} as const

const PICTURES: Record<ComparisonStatus, readonly (keyof typeof SIDES)[]> = {
  changed: ['before', 'after'],
  added: ['after'],
  removed: ['before'],
  unchanged: [],
}

const escapeName = (value: string) =>
  value.replace(/[^\p{L}\p{N} -]/gu, (character) => `&#${character.codePointAt(0)};`)

const imageName = (index: number) => `${String(index + 1).padStart(2, '0')}.png`

/** GitHub のコミットの画面で、その画像の差分の位置を指すリンク。変更前と変更後が揃うときだけ返す。 */
const compareLink = ({ status }: Comparison, index: number) => {
  if (status !== 'changed') return ''
  const anchor = createHash('sha256').update(imageName(index)).digest('hex')
  return ` <a href="%COMPARE_URL%#diff-${anchor}">比較を開く</a>`
}

const table = ({ status }: Comparison, index: number) => {
  const sides = PICTURES[status]
  return [
    `| ${sides.map((side) => SIDES[side].label).join(' | ')} |`,
    `|${sides.map(() => '---').join('|')}|`,
    `| ${sides.map((side) => `![${SIDES[side].label}](./${side}/${imageName(index)})`).join(' | ')} |`,
  ].join('\n')
}

const variant = (comparison: Comparison, index: number, folded: boolean) => {
  const { size } = nameOf(comparison)
  const name = (tag: (value: string) => string) => (size ? `${tag(`<code>${escapeName(size)}</code>`)} ` : '')
  if (!folded) {
    return `${name((value) => `**${value}**`)}${describeChange(comparison)}${compareLink(comparison, index)}\n\n${table(comparison, index)}`
  }
  const summary = `${name((value) => `<b>${value}</b>`)}${describeChange(comparison)}${compareLink(comparison, index)}`
  return `<details><summary>${summary}</summary>\n\n${table(comparison, index)}\n\n</details>`
}

const sections = (screens: Screen[]) => {
  const ordered = screens.flatMap(({ variants }) => variants)
  return screens.flatMap(({ name, variants }) => [
    `#### <code>${escapeName(name)}</code>`,
    ...variants.map((comparison, position) =>
      variant(comparison, ordered.indexOf(comparison), position > 0),
    ),
  ])
}

const markdown = ({ total }: CompareReport, screens: Screen[], count: number) => {
  if (count === 0) {
    return ['### 画面の変更: なし', `${total} 枚を比べ、変わった画面はありませんでした。`]
  }
  const omitted = count - config.commentLimit
  return [
    `### 画面の変更: ${total} 枚のうち ${count} 枚`,
    '**[拡大・重ね合わせ・差分の色付けで見る](%REPORT_URL%)**',
    ...sections(screens),
    ...(omitted > 0 ? [`ほか ${omitted} 枚はレポートで見られます。`] : []),
  ]
}

/** PR コメントの本文 comment.md と、本文が参照する画像（before/ と after/ に同じ名前）を outDir に書き出す。 */
export async function writeComment(input: CommentInput): Promise<void> {
  const differences = differencesOf(input.report)
  const screens = groupByScreen(differences.slice(0, config.commentLimit))
  await Promise.all(
    Object.keys(SIDES).map((side) => mkdir(join(input.outDir, side), { recursive: true })),
  )
  await Promise.all(
    screens
      .flatMap(({ variants }) => variants)
      .flatMap((comparison, index) =>
        PICTURES[comparison.status].map((side) =>
          copyFile(
            join(input[SIDES[side].directory], `${comparison.key}.png`),
            join(input.outDir, side, imageName(index)),
          ),
        ),
      ),
  )
  const blocks = markdown(input.report, screens, differences.length)
  await writeFile(join(input.outDir, 'comment.md'), `${blocks.join('\n\n')}\n`)
}
