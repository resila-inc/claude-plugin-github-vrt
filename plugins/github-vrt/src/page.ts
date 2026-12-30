import { basename } from 'node:path'
import { ICONS } from './icons.ts'
import type { RunEntry } from './list-runs.ts'
import type { Run } from './run.ts'
import { THEME } from './style.ts'

export type PageInput = {
  entries: RunEntry[]
  nonce: string
  selected?: { dir: string; run: Run }
  notice?: string
}

/** HTML の本文と、二重引用符で囲んだ属性値に入れられる形にする。 */
export const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const GITHUB = /^github\.com\/[\w.-]+\/[\w.-]+$/i

const githubLinks = ({ identity, pullRequest, baseSha, headSha }: Run) => {
  if (!GITHUB.test(identity)) return []
  const repository = `https://${identity}`
  const changes =
    pullRequest !== undefined && Number.isInteger(pullRequest) && pullRequest > 0
      ? [
          { icon: ICONS.pullRequest, label: `PR #${pullRequest}`, href: `${repository}/pull/${pullRequest}` },
          { icon: ICONS.code, label: 'コードの差分', href: `${repository}/pull/${pullRequest}/files` },
        ]
      : [{ icon: ICONS.code, label: 'コードの差分', href: `${repository}/compare/${baseSha}...${headSha}` }]
  return [...changes, { icon: ICONS.commit, label: `コミット ${headSha.slice(0, 7)}`, href: `${repository}/commit/${headSha}` }]
}

const COUNTS = [
  { status: 'changed', label: '変更' },
  { status: 'added', label: '追加' },
  { status: 'removed', label: '削除' },
] as const

const countsOf = ({ screens }: Run) => {
  const counts = COUNTS.map(({ status, label }) => ({
    status,
    label,
    count: screens.filter((screen) => screen.status === status).length,
  })).filter(({ count }) => count > 0)
  if (counts.length === 0) return '<span class="count">変更なし</span>'
  return counts.map(({ status, label, count }) => `<span class="count ${status}">${label} ${count}</span>`).join('')
}

const placeOf = ({ repository, pullRequest, branch, headSha }: Run) =>
  `${repository} · ${pullRequest === undefined ? branch || headSha.slice(0, 7) : `PR #${pullRequest}`}`

const savedAtOf = ({ savedAt }: Run) =>
  `<time datetime="${escapeHtml(savedAt)}">${escapeHtml(new Date(savedAt).toLocaleString('ja-JP'))}</time>`

const listItem = (entry: RunEntry, selected: string | undefined) => {
  const id = basename(entry.dir)
  if ('error' in entry) {
    return `<li class="broken"><b>${escapeHtml(id)}</b><span class="sub">読めません: ${escapeHtml(entry.error)}</span></li>`
  }
  const { run } = entry
  return `<li><a href="/runs/${encodeURIComponent(id)}" data-id="${escapeHtml(id)}"${id === selected ? ' aria-current="page"' : ''}>
<b>${escapeHtml(run.title)}</b>
<span class="sub place">${escapeHtml(placeOf(run))}</span>
<span class="sub meta">${countsOf(run)}${savedAtOf(run)}<span class="badge" hidden>新着</span></span>
</a></li>`
}

const STYLE = `${THEME}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body {
  display: flex;
  flex-direction: column;
  height: 100dvh;
  margin: 0;
  overflow: hidden;
  background: var(--bg);
  color: var(--text);
  font: 14px/1.5 ui-sans-serif, system-ui, "Hiragino Sans", "Noto Sans JP", sans-serif;
}
h1, p { margin: 0; font: inherit; }
button { padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
a { color: var(--accent); }
svg { display: block; flex: none; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.sub { color: var(--muted); font-size: 12px; }
.meta { display: flex; flex-wrap: wrap; gap: 0 12px; align-items: center; }
time { font-variant-numeric: tabular-nums; }
.count::before { content: ""; display: inline-block; width: 8px; height: 8px; margin-right: 4px; border-radius: 50%; background: var(--muted); }
.count.changed::before { background: var(--changed); }
.count.added::before { background: var(--added); }
.count.removed::before { background: var(--removed); }

header { display: flex; flex: none; gap: 8px 24px; align-items: center; justify-content: space-between; padding: 8px 16px 8px 8px; border-bottom: 1px solid var(--line); }
header[inert] { background: var(--bg); filter: brightness(0.4); }
h1 { min-width: 0; }
.switch { display: flex; gap: 12px; align-items: center; max-width: 100%; padding: 4px 8px 4px 12px; border-radius: 8px; text-align: left; }
.switch:hover, .switch[aria-expanded="true"] { background: var(--well); }
.switch > span { display: grid; min-width: 0; }
.switch b, .switch .sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.switch b { font-size: 16px; }
.switch .meta { display: block; }
.switch .meta > * + * { margin-left: 12px; }
.switch svg { color: var(--muted); }
#new-count { flex: none; padding: 0 8px; border-radius: 999px; background: var(--accent); color: var(--bg); font-size: 12px; font-weight: 600; }
.links { display: flex; flex: none; gap: 4px; align-items: center; }
.links span { margin-right: 4px; }
.links a { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 8px; color: var(--muted); }
.links a:hover { background: var(--well); color: var(--text); }

#runs {
  position: fixed;
  z-index: 2;
  top: calc(var(--top, 64px) + 4px);
  left: 8px;
  width: min(480px, calc(100vw - 16px));
  max-height: min(640px, calc(100dvh - var(--top, 64px) - 16px));
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--bg);
  box-shadow: 0 16px 48px rgb(0 0 0 / 0.24);
}
#runs ul { margin: 0; padding: 8px; list-style: none; }
#runs a, .broken { display: grid; padding: 8px 12px; border-radius: 8px; color: var(--text); text-decoration: none; overflow-wrap: anywhere; }
#runs a:hover, #runs a[aria-current] { background: var(--well); }
#runs a[aria-current] b { color: var(--accent); }
.badge { color: var(--accent); font-weight: 600; }
.backdrop { position: fixed; z-index: 1; inset: 0; }

main { display: flex; flex: 1; flex-direction: column; min-height: 0; }
iframe { flex: 1; width: 100%; min-height: 0; border: 0; }
.notice { padding: 24px 24px 0; }
h1.notice { font-size: 16px; font-weight: 600; }
p.notice { max-width: 640px; color: var(--muted); }
.toast {
  position: fixed;
  z-index: 1;
  right: 16px;
  bottom: 16px;
  display: flex;
  gap: 12px;
  align-items: start;
  max-width: min(440px, calc(100vw - 32px));
  padding: 12px 12px 12px 16px;
  border-radius: 12px;
  background: var(--text);
  color: var(--bg);
  box-shadow: 0 12px 32px rgb(0 0 0 / 0.24);
  overflow-wrap: anywhere;
}
.toast:not(:has(#status > *)) { display: none; }
#status { display: grid; gap: 4px; min-width: 0; }
.toast a, #status button { justify-self: start; color: inherit; font-weight: 600; text-decoration: underline; }
.toast > button { padding: 4px; border-radius: 4px; }
.toast :focus-visible { outline-color: currentColor; }
@media (max-width: 799.98px) {
  header { gap: 4px; padding: 8px; }
  .links { gap: 0; }
  .links span { margin: 0; }
}
@media (pointer: coarse) {
  .links a, .toast > button { display: grid; place-items: center; width: 44px; height: 44px; }
}
`

const SCRIPT = `
const list = document.getElementById('run-list')
const status = document.getElementById('status')
const toggle = document.querySelector('.switch')
const nav = document.getElementById('runs')
const backdrop = document.querySelector('.backdrop')
const newCount = document.getElementById('new-count')
const NEW_KEY = 'github-vrt:new'
const baseTitle = document.title
const current = document.querySelector('iframe') ? location.pathname.split('/')[2] : undefined

const setOpen = (open) => {
  nav.hidden = !open
  backdrop.hidden = !open
  toggle.setAttribute('aria-expanded', String(open))
  if (open) list.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
}
toggle.addEventListener('click', () => setOpen(nav.hidden))
backdrop.addEventListener('click', () => {
  setOpen(false)
  if (header.inert) frame.focus()
})
const header = document.querySelector('header')
const frame = document.querySelector('iframe')
const closeViewer = () => frame.contentWindow.postMessage({ close: true }, '*')
const focusControls = () => (header.inert ? frame : toggle).focus()
addEventListener('message', ({ source, data }) => {
  if (frame && source === frame.contentWindow) header.inert = data?.viewer === true
})
addEventListener('click', ({ target }) => {
  if (header.inert && target === document.body) closeViewer()
})
addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return
  if (nav.hidden) return header.inert && closeViewer()
  setOpen(false)
  focusControls()
})
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--top', header.offsetHeight + 'px')
}).observe(header)

const UNITS = [['day', 86400], ['hour', 3600], ['minute', 60]]
const relative = new Intl.RelativeTimeFormat('ja-JP', { numeric: 'auto' })
const describeTime = (date) => {
  const seconds = (Date.now() - date) / 1000
  const [unit, size] = UNITS.find(([, length]) => seconds >= length) ?? []
  return unit ? relative.format(-Math.floor(seconds / size), unit) : 'たった今'
}
const showTimes = () => {
  for (const time of document.querySelectorAll('time')) {
    const date = new Date(time.dateTime)
    time.textContent = describeTime(date)
    time.title = date.toLocaleString('ja-JP')
  }
}
setInterval(showTimes, 60000)

const fresh = new Set(JSON.parse(sessionStorage.getItem(NEW_KEY) ?? '[]'))
const linkOf = (id) => [...list.querySelectorAll('a')].find((link) => link.dataset.id === id)

const decorate = () => {
  for (const link of list.querySelectorAll('a')) {
    link.querySelector('.badge').hidden = !fresh.has(link.dataset.id)
    if (link.dataset.id === current) link.setAttribute('aria-current', 'page')
    if (link.dataset.id !== current) link.removeAttribute('aria-current')
  }
  showTimes()
  const count = [...fresh].filter(linkOf).length
  document.title = count > 0 ? '(' + count + ') ' + baseTitle : baseTitle
  newCount.hidden = count === 0
  newCount.textContent = '新着 ' + count
}

const remember = () => sessionStorage.setItem(NEW_KEY, JSON.stringify([...fresh]))
fresh.delete(current)
remember()
decorate()

const textElement = (name, text) => {
  const element = document.createElement(name)
  element.textContent = text
  return element
}

const idsIn = (root) => [...root.querySelectorAll('a')].map((link) => link.dataset.id)

const notices = new Map()
const notify = (key, ...elements) => {
  if (elements.length > 0) notices.set(key, elements)
  if (elements.length === 0) notices.delete(key)
  status.replaceChildren(...[...notices.values()].flat())
}
document.querySelector('.toast > button').addEventListener('click', () => {
  notices.clear()
  notify('news')
  focusControls()
})

const announceNews = () => {
  const links = [...list.querySelectorAll('a')].filter((link) => fresh.has(link.dataset.id))
  if (links.length === 0) return notify('news')
  if (links.length === 1) {
    const link = textElement('a', '開く')
    link.href = links[0].getAttribute('href')
    return notify('news', textElement('span', '新しい比較: ' + links[0].querySelector('b').textContent), link)
  }
  const button = textElement('button', '一覧を見る')
  button.type = 'button'
  button.addEventListener('click', () => {
    notify('news')
    setOpen(true)
    links[0].focus()
  })
  notify('news', textElement('span', '新しい比較 ' + links.length + ' 件'), button)
}

const refresh = async (announced) => {
  const template = document.createElement('template')
  template.innerHTML = await (await fetch(location.pathname)).text()
  const next = template.content.getElementById('run-list')
  if (!next) return
  const known = new Set(idsIn(list))
  const added = idsIn(next).filter((id) => id !== current && (id === announced || !known.has(id)))
  const focused = list.contains(document.activeElement) ? document.activeElement.dataset.id : undefined
  list.replaceChildren(...next.children)
  if (focused) linkOf(focused)?.focus({ preventScroll: true })
  added.forEach((id) => fresh.add(id))
  remember()
  decorate()
  if (added.length > 0) announceNews()
  if (current && !linkOf(current)) notify('gone', textElement('span', 'この比較は一覧から消えました。新しい結果に置き換わったか、保存の上限を超えました'))
}

const source = new EventSource('/events')
const queue = { last: Promise.resolve() }
const enqueueRefresh = (announced) => {
  queue.last = queue.last.then(() => refresh(announced)).catch(() => {})
}
const connection = { timer: undefined }
source.addEventListener('open', () => {
  clearTimeout(connection.timer)
  connection.timer = undefined
  notify('stopped')
  enqueueRefresh()
})
source.addEventListener('run', ({ data }) => enqueueRefresh(data))
source.addEventListener('error', () => {
  connection.timer ??= setTimeout(() => {
    notify('stopped', textElement('span', '一覧画面のサーバーが止まっています。次の比較のときに、この画面がつながり直すか、新しい画面が開きます'))
  }, 10000)
})
source.addEventListener('retire', () => {
  source.close()
  notify('retired', textElement('span', '開いている画面が多いため、この画面の自動更新を止めました。再読み込みすると再開します'))
})
`

const EMPTY_SCRIPT = `
new EventSource('/events').addEventListener('run', () => location.replace('/'))
`

const shell = (nonce: string, title: string, body: string) => `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<link rel="icon" href="data:," />
<title>${escapeHtml(title)}</title>
<style nonce="${nonce}">${STYLE}</style>
</head>
<body>
${body}
</body>
</html>
`

/** 比較の一覧と、選んだ比較のレポートを並べた画面。selected が無ければ notice を出す。 */
export const renderPage = ({ entries, nonce, selected, notice }: PageInput) => {
  const id = selected && basename(selected.dir)
  const title = selected?.run.title ?? 'VRT'
  const links = selected
    ? githubLinks(selected.run)
        .map(({ icon, label, href }) => {
          const name = escapeHtml(`GitHub で開く: ${label}`)
          return `<a href="${escapeHtml(href)}" target="_blank" rel="noreferrer" aria-label="${name}" title="${name}">${icon}</a>`
        })
        .join('')
    : ''
  const content = id
    ? `<iframe src="/runs/${id}/report#title" sandbox="allow-scripts" title="${escapeHtml(`${title} の比較レポート`)}"></iframe>`
    : `<p class="notice">${escapeHtml(notice ?? '')}</p>`
  if (entries.length === 0) {
    return shell(
      nonce,
      title,
      `<main>
<h1 class="notice">比較の一覧</h1>
${content}
</main>
<script nonce="${nonce}">${EMPTY_SCRIPT}</script>`,
    )
  }
  const details = selected
    ? `<span class="sub meta"><span>${escapeHtml(placeOf(selected.run))}</span>${countsOf(selected.run)}${savedAtOf(selected.run)}</span>`
    : ''
  const heading = selected ? title : '比較を選ぶ'
  return shell(
    nonce,
    title,
    `<header>
<h1><button type="button" class="switch" aria-controls="runs" aria-expanded="false" title="${escapeHtml(heading)}">
<span><b>${escapeHtml(heading)}</b>${details}</span><span id="new-count" hidden></span>${ICONS.open}
</button></h1>
<p class="links">${links && `<span title="GitHub">${ICONS.github}</span>`}${links}</p>
</header>
<nav id="runs" aria-label="比較の一覧" hidden><ul id="run-list">${entries.map((entry) => listItem(entry, id)).join('')}</ul></nav>
<div class="backdrop" hidden></div>
<main>${content}</main>
<div class="toast"><div id="status" role="status"></div><button type="button" aria-label="通知を閉じる">${ICONS.close}</button></div>
<script nonce="${nonce}">${SCRIPT}</script>`,
  )
}
