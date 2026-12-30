import { ICONS } from './icons.ts'

const button = (attributes: string, name: string, content: string) =>
  `<button ${attributes} aria-label="${name}" title="${name}">${content}</button>`

/** 重ねた変更後の画像の濃さを変えるつまみ。左端で変更前、右端で変更後だけが見える。 */
export const fadeSlider = (attributes = '') =>
  `<span class="fade">前<input type="range" min="0" max="100" value="50" aria-label="変更後の濃さ" title="変更後の濃さ" ${attributes}>後</span>`

export const VIEWER = `
<dialog id="viewer" aria-labelledby="viewer-title">
  <div class="viewer-bar">
    <h2 id="viewer-title"></h2>
    <div class="segments icons" id="viewer-views" role="group" aria-label="表示">
      ${button('data-view="base"', '変更前（Space で切り替え）', ICONS.before)}
      ${button('data-view="head"', '変更後（Space で切り替え）', ICONS.after)}
      ${button('data-view="diff"', '差分のみ', ICONS.diff)}
      ${button('data-view="overlay"', '重ねる', ICONS.overlay)}
    </div>
    <div class="segments icons" id="viewer-zoom" role="group" aria-label="倍率">
      ${button('data-zoom="fit"', '幅に合わせる', ICONS.fit)}
      ${button('data-zoom="1"', '100%', '1×')}
      ${button('data-zoom="2"', '200%', '2×')}
    </div>
    <div class="segments icons">
      ${button('id="viewer-previous"', '前の画像（←）', ICONS.previous)}
      ${button('id="viewer-next"', '次の画像（→）', ICONS.next)}
    </div>
    ${button('class="viewer-close" id="viewer-close"', '閉じる（Esc）', ICONS.close)}
  </div>
  <div class="viewer-canvas" id="viewer-canvas" tabindex="0" role="region" aria-label="画像">
    <div class="viewer-stage" id="viewer-stage">
      <img data-layer="base" alt="変更前">
      <img data-layer="head" alt="変更後">
      <img data-layer="diff" alt="">
    </div>
  </div>
  <div id="viewer-fade">${fadeSlider()}</div>
</dialog>
`

/** ブラウザで動くスクリプトを返す。作成日時は、見る人のタイムゾーンで dateFormat の形に書き直す。 */
export const clientScript = (dateFormat: Intl.DateTimeFormatOptions) => `
{
document.getElementById('app').dataset.started = ''
document.documentElement.classList.add('ready')
const time = document.querySelector('time')
time.textContent = new Date(time.dateTime).toLocaleString('ja-JP', ${JSON.stringify(dateFormat)})
const syncNav = () => {
  const nav = document.getElementById('nav')
  if (!nav) return
  document.documentElement.style.setProperty('--header', document.querySelector('header').offsetHeight + 'px')
  document.querySelector('.nav-toggle').setAttribute('aria-expanded', String(getComputedStyle(nav).display !== 'none'))
}
syncNav()
window.addEventListener('resize', syncNav)
new ResizeObserver(syncNav).observe(document.querySelector('header'))

const VIEWS_BY_STATUS = { changed: ['base', 'head', 'diff', 'overlay'], added: ['head'], removed: ['base'] }
const LAYERS_BY_VIEW = { base: ['base'], head: ['head'], diff: ['head', 'diff'], overlay: ['base', 'head'] }
const find = (id) => document.getElementById(id)
const variants = [...document.querySelectorAll('.variant')]
const neighbor = (step) => {
  const visible = variants.filter((variant) => variant.checkVisibility())
  return variants.indexOf(visible[visible.indexOf(variants[state.index]) + step])
}
const dialog = find('viewer')
const canvas = find('viewer-canvas')
const stage = find('viewer-stage')
const fade = find('viewer-fade')
const layers = [...stage.querySelectorAll('img')]
const state = { index: undefined, view: 'head', zoom: 'fit', opener: undefined, leaving: false, restoring: false, pressedOutside: false }
const inLocalPage = /^\\/runs\\/[^/]+\\/report$/.test(location.pathname)
const usesHistory = inLocalPage || window === parent
const tellPage = (viewer) => inLocalPage && parent.postMessage({ viewer }, '*')

const viewsOf = () => VIEWS_BY_STATUS[variants[state.index].dataset.status]

const press = (group, name, value) => {
  for (const button of find(group).querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset[name] === value))
  }
}

const resize = () => {
  const loaded = layers.filter((image) => image.getAttribute('src') && image.naturalWidth > 0)
  if (loaded.length === 0) return
  const width = Math.max(...loaded.map((image) => image.naturalWidth))
  const height = Math.max(...loaded.map((image) => image.naturalHeight))
  const padding = getComputedStyle(canvas)
  const available = canvas.clientWidth - parseFloat(padding.paddingLeft) - parseFloat(padding.paddingRight)
  const scale = state.zoom === 'fit' ? Math.min(1, available / width) : Number(state.zoom)
  for (const image of loaded) image.style.width = image.naturalWidth * scale + 'px'
  stage.style.width = width * scale + 'px'
  stage.style.height = height * scale + 'px'
}

const setView = (view) => {
  state.view = view
  const overlay = view === 'overlay'
  for (const image of layers) image.hidden = !LAYERS_BY_VIEW[view].includes(image.dataset.layer)
  fade.hidden = !overlay
  layers[1].style.opacity = overlay ? fade.querySelector('input').value / 100 : 1
  press('viewer-views', 'view', view)
}

const setZoom = (zoom) => {
  const x = (canvas.scrollLeft + canvas.clientWidth / 2) / canvas.scrollWidth
  const y = (canvas.scrollTop + canvas.clientHeight / 2) / canvas.scrollHeight
  state.zoom = zoom
  press('viewer-zoom', 'zoom', zoom)
  resize()
  canvas.scrollTo(x * canvas.scrollWidth - canvas.clientWidth / 2, y * canvas.scrollHeight - canvas.clientHeight / 2)
}

const show = (index, requested) => {
  const focused = document.activeElement
  const variant = variants[index]
  state.index = index
  const views = viewsOf()
  const size = document.createElement('span')
  size.textContent = variant.querySelector('.variant-name b').textContent
  find('viewer-title').replaceChildren(variant.closest('.screen').querySelector('h2').textContent, size)
  for (const button of find('viewer-views').children) button.hidden = !views.includes(button.dataset.view)
  find('viewer-previous').disabled = neighbor(-1) < 0
  find('viewer-next').disabled = neighbor(1) < 0
  for (const image of layers) {
    const source = variant.querySelector('img[data-layer="' + image.dataset.layer + '"]')
    image.style.width = ''
    image.removeAttribute('src')
    if (source) image.src = source.src
  }
  setView(views.includes(requested) ? requested : views[0])
  resize()
  canvas.scrollTo(0, 0)
  if (focused.disabled || focused.hidden) canvas.focus({ preventScroll: true })
}

const move = (step) => {
  const next = neighbor(step)
  if (next >= 0) show(next, state.view)
}

const open = (index, view) => {
  dialog.showModal()
  tellPage(true)
  press('viewer-zoom', 'zoom', state.zoom)
  show(index, view)
  canvas.focus()
}

document.querySelector('main').addEventListener('click', (event) => {
  const button = event.target.closest('.zoom')
  if (!button) return
  const variant = button.closest('.variant')
  const mode = variant.querySelector('[type=radio]:checked')?.value ?? 'side'
  open(variants.indexOf(variant), mode === 'side' ? button.dataset.view : mode)
  state.opener = button
  if (usesHistory) history.pushState({ viewer: true }, '')
})

const restoreFocus = () => {
  if (document.activeElement !== document.body) return
  state.restoring = true
  state.opener?.focus({ preventScroll: true })
  state.restoring = false
}

tellPage(false)
if (usesHistory && history.state?.viewer) history.replaceState(null, '')
dialog.addEventListener('close', () => {
  tellPage(false)
  if (!usesHistory || !history.state?.viewer || state.leaving) return
  state.leaving = true
  history.back()
})
window.addEventListener('popstate', (event) => {
  const leaving = state.leaving
  state.leaving = false
  const reopens = !leaving && event.state?.viewer && !dialog.open
  if (reopens && state.index !== undefined) return open(state.index, state.view)
  if (reopens) history.replaceState(null, '')
  if (!leaving && !event.state?.viewer) dialog.close()
  if (!dialog.open) setTimeout(restoreFocus)
})
window.addEventListener('message', ({ source, data }) => {
  if (inLocalPage && source === parent && data?.close === true) dialog.close()
})

dialog.addEventListener('pointerdown', ({ target }) => {
  state.pressedOutside = target === dialog
})
dialog.addEventListener('click', ({ target }) => {
  if (target === dialog && state.pressedOutside) dialog.close()
})

dialog.querySelector('.viewer-bar').addEventListener('click', (event) => {
  const button = event.target.closest('button')
  if (!button) return
  if (button.id === 'viewer-close') return dialog.close()
  if (button.id === 'viewer-previous') move(-1)
  if (button.id === 'viewer-next') move(1)
  if (button.dataset.view) setView(button.dataset.view)
  if (button.dataset.zoom) setZoom(button.dataset.zoom)
  if (event.detail > 0) canvas.focus({ preventScroll: true })
})

document.querySelector('main').addEventListener('focusin', ({ target, relatedTarget }) => {
  if (state.restoring || dialog.contains(relatedTarget) || !target.matches(':focus-visible')) return
  if (target.getBoundingClientRect().top >= document.querySelector('header').getBoundingClientRect().bottom) return
  target.scrollIntoView({ block: 'start' })
})

window.addEventListener('focus', () => {
  if (dialog.open && document.activeElement === document.body) canvas.focus({ preventScroll: true })
})

fade.addEventListener('input', () => setView('overlay'))

dialog.addEventListener('keydown', (event) => {
  if (event.target.closest('input')) return
  if (event.key === 'ArrowLeft' && canvas.scrollWidth <= canvas.clientWidth) move(-1)
  if (event.key === 'ArrowRight' && canvas.scrollWidth <= canvas.clientWidth) move(1)
  if (event.key !== ' ' || event.target.closest('button')) return
  event.preventDefault()
  if (!event.repeat && viewsOf().length > 1) setView(state.view === 'base' ? 'head' : 'base')
})

document.onkeydown = (event) => {
  const nav = find('nav')
  if (event.key !== 'Escape' || dialog.open || !nav?.checkVisibility()) return
  if (getComputedStyle(nav).position !== 'fixed') return
  const toggle = document.querySelector('.nav-toggle')
  toggle.click()
  toggle.focus()
}

for (const image of layers) image.addEventListener('load', resize)
window.addEventListener('resize', () => dialog.open && resize())
}
`
