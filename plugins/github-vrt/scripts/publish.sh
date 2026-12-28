#!/bin/bash
set -euo pipefail

: "${BASE_DIR:?}" "${HEAD_DIR:?}" "${BASE_SHA:?}" "${HEAD_SHA:?}" "${PR:?}"
: "${GH_TOKEN:?}" "${GH_REPO:?}" "${COMMENT_AUTHOR:?}"

fail() { echo "::error::$1"; exit 1; }

[[ "$PR" =~ ^[0-9]+$ ]] || fail 'pr は数字で指定する'
[[ "$BASE_SHA" =~ ^[0-9a-fA-F]{40}$ ]] || fail 'base-sha は 40 桁の 16 進で指定する'
[[ "$HEAD_SHA" =~ ^[0-9a-fA-F]{40}$ ]] || fail 'head-sha は 40 桁の 16 進で指定する'

MARKER='<!-- github-vrt -->'
PLACEHOLDER='%REPORT_URL%'
VRT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/dist/vrt.mjs"

current="$(gh pr view "$PR" --json headRefOid --jq .headRefOid)"
if [ "$current" != "$HEAD_SHA" ]; then
  echo '::notice::新しいコミットがあるので投稿しない'
  exit 0
fi

T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
node "$VRT" --base "$BASE_DIR" --head "$HEAD_DIR" --out "$T/vrt.html" --comment "$T/comment" \
  --title "PR #$PR の画面の変更（${BASE_SHA:0:7} → ${HEAD_SHA:0:7}）"

comments="$(gh api --paginate "repos/$GH_REPO/issues/$PR/comments?per_page=100")"
marked="$(jq -r --arg author "$COMMENT_AUTHOR" --arg marker "$MARKER" \
  '.[] | select(.user.login == $author and (.body // "" | startswith($marker))) | .id' <<<"$comments")"
target="$(head -n 1 <<<"$marked")"

images=("$T/comment"/*.png)
attach=()
if [ -e "${images[0]}" ]; then
  for image in "${images[@]}"; do attach+=(--attach "$image"); done
fi

if [ ${#attach[@]} -eq 0 ] && [ -z "$marked" ]; then
  echo '差分が無く、更新するコメントも無いので投稿しない'
  exit 0
fi

publish_report() {
  local output number
  if ! gh pr-artifact --help >/dev/null 2>&1; then
    gh extension install github/gh-pr-artifact --pin v0.5.1 >&2 || return 1
  fi
  output="$(gh pr-artifact publish "$PR" "$T/vrt.html#VRT" --commit "$HEAD_SHA")" || return 1
  number="$(awk -F '\t' '$1 == "created" || $1 == "updated" { print $2; exit }' <<<"$output")"
  [[ "$number" =~ ^[0-9]+$ ]] || return 1
  echo "${GITHUB_SERVER_URL:-https://github.com}/$GH_REPO/pull/$PR/artifacts/$number"
}

status=0
content="$(cat "$T/comment/comment.md")"
if [ ${#attach[@]} -gt 0 ]; then
  if url="$(publish_report)"; then
    content="${content/"$PLACEHOLDER"/$url}"
  else
    echo '::error::レポートを PR Artifacts に載せられなかった'
    content="$(grep -vF "$PLACEHOLDER" <<<"$content")"
    status=1
  fi
fi

body="$T/comment/body.md"
printf '%s\n%s\n\n<sub>比較したコミット: <code>%s</code> → <code>%s</code></sub>\n' \
  "$MARKER" "$content" "${BASE_SHA:0:7}" "${HEAD_SHA:0:7}" >"$body"

delete_comment() { gh api -X DELETE "repos/$GH_REPO/issues/comments/$1"; }
rewrite_target() { gh api -X PATCH "repos/$GH_REPO/issues/comments/$target" -F "body=@$1" --silent; }

if [ ${#attach[@]} -eq 0 ]; then
  rewrite_target "$body"
else
  posted=0
  output="$(gh pr comment "$PR" --body-file "$body" "${attach[@]}")" || posted=$?
  added="$(sed -n 's/.*#issuecomment-\([0-9][0-9]*\)$/\1/p' <<<"$output")"
  if [ "$posted" -ne 0 ]; then
    [ -z "$added" ] || delete_comment "$added"
    fail 'コメントを投稿できなかった'
  fi
  if [ -n "$target" ]; then
    [ -n "$added" ] || fail '投稿したコメントの番号を読み取れなかった'
    gh api "repos/$GH_REPO/issues/comments/$added" --jq .body >"$T/posted.md"
    rewrite_target "$T/posted.md"
    delete_comment "$added"
  fi
fi

for id in $(tail -n +2 <<<"$marked"); do delete_comment "$id"; done
exit "$status"
