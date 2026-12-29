import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { RUN_FILE, runsDir, type Run, type SavedScreen } from './run.ts'
import type { Size } from './compare.ts'

/** 保存先の 1 ディレクトリ。読めないものは理由を持つ。 */
export type RunEntry = { dir: string; run: Run } | { dir: string; error: string }

const STATUSES: readonly unknown[] = ['unchanged', 'changed', 'added', 'removed']
const SHA = /^[0-9a-f]{7,40}$/i

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isSize = (value: unknown): value is Size | undefined =>
  value === undefined ||
  (isRecord(value) && [value.width, value.height].every((length) => Number.isInteger(length) && Number(length) > 0))

const isScreen = (value: unknown): value is SavedScreen =>
  isRecord(value) &&
  typeof value.key === 'string' &&
  STATUSES.includes(value.status) &&
  typeof value.diffRatio === 'number' &&
  Array.isArray(value.diffRegions) &&
  value.diffRegions.every((region) => typeof region === 'number') &&
  [value.baselineSize, value.currentSize, value.diffSize].every(isSize)

const problemOf = (value: unknown) => {
  if (!isRecord(value) || value.version !== 1) return 'version が 1 ではありません'
  const strings = ['id', 'savedAt', 'title', 'repository', 'gitDir', 'branch', 'baseSha', 'headSha']
  const wrong = strings.find((name) => typeof value[name] !== 'string')
  if (wrong) return `${wrong} の型が違います`
  if (value.pullRequest !== undefined && typeof value.pullRequest !== 'number') return 'pullRequest の型が違います'
  if (!Array.isArray(value.screens) || !value.screens.every(isScreen)) return 'screens の型が違います'
  if (value.screens.some(({ key }) => /[/\\]/.test(key))) return 'key にパスの区切りがあります'
  if (![value.baseSha, value.headSha].every((sha) => SHA.test(String(sha)))) return 'SHA が 16 進ではありません'
  return undefined
}

const readEntry = (dir: string): RunEntry => {
  try {
    const value: unknown = JSON.parse(readFileSync(join(dir, RUN_FILE), 'utf8'))
    const error = problemOf(value)
    return error ? { dir, error } : { dir, run: value as Run }
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === 'ENOENT'
    return { dir, error: `${RUN_FILE} ${missing ? 'がありません' : 'を読めません'}` }
  }
}

const directoriesIn = (root: string) => {
  try {
    return readdirSync(root, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
      .map((entry) => join(root, entry.name))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

const savedAtOf = (entry: RunEntry) => ('run' in entry ? entry.run.savedAt : '')

/** 保存した比較を新しい順に読む。読めないものは最後に並べる。 */
export const listRuns = (): RunEntry[] =>
  directoriesIn(runsDir())
    .map(readEntry)
    .sort((a, b) => Number('error' in a) - Number('error' in b) || savedAtOf(b).localeCompare(savedAtOf(a)))

const git = (...args: string[]) => {
  const { status, stdout } = spawnSync('git', args, { encoding: 'utf8' })
  return status === 0 ? stdout.trim() : undefined
}

/** 最初に選ぶ比較の位置。今いるリポジトリとブランチ、次にリポジトリが一致する最新を選ぶ。 */
export const initialIndex = (entries: RunEntry[]) => {
  const gitDir = git('rev-parse', '--path-format=absolute', '--git-common-dir')
  if (!gitDir) return 0
  const branch = git('branch', '--show-current')
  const sameRepository = (entry: RunEntry) => 'run' in entry && entry.run.gitDir === gitDir
  const sameBranch = entries.findIndex((entry) => sameRepository(entry) && 'run' in entry && entry.run.branch === branch)
  return sameBranch >= 0 ? sameBranch : Math.max(0, entries.findIndex(sameRepository))
}
