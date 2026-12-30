import assert from 'node:assert/strict'
import { execFile, execFileSync, spawnSync } from 'node:child_process'
import {
  existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync,
  symlinkSync, utimesSync, writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, describe, test } from 'node:test'
import { PNG } from 'pngjs'

const SCRIPT = path.join(import.meta.dirname, '../dist/vrt.mjs')
const root = mkdtempSync(path.join(tmpdir(), 'save-run-'))
after(() => rmSync(root, { recursive: true, force: true }))

const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')))
const temp = () => mkdtempSync(path.join(root, 'd-'))
const git = (dir, ...args) =>
  execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=/dev/null', ...args], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()

function repository(origin, name = 'project') {
  const dir = path.join(temp(), name)
  mkdirSync(dir)
  git(dir, 'init', '-q', '-b', 'main')
  for (const content of ['a', 'b']) {
    writeFileSync(path.join(dir, 'file.txt'), content)
    git(dir, 'add', '-A')
    git(dir, 'commit', '-q', '-m', content)
  }
  if (origin) git(dir, 'remote', 'add', 'origin', origin)
  return { dir, baseSha: git(dir, 'rev-parse', 'HEAD~1'), headSha: git(dir, 'rev-parse', 'HEAD') }
}

function image(file, height, blackRows = []) {
  const png = new PNG({ width: 20, height })
  png.data.fill(255)
  for (const y of blackRows) for (const x of Array(20).keys()) png.data.set([0, 0, 0, 255], (y * 20 + x) * 4)
  writeFileSync(file, PNG.sync.write(png))
}

const base = temp()
const head = temp()
image(path.join(base, 'same.png'), 10)
image(path.join(head, 'same.png'), 10)
image(path.join(base, 'small.png'), 100)
image(path.join(head, 'small.png'), 100, [5])
image(path.join(base, 'apart.png'), 300)
image(path.join(head, 'apart.png'), 300, [10, 50, 91, 200, 201])
image(path.join(base, 'gone.png'), 10)
image(path.join(head, 'new.png'), 12)

const main = repository('https://example.com/owner/name.git')

function compare(state, { repo = main, save = true, args = [], nodeArgs = [], extraEnv = {} } = {}) {
  const out = path.join(temp(), 'report.html')
  const saveArgs = save ? ['--save', '--base-sha', repo.baseSha, '--head-sha', repo.headSha, '--repo-dir', repo.dir] : []
  const result = spawnSync('node', [...nodeArgs, SCRIPT, '--base', base, '--head', head, '--out', out, ...saveArgs, ...args], {
    env: { ...env, GITHUB_VRT_STATE_DIR: state, ...extraEnv },
    encoding: 'utf8',
  })
  return { ...result, out, saved: result.stdout.match(/^保存: (.+)$/m)?.[1] }
}

function compareAsync(state, args) {
  const saveArgs = ['--save', '--base-sha', main.baseSha, '--head-sha', main.headSha, '--repo-dir', main.dir]
  const out = path.join(temp(), 'report.html')
  return new Promise((resolve, reject) =>
    execFile(
      'node',
      [SCRIPT, '--base', base, '--head', head, '--out', out, ...saveArgs, ...args],
      { env: { ...env, GITHUB_VRT_STATE_DIR: state } },
      (error, stdout) => (error ? reject(error) : resolve(stdout)),
    ),
  )
}

function save(state, options) {
  const result = compare(state, options)
  assert.equal(result.status, 0, result.stderr)
  assert.ok(result.saved, result.stderr)
  return result
}

const failWritingRunJson = `data:text/javascript,${encodeURIComponent(`
import fs from 'node:fs/promises'
import { syncBuiltinESMExports } from 'node:module'
const { writeFile } = fs
fs.writeFile = async (file, ...rest) => {
  if (String(file).endsWith('run.json')) throw new Error('ENOSPC: test')
  return writeFile(file, ...rest)
}
syncBuiltinESMExports()
`)}`

const runOf = (directory) => JSON.parse(readFileSync(path.join(directory, 'run.json'), 'utf8'))
const stored = (state) => readdirSync(path.join(state, 'runs')).sort()
const idsOf = (...results) => results.map(({ saved }) => path.basename(saved)).sort()

function seed(state, index, extra = {}) {
  const id = `20200101T0000${String(index).padStart(2, '0')}000Z-0000abcd`
  const directory = path.join(state, 'runs', id)
  mkdirSync(directory, { recursive: true })
  const run = { id, repository: 'other/repo', identity: 'example.com/other/repo', branch: `b${index}`, savedAt: `2020-01-01T00:00:${String(index).padStart(2, '0')}.000Z`, ...extra }
  writeFileSync(path.join(directory, 'run.json'), JSON.stringify(run))
  return id
}

describe('--save', () => {
  test('run.json と 5 種のファイルを保存する', () => {
    const state = temp()
    const { saved, out, stdout } = save(state, { args: ['--pr', '12', '--title', '題'] })
    const run = runOf(saved)
    assert.equal(stdout.trimEnd().split('\n').at(-1), `保存: ${saved}`)
    assert.equal(saved, path.join(state, 'runs', run.id))
    assert.match(run.id, /^\d{8}T\d{9}Z-[0-9a-f]{8}$/)
    assert.equal(run.id.split('-')[0], run.savedAt.replace(/[-:.]/g, ''))
    const { id, savedAt, gitDir, screens, ...rest } = run
    assert.deepEqual(rest, { version: 1, title: '題', repository: 'owner/name', identity: 'example.com/owner/name', branch: 'main', pullRequest: 12, baseSha: main.baseSha, headSha: main.headSha })
    assert.equal(path.basename(gitDir), '.git')
    assert.deepEqual(screens.map(({ key }) => key), ['gone', 'new', 'apart', 'small', 'same'])
    const byKey = Object.fromEntries(screens.map((screen) => [screen.key, screen]))
    assert.deepEqual(byKey.new, { key: 'new', status: 'added', diffRatio: 0, diffRegions: [], currentSize: { width: 20, height: 12 } })
    assert.deepEqual(byKey.gone, { key: 'gone', status: 'removed', diffRatio: 0, diffRegions: [], baselineSize: { width: 20, height: 10 } })
    assert.deepEqual(byKey.same, { key: 'same', status: 'unchanged', diffRatio: 0, diffRegions: [], baselineSize: { width: 20, height: 10 }, currentSize: { width: 20, height: 10 } })
    assert.deepEqual(byKey.small.diffSize, { width: 20, height: 100 })
    assert.equal(byKey.small.diffRatio, 0.01)
    assert.deepEqual(readdirSync(path.join(saved, 'base')).sort(), ['apart.png', 'gone.png', 'same.png', 'small.png'])
    assert.deepEqual(readdirSync(path.join(saved, 'head')).sort(), ['apart.png', 'new.png', 'same.png', 'small.png'])
    assert.deepEqual(readdirSync(path.join(saved, 'diff')).sort(), ['apart.png', 'small.png'])
    assert.deepEqual(readFileSync(path.join(saved, 'head/apart.png')), readFileSync(path.join(head, 'apart.png')))
    assert.deepEqual(readFileSync(path.join(saved, 'report.html')), readFileSync(out))
  })

  test('40px を超えて離れた差分を別のまとまりにする', () => {
    const { saved } = save(temp())
    const apart = runOf(saved).screens.find(({ key }) => key === 'apart')
    assert.deepEqual(apart.diffRegions, [10, 91, 200])
  })

  test('ディレクトリは 0700、ファイルは 0600', () => {
    const state = temp()
    mkdirSync(path.join(state, 'runs'), { mode: 0o755 })
    const { saved } = save(state)
    const mode = (file) => statSync(file).mode & 0o777
    for (const dir of [path.join(state, 'runs'), saved, ...['base', 'head', 'diff'].map((name) => path.join(saved, name))]) assert.equal(mode(dir), 0o700, dir)
    for (const file of ['run.json', 'report.html', 'base/same.png', 'head/same.png', 'diff/apart.png']) assert.equal(mode(path.join(saved, file)), 0o600, file)
  })

  test('同じ PR の前回分だけを消し、別の PR・別のリポジトリの分は残す', () => {
    const state = temp()
    const other = repository('git@example.com:owner/other.git')
    save(state, { args: ['--pr', '1'] })
    const second = save(state, { args: ['--pr', '2'] })
    const elsewhere = save(state, { repo: other, args: ['--pr', '1'] })
    const branchOnly = save(state)
    const latest = save(state, { args: ['--pr', '1'] })
    assert.deepEqual(stored(state), idsOf(second, elsewhere, branchOnly, latest))
    assert.equal(runOf(elsewhere.saved).repository, 'owner/other')
  })

  test('PR が無ければ同じブランチの前回分だけを消す', () => {
    const state = temp()
    const repo = repository('ssh://git@example.com:22/owner/name.git')
    save(state, { repo })
    const withPr = save(state, { repo, args: ['--pr', '3'] })
    git(repo.dir, 'switch', '-q', '-c', 'topic')
    const topic = save(state, { repo })
    git(repo.dir, 'switch', '-q', 'main')
    const latest = save(state, { repo })
    assert.deepEqual(stored(state), idsOf(withPr, topic, latest))
    assert.equal(runOf(latest.saved).repository, 'owner/name')
  })

  test('同じ PR を同時に保存しても、少なくとも最新の 1 件は残る', async () => {
    const rounds = Array.from({ length: 6 }, async () => {
      const state = temp()
      const results = await Promise.all([1, 2, 3].map(() => compareAsync(state, ['--pr', '1'])))
      const newest = results.map((stdout) => path.basename(stdout.match(/^保存: (.+)$/m)[1])).sort().at(-1)
      assert.ok(stored(state).includes(newest), `残り: ${stored(state)}`)
    })
    await Promise.all(rounds)
  })

  test('後から始まった保存があれば、先に始まった保存はそれを消さない', () => {
    const state = temp()
    const first = save(state, { args: ['--pr', '1'] })
    const { id, ...run } = runOf(first.saved)
    const newer = '29990101T000000000Z-0000abcd'
    mkdirSync(path.join(state, 'runs', newer))
    writeFileSync(path.join(state, 'runs', newer, 'run.json'), JSON.stringify({ ...run, id: newer }))
    const late = save(state, { args: ['--pr', '1'] })
    assert.deepEqual(stored(state), [...idsOf(late), newer].sort())
  })

  test('名前が同じでも、別のリポジトリの保存は消さない', () => {
    const state = temp()
    const repos = [
      repository(undefined, 'app'),
      repository(undefined, 'app'),
      repository('https://one.example.com/owner/name.git'),
      repository('https://two.example.com/owner/name.git'),
    ]
    const results = repos.map((repo) => save(state, { repo }))
    assert.deepEqual(stored(state), idsOf(...results))
  })

  test('同じリポジトリなら、origin の書き方が違っても前回分を消す', () => {
    const state = temp()
    const origins = ['https://user:p%40ss@example.com/owner/name.git', 'git@example.com:owner/name.git', 'ssh://git@example.com:22/owner/name']
    const results = origins.map((origin) => save(state, { repo: repository(origin) }))
    assert.deepEqual(stored(state), idsOf(results.at(-1)))
    assert.equal(runOf(results.at(-1).saved).identity, 'example.com/owner/name')
  })

  test('Git リポジトリの外なら、対処を示して比較は成功する', () => {
    const result = compare(temp(), { repo: { ...main, dir: temp() } })
    assert.equal(result.status, 0)
    assert.match(result.stderr, /保存に失敗: Git リポジトリではありません.*--repo-dir/)
  })

  test('リポジトリの所有者が違うときは、git の示す理由と対処をそのまま出す', () => {
    const extraEnv = { GIT_TEST_ASSUME_DIFFERENT_OWNER: '1', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' }
    const result = compare(temp(), { extraEnv })
    assert.equal(result.status, 0)
    assert.match(result.stderr, /保存に失敗: [\s\S]*dubious ownership[\s\S]*safe\.directory/)
    assert.doesNotMatch(result.stderr, /Git リポジトリではありません/)
  })

  test('ブランチから切り離した状態の保存どうしは消し合わない', () => {
    const state = temp()
    const repo = repository()
    git(repo.dir, 'switch', '-q', '--detach')
    const first = save(state, { repo })
    const second = save(state, { repo })
    assert.deepEqual(stored(state), idsOf(first, second))
  })

  test('20 件を超えたら最古を消す', () => {
    const state = temp()
    const seeded = Array.from({ length: 20 }, (_, index) => seed(state, index))
    const result = save(state)
    assert.deepEqual(stored(state), [...seeded.slice(1), path.basename(result.saved)].sort())
  })

  test('読めない保存と作りかけは 24 時間より古ければ消し、無関係なものは触らない', () => {
    const state = temp()
    const runs = path.join(state, 'runs')
    const outside = temp()
    writeFileSync(path.join(outside, 'keep'), '')
    mkdirSync(path.join(runs, 'unrelated'), { recursive: true })
    writeFileSync(path.join(runs, 'note.txt'), '')
    symlinkSync(outside, path.join(runs, '20200101T000000000Z-11111111'))
    const old = ['20200101T000000000Z-22222222', '.tmp-20200101T000000000Z-33333333']
    const fresh = ['20200101T000000000Z-44444444', '.tmp-20200101T000000000Z-55555555']
    for (const name of [...old, ...fresh]) mkdirSync(path.join(runs, name))
    const past = new Date(Date.now() - 25 * 60 * 60 * 1000)
    for (const name of [...old, 'unrelated', 'note.txt']) utimesSync(path.join(runs, name), past, past)
    const result = save(state)
    assert.deepEqual(stored(state), ['unrelated', 'note.txt', '20200101T000000000Z-11111111', ...fresh, path.basename(result.saved)].sort())
    assert.ok(existsSync(path.join(outside, 'keep')))
  })

  test('worktree を削除しても gitDir から差分を取れる', () => {
    const repo = repository(undefined, 'origin-less')
    const worktree = path.join(temp(), 'wt')
    git(repo.dir, 'worktree', 'add', '-q', '-b', 'topic', worktree)
    const run = runOf(save(temp(), { repo: { ...repo, dir: worktree } }).saved)
    git(repo.dir, 'worktree', 'remove', worktree)
    assert.equal(run.branch, 'topic')
    assert.equal(run.repository, 'origin-less')
    execFileSync('git', [`--git-dir=${run.gitDir}`, 'diff', run.baseSha, run.headSha], { env })
  })

  test('origin の認証情報を保存しない', () => {
    const repo = repository('https://dummy-user:dummy-secret@example.com/owner/name.git')
    const json = readFileSync(path.join(save(temp(), { repo }).saved, 'run.json'), 'utf8')
    assert.doesNotMatch(json, /dummy-/)
    assert.equal(JSON.parse(json).repository, 'owner/name')
  })

  test('保存先が書けなくても比較は成功する', () => {
    const state = path.join(temp(), 'file')
    writeFileSync(state, '')
    const result = compare(state)
    assert.equal(result.status, 0)
    assert.match(result.stderr, /^保存に失敗: .+/m)
    assert.equal(result.saved, undefined)
    assert.ok(existsSync(result.out))
  })

  test('書き込みの途中で失敗したら、作りかけも完成品も残さず、比較は成功する', () => {
    const state = temp()
    const result = compare(state, { nodeArgs: ['--import', failWritingRunJson] })
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stderr, /^保存に失敗: ENOSPC: test$/m)
    assert.equal(result.saved, undefined)
    assert.deepEqual(stored(state), [])
    assert.ok(existsSync(result.out))
  })

  test('引数の形式が違えば比較の前に失敗する', () => {
    for (const args of [['--pr', 'x'], ['--base-sha', 'zzzzzzz'], ['--head-sha', '123456']]) {
      const result = compare(temp(), { args })
      assert.equal(result.status, 1, args.join(' '))
      assert.equal(existsSync(result.out), false)
    }
  })
})

test('--save が無ければ保存せず、出力は変わらない', () => {
  const state = temp()
  const { status, stdout, out } = compare(state, { save: false })
  assert.equal(status, 0)
  assert.equal(existsSync(path.join(state, 'runs')), false)
  assert.match(stdout.trimEnd().split('\n').at(-1), new RegExp(`^レポート: ${out}（[\\d.]+MB）$`))
})
