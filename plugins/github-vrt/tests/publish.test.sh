#!/bin/bash
set -u
DIR="$(cd "$(dirname "$0")/.." && pwd)"
[ -d "$DIR/node_modules" ] || { echo "先に npm ci --prefix $DIR を実行する"; exit 1; }
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
FAILED=0
REMOTE="$T/server/owner/repo.git"
HEAD_OID=2222222222222222222222222222222222222222
MARK='<!-- github-vrt -->'

check() {
  if [ "$2" = "$3" ]; then echo "ok   $1"; return; fi
  echo "FAIL $1: expected [$3] got [$2]"; FAILED=1
}
contains() { case "$1" in *"$2"*) echo yes ;; *) echo no ;; esac; }
image() {
  NODE_PATH="$DIR/node_modules" node -e '
    const { PNG } = require("pngjs")
    const [file, black] = process.argv.slice(1)
    const png = new PNG({ width: 10, height: 10 })
    png.data.fill(255)
    for (const i of Array(+black).keys()) png.data.set([0, 0, 0], i * 4)
    require("fs").writeFileSync(file, PNG.sync.write(png))' "$1" "${2:-0}"
}

mkdir -p "$T/bin" "$T/tmp" "$T/b" "$T/changed" "$T/same"
image "$T/b/top.png"; image "$T/changed/top.png" 50; image "$T/same/top.png"

cat > "$T/bin/gh" <<'STUB'
#!/bin/bash
echo "$*" >> "$STUB/calls"
case "$1 $2" in
  'pr view') echo "$STUB_HEAD" ;;
  'api --paginate') cat "$STUB/comments.json" ;;
  'api -X')
    [ "$3" != "${STUB_COMMENT_FAIL:-}" ] || exit 1
    [ "$3" = DELETE ] || cp "${6#body=@}" "$STUB/body.md" ;;
  'extension install') touch "$STUB/installed" ;;
  'pr-artifact --help') [ -e "$STUB/installed" ] ;;
  'pr-artifact publish')
    [ -z "${STUB_ARTIFACT_FAIL:-}" ] || exit 1
    printf '%s\t%s\tVRT\tvrt.html\t\n' "${STUB_STATUS:-created}" "${STUB_NUMBER:-7}" ;;
  *) exit 1 ;;
esac
STUB
chmod +x "$T/bin/gh"

reset() {
  rm -rf "$T/stub" "$T/server"; mkdir "$T/stub"
  git init -q --bare "$REMOTE"
  echo '[]' > "$T/stub/comments.json"
  : > "$T/stub/calls"
}
comment() { printf '{"id":%s,"user":{"login":"%s"},"body":"%s"}' "$1" "$2" "$3"; }
comments() { local IFS=,; echo "[$*]" > "$T/stub/comments.json"; }
publish() {
  env PATH="$T/bin:$PATH" TMPDIR="$T/tmp" STUB="$T/stub" STUB_HEAD="$HEAD_OID" \
    BASE_DIR="$T/b" HEAD_DIR="$T/changed" BASE_SHA=1111111111111111111111111111111111111111 \
    HEAD_SHA="$HEAD_OID" PR=5 GH_TOKEN=stub GH_REPO=owner/repo COMMENT_AUTHOR='github-actions[bot]' \
    GITHUB_SERVER_URL="$T/server" "$@" bash "$DIR/scripts/publish.sh" 2>&1
}
calls() { cat "$T/stub/calls"; }
writes() { grep -E '^(api -X|pr-artifact publish|extension install)' "$T/stub/calls"; }
count() { writes | grep -c "^$1"; }
patched() { sed -n 's|^api -X PATCH repos/owner/repo/issues/comments/\([0-9]*\) .*|\1|p' "$T/stub/calls" | tr '\n' ' '; }
deleted() { sed -n 's|^api -X DELETE repos/owner/repo/issues/comments/||p' "$T/stub/calls" | tr '\n' ' '; }
posted() { grep -c '^api -X POST repos/owner/repo/issues/5/comments ' "$T/stub/calls"; }
body() { cat "$T/stub/body.md"; }
stored() { git -C "$REMOTE" rev-parse -q --verify "refs/github-vrt/pr-5${1:-}"; }

reset
OUT="$(publish)"; check '差分があれば 0 で終わる' "$?" 0
check '拡張を版を固定して入れる' "$(contains "$(calls)" 'extension install github/gh-pr-artifact --pin v0.5.1')" yes
check 'レポートを比べたコミットの VRT として載せる' \
  "$(grep -cE "^pr-artifact publish 5 .*/vrt.html#VRT --commit $HEAD_OID\$" "$T/stub/calls")" 1
check 'コメントが無ければ新しく作る' "$(posted) [$(patched)] [$(deleted)]" '1 [] []'
check '本文は目印で始まる' "$(body | head -n 1)" "$MARK"
check '本文は比べたコミットで終わる' "$(body | tail -n 1)" \
  '<sub>比較したコミット: <code>1111111</code> → <code>2222222</code></sub>'
check 'レポートへのリンクを入れる' \
  "$(contains "$(body)" "]($T/server/owner/repo/pull/5/artifacts/7)**")" yes
same_image() { git -C "$REMOTE" show "refs/github-vrt/pr-5$1:01.png" | cmp -s - "$2" && echo yes; }
check '画像を PR 専用の参照に、変更前・変更後の順の 2 コミットで置く' \
  "$(same_image '~1' "$T/b/top.png") $(same_image '' "$T/changed/top.png") $(git -C "$REMOTE" rev-list --count refs/github-vrt/pr-5)" 'yes yes 2'
check 'ブランチを作らない' "$(git -C "$REMOTE" for-each-ref refs/heads)" ''
check '本文は、置いたコミットの画像を指す' \
  "$(contains "$(body)" "![変更前]($T/server/owner/repo/raw/$(stored '~1')/01.png)") $(contains "$(body)" "![変更後]($T/server/owner/repo/raw/$(stored)/01.png)") $(body | grep -c '(\./')" 'yes yes 0'
check '比較を開くリンクは、変更後のコミットのその画像の差分を指す' \
  "$(contains "$(body)" "<a href=\"$T/server/owner/repo/commit/$(stored)#diff-$(printf 01.png | shasum -a 256 | cut -d ' ' -f 1)\">比較を開く</a>")" yes
check 'コミットの作者は github-actions[bot]' \
  "$(git -C "$REMOTE" log -1 --format=%an refs/github-vrt/pr-5)" 'github-actions[bot]'
check '一時ディレクトリを残さない' "$(ls "$T/tmp")" ''

reset; touch "$T/stub/installed"; publish >/dev/null
check '拡張が使えれば入れ直さない' "$(count 'extension install')" 0

reset; publish STUB_STATUS=updated >/dev/null
check 'レポートを載せ直したときも、リンクを入れる' "$? $(contains "$(body)" '/pull/5/artifacts/7)**')" '0 yes'

reset
comments "$(comment 11 'github-actions[bot]' "$MARK old")" "$(comment 12 'github-actions[bot]' other)"
publish >/dev/null
check '目印のコメントだけを番号で書き換え、新しく投稿しない' "$? [$(patched)] [$(deleted)] $(posted)" '0 [11 ] [] 0'
FIRST="$(stored)"
publish HEAD_SHA="$HEAD_OID" BASE_DIR="$T/changed" HEAD_DIR="$T/b" >/dev/null
check '2 回目は前の画像を置き換え、本文も新しい画像を指す' \
  "$([ "$(stored)" != "$FIRST" ] && echo yes) $(git -C "$REMOTE" rev-list --count refs/github-vrt/pr-5) $(contains "$(body)" "/raw/$(stored)/")" 'yes 2 yes'
check '最後のコメントを書き換える機能は使わない' "$(contains "$(calls)" --edit-last)" no

reset
comments "$(comment 11 'github-actions[bot]' "$MARK a")"
echo "[$(comment 12 'github-actions[bot]' "$MARK b")]" >> "$T/stub/comments.json"
publish >/dev/null
check '目印のコメントが複数ページにあれば、最初の 1 つだけを残す' "[$(patched)] [$(deleted)]" '[11 ] [12 ]'

reset; comments "$(comment 11 someone "$MARK theirs")"
publish >/dev/null
check '他人の目印付きコメントには触らない' "[$(patched)] [$(deleted)]" '[] []'

reset; comments "$(comment 11 'github-actions[bot]' "quote $MARK")"
publish >/dev/null
check '目印で始まらないコメントには触らない' "[$(patched)] [$(deleted)]" '[] []'

reset
publish HEAD_DIR="$T/same" >/dev/null
check '差分が 0 件でコメントが無ければ、何も書き込まずに 0 で終わる' "$? $(writes | wc -l | tr -d ' ') [$(stored)]" '0 0 []'

reset; comments "$(comment 11 'github-actions[bot]' "$MARK old")"
publish HEAD_DIR="$T/same" >/dev/null
check '差分が 0 件でコメントがあれば、書き換える' "$? [$(patched)] $(count pr-artifact) $(posted)" '0 [11 ] 0 0'
check '差分が 0 件の本文は「なし」にする' "$(contains "$(body)" '### 画面の変更: なし')" yes
check '差分が 0 件なら画像を置かない' "$(stored)" ''

reset
OUT="$(publish STUB_HEAD=3333333333333333333333333333333333333333)"
check 'PR の HEAD が違えば、何も書き込まずに 0 で終わる' "$? $(writes | wc -l | tr -d ' ')" '0 0'
check '投稿しない理由を通知する' "$(contains "$OUT" '::notice::')" yes

for failure in STUB_ARTIFACT_FAIL=1 STUB_NUMBER=x; do
  reset
  OUT="$(publish "$failure")"
  check "レポートを載せられなければ 1 で終わる（${failure}）" "$?" 1
  check "レポートを載せられなくてもコメントは投稿する（${failure}）" "$(posted)" 1
  check "リンクの行を除いて投稿する（${failure}）" \
    "$(body | grep -cE 'REPORT_URL|拡大・重ね合わせ')" 0
  check "エラーを示す（${failure}）" "$(contains "$OUT" '::error::')" yes
done

reset; rm -rf "$REMOTE"; comments "$(comment 11 'github-actions[bot]' "$MARK old")"
OUT="$(publish)"
check '画像を置けなければ、前のコメントを残して 0 以外で終わる' "$([ $? -ne 0 ] && echo yes) $(writes | wc -l | tr -d ' ')" 'yes 0'
check '画像を置けなかったことを示す' "$(contains "$OUT" '::error::画像を')" yes

reset; comments "$(comment 11 'github-actions[bot]' "$MARK a")" "$(comment 12 'github-actions[bot]' "$MARK b")"
publish STUB_COMMENT_FAIL=PATCH >/dev/null
check 'コメントを書き換えられなければ、ほかのコメントを消さずに 0 以外で終わる' "$([ $? -ne 0 ] && echo yes) [$(deleted)]" 'yes []'

reset
publish COLOR_THRESHOLD=1 >/dev/null
check '色のしきい値を比較に渡す' "$? $(writes | wc -l | tr -d ' ')" '0 0'
mkdir -p "$T/one"; cp "$T/b/top.png" "$T/one/"; image "$T/one/new.png" 9
reset; publish HEAD_DIR="$T/one" >/dev/null
check '追加だけなら、比較を開くリンクを出さずに変更後の画像を置く' \
  "$? $(body | grep -c '比較を開く') $(contains "$(body)" "/raw/$(stored)/01.png)") $(git -C "$REMOTE" ls-tree --name-only "$(stored '~1')")" '0 0 yes '

reset; publish BASE_DIR="$T/one" HEAD_DIR="$T/b" >/dev/null
check '削除だけなら、変更前の画像を変更前のコミットから見せる' \
  "$? $(body | grep -c '比較を開く') $(contains "$(body)" "/raw/$(stored '~1')/01.png)") $(git -C "$REMOTE" ls-tree --name-only "$(stored)")" '0 0 yes '

reset; publish MIN_DIFF_PIXELS=50 >/dev/null
check '無視する画素数を比較に渡す' "$? $(writes | wc -l | tr -d ' ')" '0 0'

mkdir -p "$T/hooks"; printf '#!/bin/bash\nexit 1\n' | tee "$T/hooks/pre-commit" > "$T/hooks/pre-push"
chmod +x "$T/hooks/pre-commit" "$T/hooks/pre-push"
echo '*.png' > "$T/ignore"
printf '[core]\nhooksPath = %s\nexcludesFile = %s\n[commit]\ngpgSign = true\n[gpg]\nprogram = false\n' "$T/hooks" "$T/ignore" > "$T/gitconfig"
reset; publish GH_TOKEN= GIT_CONFIG_GLOBAL="$T/gitconfig" COMMENT_AUTHOR=someone >/dev/null
check '手元のログインで動き、利用者の git の hook・署名・除外の設定に左右されない' "$? $(posted) $(same_image '' "$T/changed/top.png")" '0 1 yes'

reset; publish COLOR_THRESHOLD=x >/dev/null
check '色のしきい値が不正なら、何も書き込まずに失敗する' "$([ $? -ne 0 ] && echo yes) $(writes | wc -l | tr -d ' ')" 'yes 0'

for invalid in PR=5x BASE_SHA=abc HEAD_SHA=main BASE_DIR=; do
  reset
  publish "$invalid" >/dev/null
  check "入力が不正なら gh を呼ばずに失敗する（${invalid}）" "$([ $? -ne 0 ] && echo yes) [$(calls)]" 'yes []'
done
exit $FAILED
