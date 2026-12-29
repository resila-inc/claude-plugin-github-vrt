import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { text } from 'node:stream/consumers'

const HEREDOC = /<<-?\s*(['\"]?)(\w+)\1([^\n]*)\n(?:[\s\S]*?\n)?[ \t]*\2(?=\s|\)|$)/g
const LINE_CONTINUATION = /\\\n/g
const TOKEN = /(?<![^\s;&|()])#[^\n]*|[\n;&|()]+|(?:"(?:[^"\\]|\\[\s\S])*"|'[^']*'|\\[\s\S]|[^\s;&|()"'\\])+/g
const SEPARATOR = /^[\n;&|()]/
const QUOTE = /"((?:[^"\\]|\\[\s\S])*)"|'([^']*)'|\\([\s\S])/g
const QUOTED_SUBSTITUTION = /"[^"]*?\$\(([\s\S]*)"/
const REDIRECT = /^\d*[<>]/
const PREFIX = /^(?:\w+=.*|env|time|command|if|then|else|do|!|\{)$/s
const GIT_OPTIONS_WITH_VALUE = ['-C', '-c']
const PUSH_WITHOUT_UPDATE = ['--delete', '-d', '--dry-run', '-n', '--help', '-h']
const CREATE_WITHOUT_PR = ['--dry-run', '--web', '-w', '--help', '-h']
const SCREEN_FILE = /\.(?:[jt]sx|vue|svelte|astro|html?|css|s[ac]ss|less|mdx|css\.ts)$/
const TEST_FILE = /\.(?:test|spec)\./
const ACTION = 'claude-plugin-github-vrt@'
const DEFAULT_BRANCHES = ['origin/HEAD', 'origin/main', 'origin/master']

/** シェルのコマンド列を、heredoc の本文とコメントを除き、引用符を外した単語の並びに分ける。 */
function split_commands(source) {
  const commands = [[]]
  const nested = []
  for (const token of source.replace(HEREDOC, '$3').replace(LINE_CONTINUATION, ' ').match(TOKEN) ?? []) {
    if (token.startsWith('#')) continue
    const substitution = token.match(QUOTED_SUBSTITUTION)?.[1]
    if (substitution) nested.push(...split_commands(substitution))
    if (SEPARATOR.test(token)) commands.push([])
    else commands.at(-1).push(token.replace(QUOTE, (_, double, single, escaped) => double ?? single ?? escaped))
  }
  return [...commands.map((words) => words.slice(words.findIndex((word) => !PREFIX.test(word)))), ...nested]
}

function is_branch_update(args) {
  if (args.some((arg) => PUSH_WITHOUT_UPDATE.includes(arg))) return false
  const refs = args.filter((arg) => !arg.startsWith('-') && !REDIRECT.test(arg)).slice(1)
  return refs.length > 0 ? refs.some((ref) => !ref.startsWith(':')) : !args.includes('--tags')
}

function resolve_from(dir, next) {
  return path.resolve(dir, next.replace(/^~(?=\/|$)/, homedir()))
}

/** 1 つのコマンドを、移動・PR の作成・push のどれかとして読む。どれでもなければ null */
function read_command([name, ...args], dir) {
  if (name === 'cd') return { kind: 'move', dir: resolve_from(dir, args[0] ?? '~') }
  if (name === 'gh') {
    const [group, action, ...rest] = args.filter((arg, i) => arg !== '-R' && args[i - 1] !== '-R')
    const is_create = group === 'pr' && ['create', 'new'].includes(action)
    return is_create && !rest.some((arg) => CREATE_WITHOUT_PR.includes(arg)) ? { kind: 'create', dir } : null
  }
  if (name !== 'git') return null
  const at = args.findIndex((arg, i) => !arg.startsWith('-') && !GIT_OPTIONS_WITH_VALUE.includes(args[i - 1]))
  if (args[at] !== 'push' || !is_branch_update(args.slice(at + 1))) return null
  const target = args.slice(0, at).filter((_, i) => args[i - 1] === '-C').reduce(resolve_from, dir)
  return { kind: 'push', dir: target }
}

/** コマンドの中から、PR を作るか更新する操作と、それを実行したディレクトリを取り出す。 */
function find_publish(command, cwd) {
  const { found } = split_commands(command).reduce(
    (state, words) => {
      const read = read_command(words, state.dir)
      if (read?.kind === 'move') return { ...state, dir: read.dir }
      if (read) state.found.push(read)
      return state
    },
    { dir: cwd, found: [] },
  )
  return found.find(({ kind }) => kind === 'create') ?? found[0] ?? null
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
  const names = base ? git(root, 'diff', '--name-only', '-z', `${base}...HEAD`) : null
  return names === null ? null : names.split('\0')
}

function is_published_by_ci(root) {
  const workflows = path.join(root, '.github/workflows')
  return (
    existsSync(workflows) &&
    readdirSync(workflows, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.ya?ml$/.test(entry.name))
      .some(({ name }) => readFileSync(path.join(workflows, name), 'utf8').includes(ACTION))
  )
}

function needs_compare(dir) {
  const root = git(dir, 'rev-parse', '--show-toplevel')
  if (root === null) return true
  if (is_published_by_ci(root)) return false
  const files = changed_files(root)
  return files === null || files.some((name) => SCREEN_FILE.test(name) && !TEST_FILE.test(name))
}

function message({ kind, dir }, is_subagent) {
  const event = kind === 'create' ? 'PR を作った。' : 'push した。開いている PR があり、'
  const action = is_subagent
    ? '自分では実行せず、画面の比較がまだであることを最後の報告に含める'
    : 'github-vrt:compare スキルで変更前と変更後の画面を比べ、PR に載せる'
  return `github-vrt: ${JSON.stringify(dir)} で${event}画面の見た目が変わりうるなら${action}。変わらない変更なら何もしなくてよい。ユーザーが比較や投稿を断っていれば、それに従う。`
}

const input = JSON.parse(await text(process.stdin))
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
