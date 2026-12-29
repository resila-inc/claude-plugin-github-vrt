import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { chmod, lstat, mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { type Comparison, type CompareReport, differencesOf } from './compare.ts'
import { REPORT_FILE, type Run, RUN_FILE, runsDir, type SavedScreen } from './run.ts'

export type SaveRunInput = {
  report: CompareReport
  baselineDir: string
  currentDir: string
  reportFile: string
  title: string
  pullRequest?: number
  baseSha: string
  headSha: string
  repoDir: string
}

const KEPT_RUNS = 20
const STALE_AFTER_MS = 24 * 60 * 60 * 1000
const RUN_ID = /^\d{8}T\d{9}Z-[0-9a-f]{8}$/
const DIR_MODE = 0o700
const FILE_MODE = 0o600

/** 比較 1 回分を runsDir() に保存して古い分を消し、保存先の絶対パスを返す。 */
export async function saveRun(input: SaveRunInput) {
  const git = await readGit(input.repoDir)
  const savedAt = new Date().toISOString()
  const run: Run = {
    version: 1,
    id: `${savedAt.replace(/[-:.]/g, '')}-${randomBytes(4).toString('hex')}`,
    savedAt,
    title: input.title,
    ...git,
    pullRequest: input.pullRequest,
    baseSha: input.baseSha,
    headSha: input.headSha,
    screens: screensOf(input.report),
  }

  const root = resolve(runsDir())
  await mkdir(root, { recursive: true, mode: DIR_MODE })
  await chmod(root, DIR_MODE)
  const staging = join(root, `.tmp-${run.id}`)
  const destination = join(root, run.id)
  try {
    await writeRun(staging, run, input)
    await rename(staging, destination)
  } catch (error) {
    await rm(staging, { recursive: true, force: true })
    throw error
  }
  await prune(root, run)
  return destination
}

async function readGit(repoDir: string) {
  const git = async (...args: string[]) =>
    (
      await promisify(execFile)('git', ['-C', repoDir, ...args], { env: { ...process.env, LC_ALL: 'C' } })
    ).stdout.trim()
  const gitDir = await git('rev-parse', '--path-format=absolute', '--git-common-dir').catch((error: Error & { stderr?: string }) => {
    if (!error.stderr?.includes('not a git repository')) throw error
    throw new Error(
      `Git リポジトリではありません（${repoDir}）。--repo-dir で対象のリポジトリを指定してください。比較は成功しています`,
      { cause: error },
    )
  })
  const branch = await git('branch', '--show-current')
  const origin = await git('config', '--default', '', '--get', 'remote.origin.url')
  if (origin === '') return { repository: basename(dirname(gitDir)), identity: gitDir, gitDir, branch }
  const identity = locationOf(origin)
  return { repository: identity.split('/').filter(Boolean).slice(-2).join('/'), identity, gitDir, branch }
}

/** URL・scp 形式・パスの origin を、認証情報とポートを除いた「ホスト/パス」に揃える。 */
const locationOf = (origin: string) => {
  const url = origin.replace(/[?#].*$/, '').replace(/\/+$/, '').replace(/\.git$/, '')
  return url.includes('://')
    ? url.replace(/^[^:]+:\/\/(?:[^/]*@)?([^/:]*)(?::\d+)?/, '$1')
    : url.replace(/^(?:[^/]*@)?([^/:]+):\/?/, '$1/')
}

function screensOf(report: CompareReport): SavedScreen[] {
  const unchanged = report.comparisons.filter(({ status }) => status === 'unchanged')
  return [...differencesOf(report), ...unchanged].map((comparison: Comparison) => {
    const { key, status, diffRatio, diffRegions, baselineSize, currentSize, width, height } = comparison
    const diffSize = report.diffImages.has(key) ? { width, height } : undefined
    return { key, status, diffRatio, diffRegions, baselineSize, currentSize, diffSize }
  })
}

async function writeRun(directory: string, run: Run, input: SaveRunInput) {
  await mkdir(directory, { mode: DIR_MODE })
  const write = (name: string, data: string | Buffer) =>
    writeFile(join(directory, name), data, { mode: FILE_MODE })

  for (const [side, source] of [['base', input.baselineDir], ['head', input.currentDir]] as const) {
    await mkdir(join(directory, side), { mode: DIR_MODE })
    for (const name of (await readdir(source)).filter((file) => file.endsWith('.png'))) {
      await write(join(side, name), await readFile(join(source, name)))
    }
  }
  await mkdir(join(directory, 'diff'), { mode: DIR_MODE })
  for (const [key, image] of input.report.diffImages) {
    await write(join('diff', `${key}.png`), image)
  }
  await write(REPORT_FILE, await readFile(input.reportFile))
  await write(RUN_FILE, JSON.stringify(run, null, 2))
}

async function prune(root: string, saved: Run) {
  const directories = (await readdir(root, { withFileTypes: true })).filter(
    (entry) =>
      entry.isDirectory() && entry.name !== saved.id && RUN_ID.test(entry.name.replace(/^\.tmp-/, '')),
  )
  const entries = await Promise.all(
    directories.map(async ({ name }) => ({
      path: join(root, name),
      run: name.startsWith('.tmp-') ? undefined : await readRun(join(root, name)),
    })),
  )
  const readable = entries.flatMap(({ path, run }) => (run ? [{ path, run }] : []))
  const isSuperseded = (run: StoredRun) =>
    run.id < saved.id &&
    run.identity === saved.identity &&
    run.pullRequest === saved.pullRequest &&
    (saved.pullRequest !== undefined || (saved.branch !== '' && run.branch === saved.branch))

  const superseded = readable.filter(({ run }) => isSuperseded(run))
  const overflow = readable
    .filter(({ run }) => !isSuperseded(run))
    .sort((a, b) => b.run.savedAt.localeCompare(a.run.savedAt))
    .slice(KEPT_RUNS - 1)
  const unreadable = await Promise.all(
    entries.filter(({ run }) => !run).map(async ({ path }) => ({ path, stale: await isStale(path) })),
  )

  await Promise.all(
    [...superseded, ...overflow, ...unreadable.filter(({ stale }) => stale)].map(({ path }) =>
      rm(path, { recursive: true, force: true }),
    ),
  )
}

type StoredRun = Pick<Run, 'id' | 'identity' | 'branch' | 'pullRequest' | 'savedAt'>

const isStoredRun = (value: unknown): value is StoredRun => {
  if (typeof value !== 'object' || value === null) return false
  const { id, identity, branch, savedAt } = value as Record<string, unknown>
  return [id, identity, branch, savedAt].every((field) => typeof field === 'string')
}

async function readRun(directory: string) {
  try {
    const value: unknown = JSON.parse(await readFile(join(directory, RUN_FILE), 'utf8'))
    return isStoredRun(value) ? value : undefined
  } catch {
    return undefined
  }
}

/** 並行する保存が rename や削除を済ませて無くなったものは、古くないとみなす。 */
async function isStale(path: string) {
  try {
    return Date.now() - (await lstat(path)).mtimeMs > STALE_AFTER_MS
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}
