import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { type Comparison, type CompareReport, type ComparisonStatus, differencesOf } from './compare.ts'
import { config } from './config.ts'
import { describeChange, groupByScreen, nameOf, percent, type Screen } from './describe.ts'
import { escapeHtml } from './page.ts'
import { clientScript, VIEWER } from './viewer.ts'
import { STYLE } from './style.ts'
import { createThumbnail, thumbnailWidth } from './thumbnail.ts'

export type ReportInput = {
  report: CompareReport
  baselineDir: string
  currentDir: string
  title: string
}

type Images = Record<string, string>

const LAYERS: readonly {
  name: string
  read: (input: ReportInput, key: string) => Promise<Buffer>
  statuses: readonly ComparisonStatus[]
}[] = [
  {
    name: 'base',
    read: ({ baselineDir }, key) => readFile(join(baselineDir, `${key}.png`)),
    statuses: ['changed', 'removed'],
  },
  {
    name: 'head',
    read: ({ currentDir }, key) => readFile(join(currentDir, `${key}.png`)),
    statuses: ['changed', 'added'],
  },
  { name: 'diff', read: readDiffImage, statuses: ['changed'] },
  {
    name: 'thumbnail',
    read: async ({ baselineDir, currentDir, report }, key) => {
      const removed = report.comparisons.some((item) => item.key === key && item.status === 'removed')
      return createThumbnail(await readFile(join(removed ? baselineDir : currentDir, `${key}.png`)))
    },
    statuses: ['changed', 'added', 'removed'],
  },
]

async function readDiffImage({ report }: ReportInput, key: string) {
  const image = report.diffImages.get(key)
  if (!image) throw new Error(`差分画像がありません: ${key}`)
  return image
}

async function readImages(input: ReportInput, shown: Comparison[]): Promise<Images> {
  const entries = await Promise.all(
    LAYERS.flatMap((layer) =>
      shown
        .filter((comparison) => layer.statuses.includes(comparison.status))
        .map(async ({ key }) => {
          const image = await layer.read(input, key)
          return [`${layer.name}/${key}`, `data:image/png;base64,${image.toString('base64')}`]
        }),
    ),
  )
  return Object.fromEntries(entries)
}

/** 差分のある画面だけを画像ごと埋め込んだ、1 ファイルで完結する HTML を返す。 */
export async function renderReport(input: ReportInput): Promise<string> {
  const differences = differencesOf(input.report)
  const shown = differences.slice(0, config.reportLimit)
  const images = await readImages(input, shown)
  return html(input.title, input.report, shown, images, differences.length - shown.length)
}

const fullNameOf = (comparison: Comparison) => Object.values(nameOf(comparison)).filter(Boolean).join(' ')

const picture = (
  comparison: Comparison,
  images: Images,
  { layer, caption }: { layer: 'base' | 'head'; caption: string },
) => {
  const size = layer === 'base' ? comparison.baselineSize : comparison.currentSize
  const width = ((size?.width ?? comparison.width) / comparison.width) * 100
  const highlight =
    layer === 'head' && comparison.status === 'changed'
      ? `<img class="diff" data-layer="diff" src="${images[`diff/${comparison.key}`]}" alt="">`
      : ''
  return `<figure>
  <figcaption>${caption}</figcaption>
  <button class="zoom" data-view="${layer}" aria-label="${escapeHtml(`${fullNameOf(comparison)} の${caption}を拡大`)}">
    <img data-layer="${layer}" style="width:${width}%" src="${images[`${layer}/${comparison.key}`]}" alt="">${highlight}
  </button>
</figure>`
}

const PICTURES: Record<ComparisonStatus, readonly { layer: 'base' | 'head'; caption: string }[]> = {
  changed: [
    { layer: 'base', caption: '変更前' },
    { layer: 'head', caption: '変更後' },
  ],
  added: [{ layer: 'head', caption: '変更後' }],
  removed: [{ layer: 'base', caption: '変更前' }],
  unchanged: [],
}

const FLAT_RATIO = 3

/** 左右に並べると縮みすぎる横長の画像。 */
const isFlat = ({ width, height }: Comparison) => width / height >= FLAT_RATIO

const labelOf = (name: string) => name.replaceAll('__', ' · ')

const anchorOf = ({ key }: Comparison) => `image-${encodeURIComponent(key)}`

const icon = (path: string) =>
  `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${path}</svg>`

const MODES = [
  {
    value: 'side',
    label: '並べる',
    icon: icon('<rect x="1.5" y="2.5" width="5" height="11" rx="1"/><rect x="9.5" y="2.5" width="5" height="11" rx="1"/>'),
  },
  {
    value: 'diff',
    label: '差分のみ',
    icon: icon('<rect x="2" y="1.5" width="12" height="13" rx="1.5"/><path d="M8 4v4M6 6h4M6 11.5h4"/>'),
  },
  {
    value: 'overlay',
    label: '重ねる',
    icon: icon('<rect x="1.5" y="1.5" width="9" height="9" rx="1"/><rect x="5.5" y="5.5" width="9" height="9" rx="1"/>'),
  },
] as const

const FADE = `this.closest('.variant').style.setProperty('--fade', this.value / 100)`

const modeSwitch = (comparison: Comparison) => `
<label class="fade">変更前<input type="range" min="0" max="100" value="50" aria-label="変更後の濃さ" oninput="${escapeHtml(FADE)}">変更後</label>
<div class="segments icons" role="radiogroup" aria-label="${escapeHtml(`${fullNameOf(comparison)} の表示`)}">${MODES.map(
  ({ value, label, icon }) =>
    `<label title="${label}"><input type="radio" name="mode-${escapeHtml(anchorOf(comparison))}" value="${value}" aria-label="${label}"${value === 'side' ? ' checked' : ''}><span>${icon}</span></label>`,
).join('')}</div>`

const variant = (comparison: Comparison, images: Images) => `
<div class="variant${isFlat(comparison) ? ' flat' : ''}" id="${escapeHtml(anchorOf(comparison))}" tabindex="-1" data-key="${escapeHtml(comparison.key)}" data-status="${comparison.status}">
  <div class="variant-bar">
    <p class="variant-name"><b>${escapeHtml(labelOf(nameOf(comparison).size))}</b><span>${describeChange(comparison)}</span></p>
    ${comparison.status === 'changed' ? modeSwitch(comparison) : ''}
  </div>
  <div class="pictures" style="--picture:${comparison.width}px">${PICTURES[comparison.status]
    .map((side) => picture(comparison, images, side))
    .join('')}</div>
</div>`

const section = ({ name, variants }: Screen, images: Images) => `
<section class="screen">
  <h2>${escapeHtml(name)}</h2>
  ${variants.map((comparison) => variant(comparison, images)).join('')}
</section>`

const TOGGLE_NAV = `
const header = document.querySelector('header')
document.documentElement.style.setProperty('--header', header.offsetHeight + 'px')
document.body.classList.toggle('nav-toggled')
this.setAttribute('aria-expanded', String(getComputedStyle(document.getElementById('nav')).display !== 'none'))`

const JUMP = `
const target = event.target.closest('[data-jump]')
if (target) {
  if (getComputedStyle(this).position === 'fixed') document.querySelector('.nav-toggle').click()
  this.querySelector('[aria-current]')?.removeAttribute('aria-current')
  target.setAttribute('aria-current', 'true')
  const image = document.getElementById(target.dataset.jump)
  const destination = image.previousElementSibling.matches('h2') ? image.parentElement : image
  destination.style.scrollMarginTop = destination === image ? '8px' : '-16px'
  image.focus({ preventScroll: true })
  destination.scrollIntoView()
}`

const NAV_TOGGLE = `
<button class="nav-toggle" aria-label="画面の一覧" title="画面の一覧" aria-expanded="true" aria-controls="nav" onclick="${escapeHtml(TOGGLE_NAV)}">
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M1.5 3.5h13M1.5 8h13M1.5 12.5h13" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
</button>`

const navState = (comparison: Comparison) => {
  if (comparison.status === 'added') return { text: '追加', attribute: ' class="added"' }
  if (comparison.status === 'removed') return { text: '削除', attribute: ' class="removed"' }
  const text = percent(comparison.diffRatio)
  return { text, attribute: comparison.diffRatio < 0.01 ? ' hidden' : '' }
}

const navItem = (comparison: Comparison, label: string, images: Images) => {
  const { text, attribute } = navState(comparison)
  return `<li data-status="${comparison.status}"${isFlat(comparison) ? ' class="flat"' : ''}><button aria-label="${escapeHtml(`${fullNameOf(comparison)} ${text}`)}" data-jump="${escapeHtml(anchorOf(comparison))}"><i><img style="width:${thumbnailWidth(comparison.width)}px" src="${images[`thumbnail/${comparison.key}`]}" alt=""></i><span class="nav-text"><b>${escapeHtml(labelOf(label))}</b><span${attribute}>${text}</span></span></button></li>`
}

const navScreen = ({ name, variants }: Screen, images: Images) =>
  variants.length === 1 && nameOf(variants[0]).size === ''
    ? navItem(variants[0], name, images)
    : `<li><p>${escapeHtml(name)}</p><ul>${variants
        .map((comparison) => navItem(comparison, nameOf(comparison).size || name, images))
        .join('')}</ul></li>`

const navigation = (screens: Screen[], images: Images) => `
<nav id="nav" aria-label="画面の一覧" onclick="${escapeHtml(JUMP)}">
  <ul>${screens.map((screen) => navScreen(screen, images)).join('')}</ul>
</nav>`

const FILTERS: readonly { value: ComparisonStatus | 'all'; label: string }[] = [
  { value: 'all', label: 'すべて' },
  { value: 'changed', label: '変更' },
  { value: 'added', label: '追加' },
  { value: 'removed', label: '削除' },
]

const filterSwitch = (shown: Comparison[]) => {
  const countOf = (value: ComparisonStatus | 'all') =>
    value === 'all' ? shown.length : shown.filter(({ status }) => status === value).length
  return `<div class="segments" role="radiogroup" aria-label="絞り込み">${FILTERS.map(
    ({ value, label }) =>
      `<label><input type="radio" name="filter" value="${value}"${value === 'all' ? ' checked' : ''}${countOf(value) === 0 ? ' disabled' : ''}>` +
      `<span>${label} <small>${countOf(value)}</small></span></label>`,
  ).join('')}</div>`
}

const unchangedList = (comparisons: Comparison[]) => {
  const screens = groupByScreen(comparisons.filter(({ status }) => status === 'unchanged'))
  if (screens.length === 0) return ''
  const items = screens.map(({ name, variants }) => {
    const sizes = variants.map((comparison) => nameOf(comparison).size).filter(Boolean)
    return `<li>${escapeHtml(name)}${sizes.length > 0 ? `<span>${escapeHtml(sizes.join('・'))}</span>` : ''}</li>`
  })
  return `<details class="unchanged"><summary>変わらなかった画面</summary><ul>${items.join('')}</ul></details>`
}

const DATE_FORMAT: Intl.DateTimeFormatOptions = {
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZoneName: 'short',
}

const createdAt = ({ generatedAt }: CompareReport) =>
  `<time datetime="${generatedAt}">${new Date(generatedAt).toLocaleString('ja-JP', DATE_FORMAT)}</time> に作成`

const summary = ({ total, unchanged }: CompareReport) =>
  unchanged === total
    ? `${total} 枚すべて、変更前と同じです`
    : `${total} 枚のうち ${total - unchanged} 枚に変更`

const START_INERT_SCRIPT = `
const inert = document.getElementById('app')
if (!('started' in inert.dataset)) {
  const script = document.createElement('script')
  script.id = 'app'
  script.textContent = inert.textContent
  inert.replaceWith(script)
}
this.remove()`

const html = (
  title: string,
  report: CompareReport,
  shown: Comparison[],
  images: Images,
  omitted: number,
) => {
  const screens = groupByScreen(shown)
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<header>
  ${screens.length > 0 ? NAV_TOGGLE : ''}
  <div class="title">
    <h1 id="title">${escapeHtml(title)}</h1>
    <div class="summary">
      <p>${summary(report)}${omitted > 0 ? `（表示の上限を超えた ${omitted} 枚は省略）` : ''} · ${createdAt(report)}</p>
      ${shown.length > 0 ? filterSwitch(shown) : ''}
    </div>
  </div>
</header>
<div class="layout">
${screens.length > 0 ? navigation(screens, images) : ''}
<main>
  ${screens.map((screen) => section(screen, images)).join('')}
  ${unchangedList(report.comparisons)}
</main>
</div>
${VIEWER}
<script id="app">${clientScript(DATE_FORMAT)}</script>
<img hidden alt="" src="data:," onerror="${escapeHtml(START_INERT_SCRIPT)}">
</body>
</html>
`
}
