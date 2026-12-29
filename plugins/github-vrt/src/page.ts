import { basename } from 'node:path'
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
          { label: `PR #${pullRequest}`, href: `${repository}/pull/${pullRequest}` },
          { label: 'コードの差分', href: `${repository}/pull/${pullRequest}/files` },
        ]
      : [{ label: 'コードの差分', href: `${repository}/compare/${baseSha}...${headSha}` }]
  return [...changes, { label: `コミット ${headSha.slice(0, 7)}`, href: `${repository}/commit/${headSha}` }]
}

const countsOf = ({ screens }: Run) =>
  (
    [
      ['変更', 'changed'],
      ['追加', 'added'],
      ['削除', 'removed'],
    ] as const
  )
    .map(([label, status]) => `${label} ${screens.filter((screen) => screen.status === status).length}`)
    .join('・')

const placeOf = ({ repository, pullRequest, branch, headSha }: Run) =>
  `${repository} · ${pullRequest === undefined ? branch || headSha.slice(0, 7) : `PR #${pullRequest}`}`

const listItem = (entry: RunEntry, selected: string | undefined) => {
  const id = basename(entry.dir)
  if ('error' in entry) {
    return `<li class="broken"><b>${escapeHtml(id)}</b><span>読めません: ${escapeHtml(entry.error)}</span></li>`
  }
  const { run } = entry
  return `<li><a href="/runs/${encodeURIComponent(id)}" data-id="${escapeHtml(id)}"${id === selected ? ' aria-current="page"' : ''}>
<span class="sub place" title="${escapeHtml(placeOf(run))}">${escapeHtml(placeOf(run))}</span>
<b>${escapeHtml(run.title)}</b>
<span class="sub">${countsOf(run)}</span>
<time class="sub" datetime="${escapeHtml(run.savedAt)}">${escapeHtml(new Date(run.savedAt).toLocaleString('ja-JP'))}</time>
<span class="badge" hidden>新着</span>
</a></li>`
}

const STYLE = `${THEME}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body {
  display: flex;
  height: 100dvh;
  margin: 0;
  overflow: hidden;
  background: var(--bg);
  color: var(--text);
  font: 14px/1.6 ui-sans-serif, system-ui, "Hiragino Sans", "Noto Sans JP", sans-serif;
}
h1, p { margin: 0; }
a { color: var(--accent); }
:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
nav { flex: none; width: 260px; overflow: auto; border-right: 1px solid var(--line); background: var(--bg); }
nav ul { margin: 0; padding: 8px; list-style: none; }
nav a, .broken { display: grid; padding: 8px; border-radius: 6px; color: var(--text); text-decoration: none; overflow-wrap: anywhere; }
.place, h1 { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
nav a:hover { background: var(--well); }
nav a[aria-current] { background: var(--well); box-shadow: inset 3px 0 0 var(--accent); }
.sub, .broken span { color: var(--muted); font-size: 12px; }
.badge { justify-self: start; padding: 0 8px; border: 1px solid var(--accent); border-radius: 999px; color: var(--accent); font-size: 12px; }
main { display: flex; flex: 1; flex-direction: column; min-width: 0; }
header { display: flex; gap: 12px; align-items: center; padding: 8px 16px; border-bottom: 1px solid var(--line); }
header div { display: flex; flex-wrap: wrap; gap: 0 20px; align-items: baseline; min-width: 0; }
h1 { font-size: 15px; overflow-wrap: anywhere; }
.links { display: flex; flex-wrap: wrap; gap: 0 16px; font-size: 14px; }
button { flex: none; padding: 4px 12px; border: 1px solid var(--line); border-radius: 6px; background: var(--bg); color: var(--text); font: inherit; cursor: pointer; }
#status { display: flex; flex-wrap: wrap; gap: 0 12px; padding: 0 16px; background: var(--well); overflow-wrap: anywhere; }
#status:not(:empty) { padding-block: 8px; }
iframe { flex: 1; width: 100%; min-height: 0; border: 0; }
.notice { padding: 16px 16px 0; }
p.notice { color: var(--muted); }
body.nav-closed nav { display: none; }
.backdrop { display: none; }
@media (max-width: 799.98px) {
  nav { position: fixed; z-index: 1; top: var(--top, 56px); bottom: 0; left: 0; display: none; width: min(300px, 85vw); box-shadow: 0 12px 32px rgb(0 0 0 / 0.24); }
  body.nav-open nav { display: block; }
  body.nav-open .backdrop { position: fixed; top: var(--top, 56px); right: 0; bottom: 0; left: 0; display: block; }
  .links a, #status a { padding-block: 8px; }
}
`

const SCRIPT = `
const list = document.getElementById('run-list')
const status = document.getElementById('status')
const toggle = document.querySelector('button')
const nav = document.querySelector('nav')
const narrow = matchMedia('(max-width: 799.98px)')
const NAV_KEY = 'github-vrt:nav'
const NEW_KEY = 'github-vrt:new'
const baseTitle = document.title
const current = document.querySelector('iframe') ? location.pathname.split('/')[2] : undefined

const revealCurrent = () => list.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
const syncNav = () => toggle.setAttribute('aria-expanded', String(getComputedStyle(nav).display !== 'none'))
const setNav = (open) => {
  document.body.classList.toggle('nav-open', open && narrow.matches)
  document.body.classList.toggle('nav-closed', !open && !narrow.matches)
  syncNav()
  if (open) revealCurrent()
}
const restoreNav = () => {
  setNav(!narrow.matches && localStorage.getItem(NAV_KEY) !== 'closed')
}
restoreNav()
narrow.addEventListener('change', restoreNav)
const header = document.querySelector('header')
const measure = new ResizeObserver(() => {
  document.documentElement.style.setProperty('--top', header.offsetHeight + status.offsetHeight + 'px')
})
measure.observe(header)
measure.observe(status)
document.querySelector('.backdrop').addEventListener('click', () => setNav(false))
toggle.addEventListener('click', () => {
  const open = toggle.getAttribute('aria-expanded') !== 'true'
  if (!narrow.matches) localStorage.setItem(NAV_KEY, open ? 'open' : 'closed')
  setNav(open)
})
addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !narrow.matches || !document.body.classList.contains('nav-open')) return
  setNav(false)
  toggle.focus()
})

const fresh = new Set(JSON.parse(sessionStorage.getItem(NEW_KEY) ?? '[]'))
const linkOf = (id) => [...list.querySelectorAll('a')].find((link) => link.dataset.id === id)

const decorate = () => {
  for (const link of list.querySelectorAll('a')) {
    link.querySelector('.badge').hidden = !fresh.has(link.dataset.id)
    if (link.dataset.id === current) link.setAttribute('aria-current', 'page')
    if (link.dataset.id !== current) link.removeAttribute('aria-current')
    const time = link.querySelector('time')
    const date = new Date(time.dateTime)
    time.textContent = date.toLocaleString('ja-JP')
  }
  const count = [...fresh].filter(linkOf).length
  document.title = count > 0 ? '(' + count + ') ' + baseTitle : baseTitle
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

const refresh = async () => {
  const template = document.createElement('template')
  template.innerHTML = await (await fetch(location.pathname)).text()
  const next = template.content.getElementById('run-list')
  if (!next) return
  const known = new Set(idsIn(list))
  const added = idsIn(next).filter((id) => !known.has(id))
  const focused = list.contains(document.activeElement) ? document.activeElement.dataset.id : undefined
  list.replaceChildren(...next.children)
  if (focused) linkOf(focused)?.focus({ preventScroll: true })
  added.forEach((id) => fresh.add(id))
  remember()
  decorate()
  const messages = []
  const newest = added.length > 0 ? linkOf(added[0]) : undefined
  if (newest) {
    const link = textElement('a', '開く')
    link.href = newest.getAttribute('href')
    messages.push(textElement('span', '新しい比較: ' + newest.querySelector('b').textContent), link)
  }
  if (current && !linkOf(current)) messages.push(textElement('span', 'この比較は一覧から消えました。新しい結果に置き換わったか、保存の上限を超えました'))
  if (messages.length > 0) status.replaceChildren(...messages)
}

const source = new EventSource('/events')
const queue = { last: Promise.resolve() }
const enqueueRefresh = () => {
  queue.last = queue.last.then(refresh).catch(() => {})
}
source.addEventListener('open', enqueueRefresh)
source.addEventListener('run', enqueueRefresh)
source.addEventListener('retire', () => {
  source.close()
  status.append(textElement('span', '開いている画面が多いため、この画面の自動更新を止めました。再読み込みすると再開します'))
})
source.addEventListener('error', () => {
  if (source.readyState !== EventSource.CLOSED) return
  status.append(textElement('span', '一覧画面のサーバーが入れ替わったため、この画面は更新されません。次の比較で新しいタブが開きます'))
})
`

const EMPTY_SCRIPT = `
new EventSource('/events').addEventListener('run', () => location.replace('/'))
`

/** url へ移るだけのページ。 */
export const renderRedirect = (url: string) => `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<meta http-equiv="refresh" content="0;url=${escapeHtml(url)}" />
<title>VRT</title>
</head>
<body></body>
</html>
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

/** cookie が無い要求への案内。保存した内容は含めない。 */
export const renderDenied = (nonce: string) =>
  shell(nonce, 'VRT', `<main>
<h1 class="notice">この画面は表示できません</h1>
<p class="notice">比較の画面は、比較を実行したときに自動で開いたブラウザでだけ見られます。開いている比較の画面をすべて閉じてから、もう一度比較を実行してください</p>
</main>`)

/** 比較の一覧と、選んだ比較のレポートを並べた画面。selected が無ければ notice を出す。 */
export const renderPage = ({ entries, nonce, selected, notice }: PageInput) => {
  const id = selected && basename(selected.dir)
  const title = selected?.run.title ?? 'VRT'
  const links = selected
    ? githubLinks(selected.run)
        .map(({ label, href }) => `<a href="${escapeHtml(href)}" target="_blank" rel="noreferrer">${escapeHtml(label)}</a>`)
        .join('')
    : ''
  const content = id
    ? `<iframe src="/runs/${id}/report" sandbox="allow-scripts" title="${escapeHtml(`${title} の比較レポート`)}"></iframe>`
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
  const heading = selected ? placeOf(selected.run) : title
  return shell(
    nonce,
    title,
    `<nav id="runs" aria-label="比較の一覧"><ul id="run-list">${entries.map((entry) => listItem(entry, id)).join('')}</ul></nav>
<main>
<header>
<button type="button" aria-controls="runs" aria-expanded="true">一覧</button>
<div><h1 title="${escapeHtml(heading)}">${escapeHtml(heading)}</h1><p class="links">${links}</p></div>
</header>
<p id="status" role="status"></p>
${content}
</main>
<div class="backdrop"></div>
<script nonce="${nonce}">${SCRIPT}</script>`,
  )
}
