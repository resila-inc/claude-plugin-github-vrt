import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'

const PATH_ARGUMENT = String.raw`"[^"]*"|'[^']*'|[^\s;&|]+`
const COMMAND_HEAD = String.raw`(?:^|[;&|(\n])\s*(?:\w+=\S*\s+)*`
const PUBLISH = new RegExp(
  `${COMMAND_HEAD}(?:gh\\s+pr\\s+(?<create>create)|git\\s+(?:-C\\s+(?<dir>${PATH_ARGUMENT})\\s+|-c\\s+\\S+\\s+)*push)(?=\\s|$|[;&|)])(?<args>[^;&|\\n]*)`,
  'g',
)
const CHANGE_DIR = new RegExp(`${COMMAND_HEAD}cd\\s+(${PATH_ARGUMENT})`, 'g')
const NOT_A_PR_UPDATE = /\s(?:--delete|-d|--tags|--dry-run|-n|--help)(?=\s|$)/
const SCREEN_FILE = /\.(?:[jt]sx|vue|svelte|astro|html?|css|s[ac]ss|less|mdx|css\.ts)$/
const TEST_FILE = /\.(?:test|spec)\./
const ACTION = 'claude-plugin-github-vrt@'
const DEFAULT_BRANCHES = ['origin/HEAD', 'origin/main', 'origin/master']

/** コマンドの中から、PR を作るか更新する操作と、それを実行したディレクトリを取り出す。 */
function find_publish(command, cwd) {
  const found = [...command.matchAll(PUBLISH)].find(({ groups }) => !NOT_A_PR_UPDATE.test(groups.args))
  if (!found) return null
  const moves = [...command.slice(0, found.index + 1).matchAll(CHANGE_DIR)].map(([, dir]) => dir)
  const dir = [...moves, found.groups.dir]
    .filter(Boolean)
    .map((raw) => raw.replace(/^(["'])(.*)\1$/, '$2').replace(/^~(?=\/|$)/, homedir()))
    .reduce((current, next) => path.resolve(current, next), cwd)
  return { is_create: Boolean(found.groups.create), dir }
}

function git(dir, ...args) {
  try {
    return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return null
  }
}

/** 既定ブランチから変わったファイル。調べられなければ null */
function changed_files(root) {
  const base = DEFAULT_BRANCHES.find((ref) => git(root, 'rev-parse', '-q', '--verify', ref))
  const names = base ? git(root, 'diff', '--name-only', `${base}...HEAD`) : null
  return names === null ? null : names.split('\n')
}

function is_published_by_ci(root) {
  const workflows = path.join(root, '.github/workflows')
  return (
    existsSync(workflows) &&
    readdirSync(workflows)
      .filter((name) => /\.ya?ml$/.test(name))
      .some((name) => readFileSync(path.join(workflows, name), 'utf8').includes(ACTION))
  )
}

function needs_compare(dir) {
  const root = git(dir, 'rev-parse', '--show-toplevel')
  if (root === null) return true
  if (is_published_by_ci(root)) return false
  const files = changed_files(root)
  return files === null || files.some((name) => SCREEN_FILE.test(name) && !TEST_FILE.test(name))
}

function message({ is_create, dir }, is_subagent) {
  const event = is_create ? 'PR を作った。' : 'push した。開いている PR があり、'
  const action = is_subagent
    ? '自分では実行せず、画面の比較がまだであることを最後の報告に含める'
    : 'github-vrt:compare スキルで変更前と変更後の画面を比べ、PR に載せる'
  return `github-vrt: ${dir} で${event}画面の見た目が変わりうるなら${action}。変わらない変更なら何もしなくてよい。ユーザーが比較や投稿を断っていれば、それに従う。`
}

const input = JSON.parse(readFileSync(0, 'utf8'))
const publish = find_publish(input.tool_input?.command ?? '', input.cwd ?? process.cwd())
if (publish && needs_compare(publish.dir)) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PostToolUse',
        additionalContext: message(publish, Boolean(input.agent_id)),
      },
    }),
  )
}
