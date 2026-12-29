# github-vrt

PR の変更前と変更後の画面を比べ、差分のある画面だけを GitHub PR Artifacts と PR コメントに載せる Claude Code プラグイン。

差分はスクリプトが検出し、Claude は要約だけを読む。画面の数が増えても、画像を読むためのトークンは増えない。人は 1 ページの中で、変更前と変更後を並べて見比べられる。左の一覧から見たい画面へ移動できる。重ね合わせと差分のみは、拡大しなくても画像ごとのスイッチで選べる。拡大すれば、変更前と変更後の切り替えもできる。

![比較レポートの画面。左に変わった画面の一覧、右に変更前と変更後が並ぶ。ダークテーマは 2 枚を並べ、ライトテーマは差分だけを色で示している](docs/images/report.png)

入力フォームの「選択してください」の文字色だけを変えたときのレポート。上は変更前と変更後を並べ、下は差分だけを表示している。

## インストール

```
/plugin marketplace add resila-inc/claude-plugin-github-vrt
/plugin install github-vrt@github-vrt
```

- Node.js 22 以上
- PR に載せるときは、GitHub CLI と `gh pr-artifact` 拡張（`gh extension install github/gh-pr-artifact`）
- PR Artifacts はプレビュー機能。見る人も、GitHub の Feature Preview で有効にする
- PR の Overview には、Artifact の名前とリンクだけが出る。中身は名前を押して開く

## 使い方

```
/github-vrt:compare 123
```

変更前と変更後を撮り、比べ、PR に載せて、結果を報告する。

呼ばなくても、Claude が `gh pr create` か `git push` を実行した後に、hook が比較を始めるよう Claude に知らせる。次のときは知らせない。

- 既定ブランチから、画面のファイル（`.tsx`・`.vue`・`.astro`・`.html`・`.css` など）が変わっていない
- 下の GitHub Actions を組み込んでいて、CI が載せる

**非公開のリポジトリでは、尋ねずに載せる。** 公開のリポジトリ、internal のリポジトリと、実在の人や顧客のデータが写りうるときは、載せる前に尋ねる。

載せるのは、`VRT` という名前の Artifact と、変更前と変更後の画像を並べた PR コメント。コメントは手元の GitHub CLI のアカウントで投稿し、投稿者ごとに 1 つを push のたびに差し替える。画像は対象のリポジトリの `refs/github-vrt/pr-<番号>` に置く（消し方と公開範囲は、下の GitHub Actions の節と同じ）。

自動で始めたくないリポジトリでは、`CLAUDE.md` に「github-vrt の比較は頼んだときだけ行う」と書く。

## 撮影コマンドを用意する

画面の起動方法・ダミーデータ・ログインはプロジェクトごとに違うので、撮影は含まない。無ければ Claude が一時のスクリプトで撮るが、毎回同じ条件で撮るには、対象のリポジトリの `package.json` に、次の形の `visual:capture` を用意する。

```
visual:capture --out <ディレクトリ> [--app-dir <アプリのディレクトリ>]
```

npm では `npm run visual:capture -- --out <ディレクトリ>` のように `run` と `--` を付ける。`--` が無いと、引数が npm に取られて撮影コマンドに届かない。

- `--app-dir` のアプリ（既定はそのリポジトリ）を起動し、`--out` の直下に `<画面名>--<幅の名前>.png` を保存する
- 同じコードを 2 回撮れば同じ画像になるよう、データ・時刻・アニメーションを固定する
- 1 画面でも撮れなければ、0 以外で終わる
- 本番や共有の環境につながず、実在の人のデータを写さない

## ブラウザで見る

`/github-vrt:compare` の結果は手元にも残り、ブラウザの一覧画面（比較の一覧とレポートを並べた画面）に自動で出る。URL やコマンドを打つ必要はない。一覧画面を開いたままにしておくと、どのリポジトリで動いている Claude の比較も、同じ一覧画面に新着として並ぶ。表示中の比較は勝手に切り替わらない。GitHub のリポジトリでは、PR・コードの差分・コミットへのリンクも出る。

- 一覧画面を配るのは、手元で動く小さなサーバー。この PC の中（`127.0.0.1` と `::1`）だけで待ち受ける。ポートは 47831 で、使用中なら 47835 までの空いている番号
- 自動で開いたブラウザだけが読める。アドレスと cookie はサーバーの起動ごとに作り直し、推測できない値にする。新着の通知などの操作は、本人だけが読み書きできる Unix ソケットだけで受ける
- 一覧画面が 1 つも開かれず、アクセスも無い状態が 30 分続くと、サーバーは終了する。次の比較でまた起動し、新しいタブで開く
- 閉じた後に見直すには、下の `runs/` の中にある各比較の `report.html` を直接開く
- 既定のブラウザで開く。環境変数 `GITHUB_VRT_BROWSER` に実行ファイルを指定すると、一覧画面へ移る HTML ファイルのパスを渡して実行する（引数は付けられない）。`CI` か `SSH_CONNECTION` が設定された環境では、ブラウザを開かず、開いている一覧画面に新着も出さない（`GITHUB_VRT_BROWSER` があるときは除く）
- snap 版のブラウザ（Ubuntu の既定の Firefox など）は、隠しディレクトリにある受け渡しのファイルを読めず、一覧画面が開かない。`GITHUB_VRT_STATE_DIR` に `~/github-vrt` のような隠しでない場所を指定する
- 画像・HTML と、比較の情報（見出し・リポジトリの名前と場所・ブランチ名・PR 番号・コミットの SHA）を `~/.local/state/github-vrt/runs/` に、本人だけが読める権限で残す。`XDG_STATE_HOME` があればその下の `github-vrt/runs/`、`GITHUB_VRT_STATE_DIR` があればその下の `runs/` に置く。同じ PR（PR が無ければ同じブランチ）は最新の 1 件、全体で 20 件まで。比較を消すには `runs/` を消す

## 比較だけを使う

同じ名前の PNG を 2 つのディレクトリに用意すれば、撮影の方法は問わない。

```
node plugins/github-vrt/dist/vrt.mjs --base 変更前 --head 変更後 --out vrt.html
```

- 色は少しでも違えば差分に数える（`--color-threshold` で、無視する色の差を 0〜1 で指定できる）。8px 以下の差分は、描画の揺らぎとして変更に数えない（`--min-diff-pixels` で変えられる）
- サイズの変化は、画素数にかかわらず変更に数える
- 直下の `.png` だけを比べる。サブディレクトリの画像や `.PNG` があれば失敗にする
- 対象のリポジトリの中で `--save --base-sha <SHA> --head-sha <SHA>` を足すと、結果を残せる。`--open` も足すと、上の「ブラウザで見る」の画面に出る。外で実行するときは `--repo-dir <対象のリポジトリ>` も付ける
- 標準出力の一覧は 20 件、HTML は 300 件まで。追加・削除を先に、変更は差分の大きい順に並べ、省略した件数を示す

## GitHub Actions で PR コメントに並べる

このリポジトリは composite action としても使える。2 組の PNG を渡すと、レポートを PR Artifacts に `VRT` の名前で載せ、変更前と変更後の画像を並べた PR コメントを 1 つだけ保つ。push のたびに最新の内容へ差し替える。撮影はしないので、上の `visual:capture` などで PNG を用意する。

```yaml
name: vrt
on:
  pull_request:
concurrency:
  group: vrt-${{ github.event.pull_request.number }}
  cancel-in-progress: true
permissions:
  contents: read
jobs:
  capture:
    runs-on: ubuntu-latest
    permissions:
      contents: read
    outputs:
      base-sha: ${{ steps.base.outputs.sha }}
    steps:
      - uses: actions/checkout@v7
        with:
          ref: ${{ github.event.pull_request.head.sha }}
          fetch-depth: 0
          persist-credentials: false
      - uses: actions/setup-node@v7
        with:
          node-version: 22
      - id: base
        env:
          BASE: ${{ github.event.pull_request.base.sha }}
        run: echo "sha=$(git merge-base "$BASE" HEAD)" >> "$GITHUB_OUTPUT"
      - env:
          BASE: ${{ steps.base.outputs.sha }}
        run: |
          git worktree add --detach "$RUNNER_TEMP/base" "$BASE"
          (cd "$RUNNER_TEMP/base" && npm ci)
          npm ci
          npm run visual:capture -- --out "$PWD/shots/head"
          npm run visual:capture -- --app-dir "$RUNNER_TEMP/base" --out "$PWD/shots/base"
      - uses: actions/upload-artifact@v7
        with:
          name: screens
          path: shots

  comment:
    needs: capture
    if: github.event.pull_request.head.repo.full_name == github.repository && github.actor != 'dependabot[bot]'
    runs-on: ubuntu-latest
    permissions:
      contents: write
      pull-requests: write
    steps:
      - uses: actions/setup-node@v7
        with:
          node-version: 22
      - uses: actions/download-artifact@v8
        with:
          name: screens
          path: shots
      - uses: resila-inc/claude-plugin-github-vrt@<コミットの SHA>
        with:
          base: shots/base
          head: shots/head
          base-sha: ${{ needs.capture.outputs.base-sha }}
          head-sha: ${{ github.event.pull_request.head.sha }}
          pr: ${{ github.event.pull_request.number }}
```

- 撮影する job は `contents: read` だけにし、投稿する job だけに `contents: write` と `pull-requests: write` を渡す。画像は upload-artifact と download-artifact で受け渡す。PR のコードを、書き込み権限のある job で動かさないため
- 同時に動く実行の制御は、action ではなく workflow の `concurrency` で行う
- fork と Dependabot の PR では、トークンで書き込めないので動かさない
- このリポジトリを非公開のまま使うときは、このリポジトリの Settings → Actions → General の Access で、使う側からの利用を許可する
- runner には、Node.js 22 以上と git・GitHub CLI が要る
- 変更前と変更後を別の runner で撮ると、見た目では分からない色の差が出ることがある。その場合は `color-threshold` に `0.02` のような小さい値を指定する
- `token` を既定から変えるときは、そのトークンで投稿したコメントの作者を `comment-author` に指定する（既定は `github-actions[bot]`）
- 差分が無くなったら、残っているコメントを「変更なし」に書き換える。コメントが無ければ何も投稿しない
- 変わった画像の「比較を開く」から、GitHub の画像比較（並べる・境目を動かす・重ねる）でその画像を開ける。差分の色付けはレポートで見る
- コメントに並べる画像は 10 枚分（幅違いも 1 枚と数える）まで。残りはレポートで見る
- 画像は、使う側のリポジトリの `refs/github-vrt/pr-<番号>` に置く。ブランチの一覧には出ない。変更前と変更後の 2 コミットだけで、push のたびに差し替えるので、履歴は積み上がらない
- 非公開のリポジトリでは、画像を見られるのはそのリポジトリを読める人だけ。通知メールの中では表示されない
- PR を閉じても、差分が無くなっても、最後の画像は残る。参照は `git push origin :refs/github-vrt/pr-<番号>` で消せる
- 参照を消した後や、新しい画像に差し替えた後も、前の画像はコミットの SHA を含む URL からしばらく見られることがある。見せてはいけない画像を載せたときは、GitHub のサポートに削除を依頼する。公開のリポジトリでは、URL を知る人なら誰でも見られる
- 差分が無くなっても、前に載せた `VRT` のレポートは消さない
- 画像を `gh pr comment --attach` で添付しないのは、GitHub が Actions のトークンでの添付を受け付けないため（[cli/cli#14309](https://github.com/cli/cli/issues/14309)）

## しないこと

- **CI での合否判定**: 差分があっても終了コードは 0。変更が意図どおりかは人が判断する
- **基準画像の保管**: 正解の画像は持たず、毎回、変更前と変更後を撮って比べる

## 開発

```
cd plugins/github-vrt
npm ci
npm run typecheck
npm run build   # dist の vrt.mjs と serve.mjs を作り直す。コミットに含める
npm test
npx playwright install chromium-headless-shell   # 初回だけ
npm run test:browser   # GitHub の制約を再現したブラウザでレポートを操作し、ローカルの一覧画面も操作する
```

利用者が `npm install` をしなくて済むよう、依存を含めた `dist/vrt.mjs` と `dist/serve.mjs` をコミットしている。ソースと食い違えば CI が落ちる。

## ライセンス

MIT。同梱しているライブラリのライセンスは `plugins/github-vrt/THIRD_PARTY_LICENSES.md` にある。
