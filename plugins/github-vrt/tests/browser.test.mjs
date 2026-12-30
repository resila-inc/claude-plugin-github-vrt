import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, it } from 'node:test'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'

const GITHUB_CSP =
  "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'"
const SCREENS = 20
const SIZES = { pc: 1000, mobile: 390 }
const CHANGED = SCREENS * Object.keys(SIZES).length
const dir = mkdtempSync(join(tmpdir(), 'vrt-browser-'))
const report = join(dir, 'report.html')
const extraReport = join(dir, 'extra.html')
const HOSTILE = '<img src=x onerror=window.injected=1>'

const image = (side, name, width, shade) => {
  const png = new PNG({ width, height: 1200 })
  png.data.fill(shade)
  mkdirSync(join(dir, side), { recursive: true })
  writeFileSync(join(dir, side, `${name}.png`), PNG.sync.write(png))
}

/** 渡した HTML を、script 要素が実行されない形で sandbox 付き iframe に差し込む。 */
const insert = (page, file = report) =>
  page.evaluate(
    (html) => document.querySelector('iframe').contentWindow.postMessage(html, '*'),
    readFileSync(file, 'utf8'),
  )

const openLikeGitHub = async (browser, width = 1200, { height = 800, file = report } = {}) => {
  const page = await browser.newPage({ viewport: { width: width + 40, height: height + 100 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.setContent(`<iframe sandbox="allow-scripts" style="width:${width}px;height:${height}px"></iframe>`)
  const loaded = page.waitForEvent('console', (message) => message.text() === 'host ready')
  await page.evaluate((csp) => {
    document.querySelector('iframe').srcdoc =
      `<!doctype html><meta http-equiv="Content-Security-Policy" content="${csp}">` +
      `<script>addEventListener('message', (e) => { document.documentElement.innerHTML = e.data }); console.log('host ready')</script>`
  }, GITHUB_CSP)
  await loaded
  await insert(page, file)
  const frame = page.frameLocator('iframe')
  await frame.locator('html.ready').waitFor()
  return { page, frame, errors }
}

/** すべての画像が読み込み終わるまで待ち、残っていれば失敗させる。 */
const waitForAllImages = async (frame) => {
  const pending = frame.locator('html').evaluate(async () => {
    const isPending = () => [...document.querySelectorAll('main img')].filter((image) => !image.complete)
    const deadline = Date.now() + 3000
    while (isPending().length > 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    return isPending().length
  })
  assert.equal(await pending, 0, '画面外の画像が読み込まれないままになっている')
}

const render = (base, head, out) =>
  execFileSync('node', ['dist/vrt.mjs', '--base', join(dir, base), '--head', join(dir, head), '--out', out], {
    env: { ...process.env, TZ: 'UTC' },
  })

const focusedEdges = (frame) =>
  frame.locator('html').evaluate(() => ({
    inMain: document.activeElement.closest('main') !== null,
    top: (document.activeElement.closest('label') ?? document.activeElement).getBoundingClientRect().top,
    header: document.querySelector('header').getBoundingClientRect().bottom,
  }))

const toggle = (frame) => frame.locator('.nav-toggle')
const expanded = (frame) => toggle(frame).getAttribute('aria-expanded')

const gapBelowHeader = async (page, frame, target) => {
  await page.waitForTimeout(200)
  const box = await frame.locator(target).boundingBox()
  const header = await frame.locator('header').boundingBox()
  return Math.round(box.y - header.y - header.height)
}

describe('GitHub と同じ制約で開いたレポート', () => {
  const shared = {}
  before(async () => {
    for (const index of Array(SCREENS).keys()) {
      for (const [size, width] of Object.entries(SIZES)) {
        image('base', `s${index}--${size}`, width, 255 - index)
        image('head', `s${index}--${size}`, width, 200 - index)
      }
    }
    image('head', 'only-head--pc', SIZES.pc, 128)
    image('base', 'only-base--pc', SIZES.pc, 64)
    render('base', 'head', report)
    image('extra/base', 'narrowed', 500, 255)
    image('extra/head', 'narrowed', 1000, 0)
    image('extra/head', `${HOSTILE}--pc`, 100, 0)
    render('extra/base', 'extra/head', extraReport)
    shared.browser = await chromium.launch()
  })
  after(async () => {
    await shared.browser?.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('広い幅では一覧が最初から開いていて、ボタンで閉じて開き直せる', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser)
    const nav = frame.locator('#nav')
    assert.deepEqual([await nav.isVisible(), await expanded(frame)], [true, 'true'])
    await toggle(frame).click()
    assert.deepEqual([await nav.isVisible(), await expanded(frame)], [false, 'false'])
    await toggle(frame).click()
    assert.deepEqual([await nav.isVisible(), await expanded(frame)], [true, 'true'])
    await page.close()
  })

  it('狭い幅では一覧が閉じていて、選ぶとまた閉じる', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser, 390)
    const nav = frame.locator('#nav')
    assert.deepEqual([await nav.isVisible(), await expanded(frame)], [false, 'false'])
    await toggle(frame).click()
    assert.deepEqual([await nav.isVisible(), await expanded(frame)], [true, 'true'])
    await frame.locator('[data-jump]').nth(5).click()
    assert.deepEqual([await nav.isVisible(), await expanded(frame)], [false, 'false'])
    await page.close()
  })

  for (const width of [1200, 390]) {
    it(`幅 ${width}px で、一覧から選んだ画像へ移動し、先頭の画像なら画面名も見せる`, async () => {
      const { page, frame } = await openLikeGitHub(shared.browser, width)
      await waitForAllImages(frame)
      for (const [key, target] of [
        ['s17--pc', '.screen:has([data-key="s17--pc"]) h2'],
        ['s2--mobile', '[data-key="s2--mobile"]'],
        ['s10--pc', '.screen:has([data-key="s10--pc"]) h2'],
      ]) {
        if (width === 390) await toggle(frame).click()
        await frame.locator(`[data-jump="image-${key}"]`).click()
        const gap = await gapBelowHeader(page, frame, target)
        assert.ok(gap >= 0 && gap <= 60, `${key} までのずれ: ${gap}px`)
      }
      await page.close()
    })
  }

  it('並べる・差分のみ・重ねるを、画像ごとに 1 つだけ選べる', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser)
    const variant = frame.locator('.variant[data-status=changed]').first()
    const choose = (label) => variant.getByRole('radio', { name: label }).check()
    const state = async () => ({
      images: await variant.locator('.pictures img:visible').count(),
      colored: await variant.locator('.diff:visible').count(),
      slider: await variant.locator('.fade').isVisible(),
      checked: await variant.locator('.icons :checked').count(),
    })
    assert.deepEqual(await state(), { images: 2, colored: 0, slider: false, checked: 1 })
    await choose('差分のみ')
    assert.deepEqual(await state(), { images: 2, colored: 1, slider: false, checked: 1 })
    await choose('重ねる')
    assert.deepEqual(await state(), { images: 2, colored: 0, slider: true, checked: 1 })
    const [before, after] = await Promise.all(
      [0, 1].map((index) => variant.locator('figure').nth(index).boundingBox()),
    )
    assert.deepEqual([before.x, before.y], [after.x, after.y])
    await variant.locator('.fade input').fill('80')
    assert.equal(await variant.locator('figure').nth(1).evaluate((node) => getComputedStyle(node).opacity), '0.8')
    await page.close()
  })

  it('絞り込むと、画像と一覧の両方が選んだ種類だけになる', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser)
    const visible = async () => [
      await frame.locator('.variant:visible').count(),
      await frame.locator('[data-jump]:visible').count(),
      await frame.locator('.screen:visible').count(),
    ]
    const choose = (label) => frame.getByRole('radio', { name: label }).check()
    assert.deepEqual(await visible(), [CHANGED + 2, CHANGED + 2, SCREENS + 2])
    await choose(/^追加/)
    assert.deepEqual(await visible(), [1, 1, 1])
    await choose(/^変更 /)
    assert.deepEqual(await visible(), [CHANGED, CHANGED, SCREENS])
    await choose(/^削除/)
    assert.deepEqual(await visible(), [1, 1, 1])
    await choose(/^すべて/)
    assert.deepEqual(await visible(), [CHANGED + 2, CHANGED + 2, SCREENS + 2])
    await page.close()
  })

  it('拡大して、前後の切り替え・重ね合わせ・次の画像への移動ができる', async () => {
    const { page, frame, errors } = await openLikeGitHub(shared.browser)
    await frame.locator('[data-status=changed] .zoom').first().click()
    const view = frame.locator('#viewer-views button[aria-pressed=true]')
    const title = frame.locator('#viewer-title')
    const first = await title.innerText()
    assert.equal(await view.getAttribute('data-view'), 'base')
    await page.keyboard.press('Space')
    assert.equal(await view.getAttribute('data-view'), 'head')
    await frame.locator('#viewer-views [data-view=overlay]').click()
    assert.equal(await frame.locator('#viewer-stage img:visible').count(), 2)
    assert.equal(await frame.locator('#viewer-fade').isVisible(), true)
    await page.keyboard.press('ArrowRight')
    assert.notEqual(await title.innerText(), first)
    await page.keyboard.press('ArrowLeft')
    assert.equal(await title.innerText(), first)
    await page.keyboard.press('Escape')
    assert.equal(await frame.locator('#viewer').isVisible(), false)
    assert.deepEqual(errors, [])
    await page.close()
  })

  it('拡大表示は、どの閉じ方でも履歴を元に戻し、「戻る」はそれだけを閉じる', async () => {
    const context = await shared.browser.newContext({ viewport: { width: 1200, height: 800 } })
    const page = await context.newPage()
    page.setDefaultTimeout(5000)
    await page.goto(`file://${extraReport}`)
    await page.goto(`file://${report}`)
    const viewer = page.locator('#viewer')
    const zoom = page.locator('.zoom').first()
    const isViewing = () => page.evaluate(() => history.state?.viewer ?? false)
    const closers = {
      戻る: () => page.goBack(),
      閉じるボタン: () => page.getByRole('button', { name: '閉じる（Esc）' }).click(),
      Esc: () => page.keyboard.press('Escape'),
      外側: () => page.mouse.click(10, 400),
    }
    for (const [name, close] of Object.entries(closers)) {
      await zoom.click()
      assert.deepEqual([await viewer.isVisible(), await isViewing()], [true, true], name)
      await close()
      await page.waitForFunction(() => !history.state?.viewer)
      assert.equal(await viewer.isVisible(), false, name)
      assert.equal(page.url(), `file://${report}`, name)
    }
    await page.goForward()
    await viewer.waitFor()
    await page.goBack()
    await viewer.waitFor({ state: 'hidden' })
    await page.reload()
    await page.locator('html.ready').waitFor()
    await page.goForward()
    await page.waitForTimeout(200)
    assert.deepEqual([await viewer.isVisible(), await isViewing()], [false, false])
    await zoom.click()
    await page.goBack()
    await viewer.waitFor({ state: 'hidden' })
    await page.goBack()
    await page.goBack()
    assert.equal(page.url(), `file://${extraReport}`)
    await context.close()
  })

  it('GitHub の枠の中では履歴を変えずに、拡大表示を開いて閉じる', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser)
    const count = () => page.evaluate(() => history.length)
    const before = await count()
    await frame.locator('.zoom').first().click()
    assert.equal(await count(), before)
    await page.keyboard.press('Escape')
    assert.equal(await frame.locator('#viewer').isVisible(), false)
    await page.close()
  })

  it('画像の上で押して外側で離しても、拡大表示を閉じない', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser)
    await frame.locator('.zoom').first().click()
    const box = await frame.locator('#viewer').boundingBox()
    await page.mouse.move(box.x + 100, box.y + 300)
    await page.mouse.down()
    await page.mouse.move(box.x - 10, box.y + 300)
    await page.mouse.up()
    assert.equal(await frame.locator('#viewer').isVisible(), true)
    await page.close()
  })

  it('拡大表示の各レイヤーに、選んだ画像の対応する画像を出す', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser)
    const variant = frame.locator('.variant[data-status=changed]').first()
    await variant.locator('.zoom').first().click()
    for (const layer of ['base', 'head', 'diff']) {
      assert.equal(
        await frame.locator(`#viewer-stage img[data-layer=${layer}]`).getAttribute('src'),
        await variant.locator(`img[data-layer=${layer}]`).getAttribute('src'),
        layer,
      )
    }
    await page.close()
  })

  it('幅が変わった画像は、狭い方を同じ縮尺で小さく表示する', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser, 1200, { file: extraReport })
    const variant = frame.locator('.variant[data-key=narrowed]')
    const ratioOf = async (layer) => {
      const image = await variant.locator(`.zoom img[data-layer=${layer}]`).boundingBox()
      const button = await variant.locator(`.zoom[data-view=${layer}]`).boundingBox()
      return Math.round((image.width / button.width) * 100)
    }
    assert.deepEqual([await ratioOf('base'), await ratioOf('head')], [50, 100])
    await page.close()
  })

  it('「次の画像」をキーボードで最後まで押しても、← で前の画像へ戻れる', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser)
    await frame.locator('.zoom').first().click()
    const next = frame.locator('#viewer-next')
    const title = frame.locator('#viewer-title')
    await next.focus()
    for (const _ of Array(CHANGED + 2).keys()) {
      if (await next.isDisabled()) break
      await page.keyboard.press('Enter')
    }
    assert.equal(await next.isDisabled(), true)
    const last = await title.innerText()
    await page.keyboard.press('ArrowLeft')
    assert.notEqual(await title.innerText(), last)
    await page.close()
  })

  it('「差分のみ」を選んだまま、そのボタンが無い画像へ移っても、← → が効く', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser)
    await frame.locator('[data-status=changed] .zoom').first().click()
    const title = frame.locator('#viewer-title')
    const first = await title.innerText()
    const diff = frame.locator('#viewer-views').getByRole('button', { name: '差分のみ' })
    await diff.focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('ArrowLeft')
    assert.notEqual(await title.innerText(), first)
    assert.equal(await diff.isVisible(), false)
    await page.keyboard.press('ArrowRight')
    assert.equal(await title.innerText(), first)
    await page.close()
  })

  for (const [width, height] of [[1050, 700], [390, 844]]) {
    it(`${width}×${height} で、末尾から Shift+Tab で戻っても、操作がヘッダーに隠れない`, async () => {
      const { page, frame } = await openLikeGitHub(shared.browser, width, { height })
      await waitForAllImages(frame)
      await frame.locator('html').evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
      await frame.locator('summary, .zoom').last().focus()
      const hidden = []
      for (const step of Array(60).keys()) {
        await page.keyboard.press('Shift+Tab')
        const { inMain, top, header } = await focusedEdges(frame)
        assert.ok(inMain, `${step} 回目で本文の外へ出た`)
        if (top < header) hidden.push({ step, top, header })
      }
      assert.deepEqual(hidden, [])
      await page.close()
    })
  }

  it('ヘッダーの操作にフォーカスしても、読んでいる位置が動かない', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser)
    await waitForAllImages(frame)
    const position = () => frame.locator('html').evaluate(() => window.scrollY)
    await frame.locator('html').evaluate(() => window.scrollTo(0, 3000))
    await toggle(frame).focus()
    await page.keyboard.press('Tab')
    assert.equal(await position(), 3000)
    await page.close()
  })

  it('幅 1050px の拡大表示で、「重ねる」を選んでも画像の位置が動かない', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser, 1050)
    await frame.locator('[data-status=changed] .zoom').first().click()
    const top = async () => (await frame.locator('#viewer-canvas').boundingBox()).y
    const before = await top()
    await frame.locator('#viewer-views').getByRole('button', { name: '重ねる' }).click()
    assert.equal(await frame.getByRole('slider', { name: '変更後の濃さ' }).count(), 1)
    assert.equal(await top(), before)
    await page.close()
  })

  it('画像ごとの操作と一覧を、画面名と幅を含む名前で引ける', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser)
    const count = (role, name) => frame.getByRole(role, { name, exact: true }).count()
    assert.deepEqual(
      [
        await count('button', 's0 PC の変更前を拡大'),
        await count('button', 's0 スマホ の変更後を拡大'),
        await count('radiogroup', 's0 PC の表示'),
        await count('button', 's0 PC 100%'),
        await count('button', 'only-head PC 追加'),
      ],
      [1, 1, 1, 1, 1],
    )
    await page.close()
  })

  it('画面名に HTML を含んでも、名前の文字列のまま扱う', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser, 1200, { file: extraReport })
    assert.equal(await frame.getByRole('button', { name: `${HOSTILE} PC の変更後を拡大`, exact: true }).count(), 1)
    assert.equal(await frame.getByRole('button', { name: `${HOSTILE} PC 追加`, exact: true }).count(), 1)
    await page.waitForTimeout(200)
    assert.equal(await frame.locator('img[src=x]').count(), 0)
    assert.equal(await frame.locator('html').evaluate(() => window.injected ?? null), null)
    await page.close()
  })

  it('狭い幅で開いた一覧は Esc で閉じ、フォーカスが一覧のボタンに戻る', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser, 390)
    await toggle(frame).click()
    await frame.locator('[data-jump]').first().focus()
    await page.keyboard.press('Escape')
    assert.deepEqual([await frame.locator('#nav').isVisible(), await expanded(frame)], [false, 'false'])
    assert.equal(await toggle(frame).evaluate((node) => node === document.activeElement), true)
    await page.close()
  })

  it('拡大表示の Esc は、狭い幅で開いた一覧を閉じない', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser, 390)
    await toggle(frame).click()
    await frame.locator('.zoom').first().focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Escape')
    assert.deepEqual(
      [await frame.locator('#viewer').isVisible(), await frame.locator('#nav').isVisible()],
      [false, true],
    )
    await page.close()
  })

  it('広い幅の一覧は、Esc で閉じない', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser)
    await frame.locator('[data-jump]').first().focus()
    await page.keyboard.press('Escape')
    assert.equal(await frame.locator('#nav').isVisible(), true)
    await page.close()
  })

  it('途中まで隠れた画像を拡大して閉じても、読んでいる位置が動かない', async () => {
    const { page, frame } = await openLikeGitHub(shared.browser, 390, { height: 844 })
    await waitForAllImages(frame)
    const position = () => frame.locator('html').evaluate(() => window.scrollY)
    const zoom = frame.locator('.variant[data-key$=mobile] .zoom').nth(3)
    await zoom.evaluate((node) => window.scrollTo(0, node.getBoundingClientRect().top + window.scrollY + 200))
    const before = await position()
    await zoom.click({ position: { x: 20, y: 350 } })
    await page.keyboard.press('Escape')
    await page.waitForTimeout(200)
    assert.equal(await position(), before)
    await page.close()
  })

  it('作成日時を、見る人のタイムゾーンで読める形にする', async () => {
    const context = await shared.browser.newContext({ timezoneId: 'Asia/Tokyo' })
    const page = await context.newPage()
    await page.goto(`file://${report}`)
    await page.locator('html.ready').waitFor()
    const time = page.locator('time')
    const jst = new Date(Date.parse(await time.getAttribute('datetime')) + 9 * 60 * 60 * 1000)
    const clock = jst.toISOString().slice(11, 16)
    assert.match(await time.innerText(), new RegExp(`^${jst.getUTCFullYear()}/\\d+/\\d+ ${clock} JST$`))
    await context.close()
  })

  it('同じ文書に差し込み直しても操作できる', async () => {
    const { page, frame, errors } = await openLikeGitHub(shared.browser)
    await insert(page)
    await page.waitForTimeout(300)
    await frame.locator('.zoom').first().click()
    assert.equal(await frame.locator('#viewer').isVisible(), true)
    assert.deepEqual(errors, [])
    await page.close()
  })

  it('スクリプトを使えなくても、すべての画像が見える', async () => {
    const context = await shared.browser.newContext({ javaScriptEnabled: false })
    const page = await context.newPage()
    await page.goto(`file://${report}`)
    assert.equal(await page.locator('.zoom img:not(.diff):visible').count(), CHANGED * 2 + 2)
    assert.equal(await page.locator('#nav img:visible').count(), CHANGED + 2)
    await context.close()
  })

  it('ファイルを直接開いても、スクリプトは 1 回だけ動く', async () => {
    const page = await shared.browser.newPage()
    await page.addInitScript(() => {
      const original = EventTarget.prototype.addEventListener
      window.keydownListeners = 0
      EventTarget.prototype.addEventListener = function (type, ...rest) {
        if (type === 'keydown') window.keydownListeners += 1
        return original.call(this, type, ...rest)
      }
    })
    await page.goto(`file://${report}`)
    await page.locator('img[src="data:,"]').waitFor({ state: 'detached' })
    assert.equal(await page.evaluate(() => window.keydownListeners), 1)
    await page.close()
  })
})

describe('ローカルの一覧画面', () => {
  const root = mkdtempSync(join(tmpdir(), 'vb-'))
  const state = join(root, 's')
  const log = join(root, 'opened')
  const browserCommand = join(root, 'browser')
  const shared = {}

  const clean = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/^(GIT_|GITHUB_VRT_|XDG_|CI$|SSH_CONNECTION$)/.test(name)),
  )
  const env = { ...clean, GITHUB_VRT_STATE_DIR: state, GITHUB_VRT_BROWSER: browserCommand, GITHUB_VRT_IDLE_MS: '60000' }
  const git = (repo, ...args) =>
    execFileSync('git', ['-C', repo, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=/dev/null', ...args], { env: clean, encoding: 'utf8' }).trim()

  const repository = (name) => {
    const repo = join(root, name)
    mkdirSync(repo)
    git(repo, 'init', '-q', '-b', 'main')
    git(repo, 'commit', '-q', '--allow-empty', '-m', 'base')
    git(repo, 'remote', 'add', 'origin', `https://github.com/acme/${name}.git`)
    return repo
  }

  const publish = (repo, title) => {
    const sha = git(repo, 'rev-parse', 'HEAD')
    const out = join(root, 'report.html')
    const stdout = execFileSync('node', ['dist/vrt.mjs', '--base', join(root, 'base'), '--head', join(root, 'head'), '--out', out, '--title', title, '--save', '--open', '--base-sha', sha, '--head-sha', sha, '--repo-dir', repo], { env, encoding: 'utf8' })
    return stdout.match(/^保存: .*\/(.+)$/m)[1]
  }

  const control = (method, path) =>
    new Promise((resolve) => {
      const client = request({ socketPath: join(state, 'server.sock'), method, path, agent: false }, (response) => {
        response.resume()
        response.on('end', () => resolve(true))
      })
      client.on('error', () => resolve(false))
      client.end()
    })

  const openViewer = async (width, height = 900) => {
    const context = await shared.browser.newContext({ viewport: { width, height } })
    const page = await context.newPage()
    page.setDefaultTimeout(5000)
    const problems = []
    page.on('pageerror', (error) => problems.push(error.message))
    page.on('console', (message) => {
      if (/Content Security Policy|Refused to/.test(message.text())) problems.push(message.text())
    })
    const connected = page.waitForRequest((sent) => sent.url().endsWith('/events'))
    await page.goto(shared.url)
    await (await connected).response()
    return { context, page, problems }
  }

  before(async () => {
    for (const [side, shade] of [['base', 255], ['head', 0]]) {
      mkdirSync(join(root, side))
      for (const [name, width, height] of [['home', 200, 200], ['bar', 800, 80]]) {
        const png = new PNG({ width, height })
        png.data.fill(shade)
        writeFileSync(join(root, side, `${name}.png`), PNG.sync.write(png))
      }
    }
    writeFileSync(browserCommand, `#!/bin/sh\necho "$1" >> '${log}'\n`)
    chmodSync(browserCommand, 0o755)
    shared.first = repository('first')
    shared.second = repository('second')
    shared.id = publish(shared.first, '最初の比較')
    shared.browser = await chromium.launch()
    shared.url = readFileSync(log, 'utf8').trim()
    shared.base = new URL(shared.url).origin
  })
  after(async () => {
    await shared.browser?.close()
    if (existsSync(join(state, 'server.sock'))) await control('POST', '/shutdown')
    rmSync(root, { recursive: true, force: true })
  })

  it('iframe のレポートを操作でき、CSP 違反とページのエラーが無い', async () => {
    const { context, page, problems } = await openViewer(1440)
    const frame = page.frameLocator('iframe')
    await frame.locator('html.ready').waitFor()
    await frame.getByRole('radio', { name: '差分のみ' }).first().check()
    assert.equal(await frame.locator('.diff:visible').count(), 1)
    const size = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight])
    assert.deepEqual(size, [1440, 900])
    assert.deepEqual(problems, [])
    await context.close()
  })

  it('枠の中の拡大表示は「戻る」で閉じ、一覧画面はそのまま残る', async () => {
    const closers = {
      戻る: (page) => page.evaluate(() => history.back()),
      Esc: (page) => page.keyboard.press('Escape'),
      ヘッダー: (page) => page.mouse.click(700, 20),
    }
    for (const [name, close] of Object.entries(closers)) {
      const { context, page, problems } = await openViewer(1440)
      const frame = page.frameLocator('iframe')
      const viewer = frame.locator('#viewer')
      const zoom = frame.locator('.zoom').nth(1)
      await frame.locator('html.ready').waitFor()
      await zoom.click()
      assert.equal(await viewer.isVisible(), true)
      await page.locator('header[inert]').waitFor()
      await close(page)
      await viewer.waitFor({ state: 'hidden' })
      await page.waitForTimeout(200)
      assert.equal(page.url(), shared.url)
      assert.equal(await page.locator('header[inert]').count(), 0, name)
      assert.equal(await zoom.evaluate((node) => node === document.activeElement), true, name)
      assert.deepEqual(problems, [])
      await context.close()
    }
  })

  it('一覧のメニューは閉じた状態で始まり、外を押すか Esc で閉じる', async () => {
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      const { context, page } = await openViewer(width, height)
      const nav = page.locator('#runs')
      const toggle = page.locator('.switch')
      const state = async () => [
        await nav.isVisible(),
        await toggle.getAttribute('aria-expanded'),
        await page.evaluate(() => document.documentElement.scrollWidth),
      ]
      assert.deepEqual(await state(), [false, 'false', width])
      await toggle.click()
      assert.deepEqual(await state(), [true, 'true', width])
      await page.keyboard.press('Escape')
      assert.equal(await nav.isVisible(), false)
      assert.equal(await toggle.evaluate((node) => node === document.activeElement), true)
      await toggle.click()
      await page.mouse.click(width - 5, height - 5)
      assert.equal(await nav.isVisible(), false)
      await context.close()
    }
  })

  it('枠の中のレポートは題名を重ねて出さず、横長の画像を上下に並べる', async () => {
    const { context, page } = await openViewer(1440)
    const frame = page.frameLocator('iframe')
    await frame.locator('html.ready').waitFor()
    assert.equal(await page.locator('h1').count(), 1)
    assert.equal(await frame.locator('h1').isVisible(), false)
    const gap = await frame.locator('#nav').evaluate((nav) => nav.getBoundingClientRect().top - document.querySelector('header').getBoundingClientRect().bottom)
    assert.equal(gap, 0)
    const [before, after] = await frame.locator('.flat figure').evaluateAll((all) => all.map((node) => node.getBoundingClientRect().toJSON()))
    assert.equal(before.left, after.left)
    assert.ok(after.top >= before.bottom)
    await context.close()
  })

  it('新着は題名と一覧で知らせて表示中の比較は切り替えず、置き換わった比較はその旨を出す', async () => {
    const { context, page, problems } = await openViewer(1440)
    const id = publish(shared.second, '次の比較')
    const status = page.getByRole('status')
    await status.getByText('新しい比較: 次の比較').waitFor()
    assert.equal(await page.title(), '(1) 最初の比較')
    assert.equal(await page.locator('#run-list a').count(), 2)
    assert.equal(await page.locator('#new-count').textContent(), '新着 1')
    assert.equal(page.url(), shared.url)
    assert.equal(await page.locator('iframe').getAttribute('src'), `/runs/${shared.id}/report#title`)
    assert.equal(await page.locator('[aria-current=page]').getAttribute('data-id'), shared.id)

    await status.getByRole('link', { name: '開く' }).click()
    await page.waitForURL(`${shared.base}/runs/${id}`)
    assert.equal(await page.title(), '次の比較')
    assert.equal(await page.locator('#new-count').isVisible(), false)

    await page.waitForLoadState('load')
    await page.waitForTimeout(500)
    publish(shared.second, '撮り直し')
    await status.getByText('この比較は一覧から消えました').waitFor()
    assert.equal(await page.locator('iframe').getAttribute('src'), `/runs/${id}/report#title`)
    assert.equal(readFileSync(log, 'utf8').trim().split('\n').length, 1)
    assert.deepEqual(problems, [])
    await context.close()
  })

  it('通知の接続ができる前に保存された比較も、新着として出す', async () => {
    const context = await shared.browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await context.newPage()
    await page.route('**/events', async (route) => {
      publish(shared.second, '接続前の比較')
      await route.continue()
    })
    await page.goto(shared.url)
    await page.getByRole('status').getByText('新しい比較: 接続前の比較').waitFor({ timeout: 5000 })
    assert.equal(await page.locator('#new-count').isVisible(), true)
    await context.close()
  })

  it('新着で一覧が入れ替わっても、選んでいるリンクのフォーカスを保つ', async () => {
    const { context, page } = await openViewer(1440)
    await page.locator('.switch').click()
    await page.locator(`#run-list a[data-id="${shared.id}"]`).focus()
    publish(shared.second, 'フォーカス中の比較')
    await page.getByRole('status').getByText('新しい比較: フォーカス中の比較').waitFor()
    assert.equal(await page.evaluate(() => document.activeElement.dataset.id), shared.id)
    await context.close()
  })

  it('比較が多くても、選んでいる比較を一覧の見える範囲に出す', async () => {
    for (const number of Array(15).keys()) publish(repository(`many-${number}`), `比較 ${number}`)
    for (const [width, height] of [[1440, 900], [390, 844]]) {
      const { context, page } = await openViewer(width, height)
      await page.locator('.switch').click()
      const isInside = await page.evaluate(() => {
        const [nav, link] = ['#runs', '#run-list [aria-current]'].map((name) => document.querySelector(name).getBoundingClientRect())
        return link.top >= nav.top && link.bottom <= nav.bottom + 1
      })
      assert.equal(isInside, true, String(width))
      await context.close()
    }
  })

  it('画面を開きすぎて更新が止まったら、その旨を出す', async () => {
    const { context, page } = await openViewer(1440)
    const others = []
    publish(shared.second, '止まる前の比較')
    await page.getByRole('status').getByText('新しい比較: 止まる前の比較').waitFor()
    for (const _ of Array(4).keys()) others.push(await openViewer(1440))
    await page.getByRole('status').getByText('この画面の自動更新を止めました').waitFor()
    assert.match(await page.getByRole('status').textContent(), /新しい比較: 止まる前の比較/)
    for (const opened of [{ context }, ...others]) await opened.context.close()
  })

  it('ほかの Web サイトからは、読み取りも埋め込みもできない', async () => {
    const other = createServer((_, response) => response.setHeader('Content-Type', 'text/html').end('<title>other</title>'))
    await new Promise((resolve) => other.listen(0, '127.0.0.1', resolve))
    const { context, page } = await openViewer(1440)
    for (const host of ['localhost', '127.0.0.1', 'other.localhost']) {
      await page.goto(`http://${host}:${other.address().port}/`)
      const outcome = await page.evaluate(async (base) => {
        const read = await fetch(base).then(() => 'read', () => 'blocked')
        const opaque = await fetch(base, { mode: 'no-cors' }).then(({ type }) => type, () => 'blocked')
        const events = await new Promise((resolve) => {
          const source = new EventSource(base + '/events')
          source.onopen = () => resolve('open')
          source.onerror = () => resolve('blocked')
        })
        return [read, opaque, events]
      }, shared.base)
      assert.deepEqual(outcome, ['blocked', 'blocked', 'blocked'], host)
      const [framed] = await Promise.all([
        page.waitForResponse((response) => response.url().startsWith(shared.base)),
        page.evaluate((url) => {
          const frame = document.createElement('iframe')
          frame.src = url
          document.body.append(frame)
        }, shared.url),
      ])
      assert.equal(framed.status(), 403, host)
    }
    await context.close()
    other.close()
  })

  it('複数の新着は件数にまとめ、一覧を開ける', async () => {
    const { context, page } = await openViewer(1440)
    const status = page.getByRole('status')
    publish(shared.second, '新着の一つ目')
    await status.getByText('新しい比較: 新着の一つ目').waitFor()
    publish(repository('grouped'), '新着の二つ目')
    await status.getByText('新しい比較 2 件').waitFor()
    await status.getByRole('button', { name: '一覧を見る' }).click()
    assert.equal(await page.locator('#runs').isVisible(), true)
    assert.equal(await page.locator('.badge:visible').count(), 2)
    assert.equal(await page.locator('.toast').isVisible(), false)
    await context.close()
  })

  it('拡大表示中に通知を操作しても拡大表示は残り、Esc は一覧、拡大表示の順に閉じる', async () => {
    const { context, page } = await openViewer(1440)
    const frame = page.frameLocator('iframe')
    const viewer = frame.locator('#viewer')
    const status = page.getByRole('status')
    const title = frame.locator('#viewer-title')
    const pressAndExpectMove = async (key) => {
      const before = await title.textContent()
      await page.waitForTimeout(200)
      await page.keyboard.press(key)
      await page.waitForTimeout(200)
      assert.notEqual(await title.textContent(), before)
    }
    await frame.locator('html.ready').waitFor()
    await frame.locator('.zoom').first().click()
    publish(shared.second, '拡大中の一つ目')
    await status.getByText('新しい比較: 拡大中の一つ目').waitFor()
    publish(repository('viewing'), '拡大中の二つ目')
    await status.getByRole('button', { name: '一覧を見る' }).click()
    await page.waitForTimeout(200)
    assert.deepEqual([await page.locator('#runs').isVisible(), await viewer.isVisible()], [true, true])
    assert.equal(await page.evaluate(() => document.activeElement.matches('#run-list a')), true)
    await page.keyboard.press('Escape')
    assert.deepEqual([await page.locator('#runs').isVisible(), await viewer.isVisible()], [false, true])
    await pressAndExpectMove('ArrowRight')
    publish(shared.second, '拡大中の三つ目')
    await status.getByRole('button', { name: '一覧を見る' }).click()
    await page.locator('.backdrop').click({ position: { x: 1400, y: 450 } })
    assert.deepEqual([await page.locator('#runs').isVisible(), await viewer.isVisible()], [false, true])
    await pressAndExpectMove('ArrowLeft')
    publish(shared.second, '拡大中の四つ目')
    await page.locator('.toast > button').click()
    await pressAndExpectMove('ArrowRight')
    await page.evaluate(() => document.activeElement.blur())
    await page.keyboard.press('Escape')
    await viewer.waitFor({ state: 'hidden' })
    await context.close()
  })

  it('サーバーが止まったらその旨を出し、次の比較でつなぎ直して新着を出す', async () => {
    const { context, page } = await openViewer(1440)
    const status = page.getByRole('status')
    const before = readFileSync(log, 'utf8')
    await control('POST', '/shutdown')
    await status.getByText('サーバーが止まっています').waitFor({ timeout: 15000 })
    publish(shared.second, '入れ替え後の比較')
    await status.getByText('新しい比較: 入れ替え後の比較').waitFor()
    assert.equal(await status.getByText('サーバーが止まっています').count(), 0)
    assert.equal(readFileSync(log, 'utf8'), before)
    await context.close()
  })
})
