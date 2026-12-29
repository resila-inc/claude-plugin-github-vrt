import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, test } from 'node:test'

const HOOK = path.join(import.meta.dirname, '../hooks/suggest-compare.mjs')
const root = mkdtempSync(path.join(tmpdir(), 'suggest-compare-'))
after(() => rmSync(root, { recursive: true, force: true }))

function repository(name, files) {
  const dir = path.join(root, name)
  mkdirSync(dir)
  const git = (...args) =>
    execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgSign=false', '-c', 'core.hooksPath=/dev/null', ...args], { stdio: 'ignore' })
  git('init', '-q')
  git('commit', '-q', '--allow-empty', '-m', 'base')
  git('update-ref', 'refs/remotes/origin/main', 'HEAD')
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true })
    writeFileSync(path.join(dir, file), content)
  }
  git('add', '-A')
  git('commit', '-q', '--allow-empty', '-m', 'change')
  return dir
}

const screen = repository('screen', { 'src/Top.tsx': '' })
const spaced = repository('with space', { 'src/top.css.ts': '' })
const server = repository('server', { 'src/api.ts': '', 'README.md': '', 'src/Top.test.tsx': '' })
const automated = repository('automated', {
  'src/Top.tsx': '',
  '.github/workflows/vrt.yml': '- uses: resila-inc/claude-plugin-github-vrt@0123456',
})
const japanese = repository('japanese', { 'src/画面.tsx': '' })
const unreadable = repository('unreadable', { 'src/Top.tsx': '' })
mkdirSync(path.join(unreadable, '.github/workflows/directory.yml'), { recursive: true })
symlinkSync('missing', path.join(unreadable, '.github/workflows/broken.yml'))

function run(command, { cwd = screen, ...rest } = {}) {
  const { status, stdout, stderr } = spawnSync('node', [HOOK], {
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd, ...rest }),
    encoding: 'utf8',
    timeout: 5000,
  })
  assert.equal(status, 0, stderr)
  return stdout === '' ? null : JSON.parse(stdout).hookSpecificOutput.additionalContext
}

for (const command of [
  'gh pr create --title x --body y',
  'git push',
  'git push -u origin feature/x',
  'git add -A && git commit -m x && git push',
  'GH_TOKEN=x gh pr create --fill',
  'npm test\ngit push origin HEAD',
  'gh pr create -d --fill',
  'gh pr new --fill',
  'gh -R owner/repo pr create --fill',
  'gh pr create --title "add -n; option" --body "use --tags --help here"',
  'GH_TOKEN=$(gh auth token) gh pr create --fill',
  'git push origin HEAD --tags',
  'git --no-pager -c a=b push 2>&1 | tail -3',
  'if true; then git push; fi',
  'git add . && \\\n  git commit -m "x" && \\\n  git push',
  "# don't use main\ngh pr create --title 'x' --body 'y'",
  "echo done # it's ok\ngit push && echo 'done'",
  'URL="$(gh pr create --title "a b" --fill)"',
  'echo "$(git push 2>&1)"',
  `git commit -m "$(cat <<'EOF'\nfix: don't use "x\nEOF\n)" && git push`,
]) {
  test(`画面のファイルが変わっていれば知らせる: ${JSON.stringify(command)}`, () => {
    assert.match(run(command), /github-vrt:compare/)
  })
}

for (const command of [
  'git status',
  'gh pr view 5',
  'echo "git push"',
  'git commit -m "gh pr create の説明"',
  'git stash push',
  'git push origin --delete feature/x',
  'git push --tags',
  'git push --dry-run',
  'git push origin :refs/github-vrt/pr-5',
  'gh pr create --web',
  '# git push',
  'git push origin --tags # リリースの印',
  'git push origin --tags 2>&1 | tail -3',
  'git push origin :old 2>&1',
  "cat > notes.md <<'EOF'\ngit push\nEOF",
  'grep -E "(git push|x)" README.md',
]) {
  test(`PR を作りも更新もしないコマンドでは知らせない: ${JSON.stringify(command)}`, () => {
    assert.equal(run(command), null)
  })
}

test('push の後に PR も作っていれば、PR の作成として伝える', () => {
  assert.match(run('git push && gh pr create --fill'), /PR を作った/)
})

test('日本語のファイル名の画面でも知らせる', () => {
  assert.match(run('git push', { cwd: japanese }), /github-vrt:compare/)
})

test('ワークフローの置き場に読めないものがあっても、失敗せずに判断する', () => {
  assert.match(run('git push', { cwd: unreadable }), /github-vrt:compare/)
})

test('引用符や改行が並ぶ長いコマンドでも、すぐ終わる', () => {
  const started = performance.now()
  run(`git ${'-C "a" '.repeat(5000)}x`)
  run('\n'.repeat(100000))
  run(`git commit -m "${'a '.repeat(100000)}`)
  run(`cat <<EOF\n${'x '.repeat(100000)}`)
  run(`echo ${"\" ' ".repeat(5000)}`)
  run('a;'.repeat(100000))
  assert.ok(performance.now() - started < 5000)
})

test('画面のファイルが変わっていなければ知らせない', () => {
  assert.equal(run('git push', { cwd: server }), null)
})

test('CI で自動投稿しているリポジトリでは知らせない', () => {
  assert.equal(run('gh pr create --fill', { cwd: automated }), null)
})

for (const [title, command] of [
  ['git -C', `git -C ${screen} push`],
  ['cd', `cd ${screen} && git push`],
  ['cd の後の改行', `cd ${screen}\ngh pr create --fill`],
  ['空白を含むパスの cd', `cd "${spaced}" && git push`],
  ['空白を含むパスの git -C', `git -C '${spaced}' push origin HEAD`],
  ['相対パスの cd', 'cd ../screen && git push'],
]) {
  test(`コマンドが指すリポジトリで判断する: ${title}`, () => {
    assert.match(run(command, { cwd: server }), /github-vrt:compare/)
  })
}

test('リポジトリを特定できなければ、判断を Claude に任せて知らせる', () => {
  assert.match(run('cd "$REPO" && git push', { cwd: server }), /github-vrt:compare/)
})

test('PR の作成と push を区別して伝える', () => {
  assert.match(run('gh pr create --fill'), /PR を作った/)
  assert.match(run('git push'), /開いている PR があり/)
})

test('サブエージェントには、実行ではなく報告を頼む', () => {
  const text = run('git push', { agent_id: 'a1' })
  assert.match(text, /最後の報告に含める/)
  assert.doesNotMatch(text, /github-vrt:compare/)
})
