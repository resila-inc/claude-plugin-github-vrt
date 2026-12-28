#!/bin/bash
set -u
DIR="$(cd "$(dirname "$0")/.." && pwd)"
[ -d "$DIR/node_modules" ] || { echo "先に npm ci --prefix $DIR を実行する"; exit 1; }
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
FAILED=0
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
  'api -X') [ "$3" != PATCH ] || cp "${6#body=@}" "$STUB/patched.md" ;;
  'api repos/owner/repo/issues/comments/99') sed 's|(\./|(https://assets.example/|g' "$STUB/body.md" ;;
  'extension install') touch "$STUB/installed" ;;
  'pr-artifact --help') [ -e "$STUB/installed" ] ;;
  'pr-artifact publish')
    [ -z "${STUB_ARTIFACT_FAIL:-}" ] || exit 1
    printf '%s\t%s\tVRT\tvrt.html\t\n' "${STUB_STATUS:-created}" "${STUB_NUMBER:-7}" ;;
  'pr comment')
    while [ $# -gt 0 ]; do
      case "$1" in
        --body-file) cp "$2" "$STUB/body.md"; dirname "$2" > "$STUB/bodydir" ;;
        --attach) [ -f "$2" ] && echo "$2" >> "$STUB/attached" ;;
      esac
      shift
    done
    [ "${STUB_COMMENT_FAIL:-}" != all ] || exit 1
    echo 'https://github.com/owner/repo/pull/5#issuecomment-99'
    [ -z "${STUB_COMMENT_FAIL:-}" ] ;;
  *) exit 1 ;;
esac
STUB
chmod +x "$T/bin/gh"

reset() {
  rm -rf "$T/stub"; mkdir "$T/stub"
  echo '[]' > "$T/stub/comments.json"
  : > "$T/stub/calls"
}
comment() { printf '{"id":%s,"user":{"login":"%s"},"body":"%s"}' "$1" "$2" "$3"; }
comments() { local IFS=,; echo "[$*]" > "$T/stub/comments.json"; }
publish() {
  env PATH="$T/bin:$PATH" TMPDIR="$T/tmp" STUB="$T/stub" STUB_HEAD="$HEAD_OID" \
    BASE_DIR="$T/b" HEAD_DIR="$T/changed" BASE_SHA=1111111111111111111111111111111111111111 \
    HEAD_SHA="$HEAD_OID" PR=5 GH_TOKEN=stub GH_REPO=owner/repo COMMENT_AUTHOR='github-actions[bot]' \
    GITHUB_SERVER_URL=https://github.com "$@" bash "$DIR/scripts/publish.sh" 2>&1
}
calls() { cat "$T/stub/calls"; }
writes() { grep -E '^(pr comment|api -X|pr-artifact publish|extension install)' "$T/stub/calls"; }
count() { writes | grep -c "^$1"; }
patched() { sed -n 's|^api -X PATCH repos/owner/repo/issues/comments/\([0-9]*\) .*|\1|p' "$T/stub/calls" | tr '\n' ' '; }
deleted() { sed -n 's|^api -X DELETE repos/owner/repo/issues/comments/||p' "$T/stub/calls" | tr '\n' ' '; }
body() { cat "$T/stub/body.md"; }

reset
OUT="$(publish)"; check '差分があれば 0 で終わる' "$?" 0
check '拡張を版を固定して入れる' "$(contains "$(calls)" 'extension install github/gh-pr-artifact --pin v0.5.1')" yes
check 'レポートを比べたコミットの VRT として載せる' \
  "$(grep -cE "^pr-artifact publish 5 .*/vrt.html#VRT --commit $HEAD_OID\$" "$T/stub/calls")" 1
check 'コメントが無ければ新しく作る' "$(count 'pr comment') [$(patched)] [$(deleted)]" '1 [] []'
check '本文は目印で始まる' "$(body | head -n 1)" "$MARK"
check '本文は比べたコミットで終わる' "$(body | tail -n 1)" \
  '<sub>比較したコミット: <code>1111111</code> → <code>2222222</code></sub>'
check 'レポートへのリンクを入れる' \
  "$(contains "$(body)" '](https://github.com/owner/repo/pull/5/artifacts/7)**')" yes
check '画像を、本文と同じディレクトリから 1 枚ずつ添付する' \
  "$(sed "s|^$(cat "$T/stub/bodydir")/||" "$T/stub/attached" | sort | tr '\n' ' ')" '01-after.png 01-before.png '
check '一時ディレクトリを残さない' "$(ls "$T/tmp")" ''

reset; touch "$T/stub/installed"; publish >/dev/null
check '拡張が使えれば入れ直さない' "$(count 'extension install')" 0

reset; publish STUB_STATUS=updated >/dev/null
check 'レポートを載せ直したときも、リンクを入れる' "$? $(contains "$(body)" '/pull/5/artifacts/7)**')" '0 yes'

reset
comments "$(comment 11 'github-actions[bot]' "$MARK old")" "$(comment 12 'github-actions[bot]' other)"
publish >/dev/null
check '目印のコメントだけを番号で書き換え、画像を上げるための投稿は消す' "$? [$(patched)] [$(deleted)]" '0 [11 ] [99 ]'
check '書き換えた本文は、上げた画像を指す' \
  "$(grep -c '(https://assets.example/01-before.png)' "$T/stub/patched.md") $(grep -c '(\./' "$T/stub/patched.md")" '1 0'
check '書き換えた後で消す' "$(writes | grep -E '^(pr comment|api -X)' | cut -d ' ' -f 1-3 | tr '\n' '/')" \
  'pr comment 5/api -X PATCH/api -X DELETE/'
check '最後のコメントを書き換える機能は使わない' "$(contains "$(calls)" --edit-last)" no

reset
comments "$(comment 11 'github-actions[bot]' "$MARK a")"
echo "[$(comment 12 'github-actions[bot]' "$MARK b")]" >> "$T/stub/comments.json"
publish >/dev/null
check '目印のコメントが複数ページにあれば、最初の 1 つだけを残す' "[$(patched)] [$(deleted)]" '[11 ] [99 12 ]'

reset; comments "$(comment 11 someone "$MARK theirs")"
publish >/dev/null
check '他人の目印付きコメントには触らない' "[$(patched)] [$(deleted)]" '[] []'

reset; comments "$(comment 11 'github-actions[bot]' "quote $MARK")"
publish >/dev/null
check '目印で始まらないコメントには触らない' "[$(patched)] [$(deleted)]" '[] []'

reset
publish HEAD_DIR="$T/same" >/dev/null
check '差分が 0 件でコメントが無ければ、何も書き込まずに 0 で終わる' "$? $(writes | wc -l | tr -d ' ')" '0 0'

reset; comments "$(comment 11 'github-actions[bot]' "$MARK old")"
publish HEAD_DIR="$T/same" >/dev/null
check '差分が 0 件でコメントがあれば、書き換える' "$? [$(patched)] $(count pr-artifact) $(count 'pr comment')" '0 [11 ] 0 0'
check '差分が 0 件の本文は「なし」にする' "$(contains "$(cat "$T/stub/patched.md")" '### 画面の変更: なし')" yes
check '差分が 0 件なら何も添付しない' "$([ -e "$T/stub/attached" ] && echo yes || echo no)" no

reset
OUT="$(publish STUB_HEAD=3333333333333333333333333333333333333333)"
check 'PR の HEAD が違えば、何も書き込まずに 0 で終わる' "$? $(writes | wc -l | tr -d ' ')" '0 0'
check '投稿しない理由を通知する' "$(contains "$OUT" '::notice::')" yes

for failure in STUB_ARTIFACT_FAIL=1 STUB_NUMBER=x; do
  reset
  OUT="$(publish "$failure")"
  check "レポートを載せられなければ 1 で終わる（${failure}）" "$?" 1
  check "レポートを載せられなくてもコメントは投稿する（${failure}）" "$(count 'pr comment')" 1
  check "リンクの行を除いて投稿する（${failure}）" \
    "$(body | grep -cE 'REPORT_URL|拡大・重ね合わせ')" 0
  check "エラーを示す（${failure}）" "$(contains "$OUT" '::error::')" yes
done

for case in 'all []' 'partial [99 ]'; do
  reset; comments "$(comment 11 'github-actions[bot]' "$MARK old")"
  publish STUB_COMMENT_FAIL="${case%% *}" >/dev/null
  check "投稿に失敗したら、前のコメントを残して 0 以外で終わる（${case%% *}）" \
    "$([ $? -ne 0 ] && echo yes) [$(patched)] [$(deleted)]" "yes [] ${case#* }"
done

for invalid in PR=5x BASE_SHA=abc HEAD_SHA=main BASE_DIR=; do
  reset
  publish "$invalid" >/dev/null
  check "入力が不正なら gh を呼ばずに失敗する（${invalid}）" "$([ $? -ne 0 ] && echo yes) [$(calls)]" 'yes []'
done
exit $FAILED
