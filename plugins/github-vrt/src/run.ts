import { homedir } from 'node:os'
import { join } from 'node:path'
import type { ComparisonStatus, Size } from './compare.ts'

/** 保存した比較に含まれる 1 画面。diffRegions は、差分のまとまりが始まる縦位置（px）。 */
export type SavedScreen = {
  key: string
  status: ComparisonStatus
  diffRatio: number
  diffRegions: number[]
  baselineSize?: Size
  currentSize?: Size
  diffSize?: Size
}

/**
 * 保存した 1 回の比較。runs/<id>/run.json の中身。
 * repository は表示用の名前、identity は同じリポジトリかを照合する値（認証情報を除いた origin か gitDir）。
 */
export type Run = {
  version: 1
  id: string
  savedAt: string
  title: string
  repository: string
  identity: string
  gitDir: string
  branch: string
  pullRequest?: number
  baseSha: string
  headSha: string
  screens: SavedScreen[]
}

/** 保存した比較の id（ディレクトリ名）の形式。 */
export const RUN_ID = /^\d{8}T\d{9}Z-[0-9a-f]{8}$/
export const RUN_FILE = 'run.json'
export const REPORT_FILE = 'report.html'

/** 状態を置くディレクトリ。環境変数 GITHUB_VRT_STATE_DIR、XDG_STATE_HOME、~/.local/state の順に決める。 */
export const stateDir = (env: NodeJS.ProcessEnv = process.env) =>
  env.GITHUB_VRT_STATE_DIR || join(env.XDG_STATE_HOME || join(homedir(), '.local', 'state'), 'github-vrt')

/** 比較の保存先。 */
export const runsDir = (env: NodeJS.ProcessEnv = process.env) => join(stateDir(env), 'runs')
