#!/bin/bash
set -euo pipefail

: "${BASE_DIR:?}" "${HEAD_DIR:?}" "${BASE_SHA:?}" "${HEAD_SHA:?}" "${PR:?}"
: "${GH_REPO:?}" "${COMMENT_AUTHOR:?}"

fail() { echo "::error::$1"; exit 1; }

[[ "$PR" =~ ^[0-9]+$ ]] || fail 'pr は数字で指定する'
[[ "$BASE_SHA" =~ ^[0-9a-fA-F]{40}$ ]] || fail 'base-sha は 40 桁の 16 進で指定する'
[[ "$HEAD_SHA" =~ ^[0-9a-fA-F]{40}$ ]] || fail 'head-sha は 40 桁の 16 進で指定する'

MARKER='<!-- github-vrt -->'
PLACEHOLDER='%REPORT_URL%'
SERVER="${GITHUB_SERVER_URL:-https://github.com}"
IMAGE_REF="refs/github-vrt/pr-$PR"
VRT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/dist/vrt.mjs"

current="$(gh pr view "$PR" --json headRefOid --jq .headRefOid)"
if [ "$current" != "$HEAD_SHA" ]; then
  echo '::notice::新しいコミットがあるので投稿しない'
  exit 0
fi

T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT
node "$VRT" --base "$BASE_DIR" --head "$HEAD_DIR" --out "$T/vrt.html" --comment "$T/comment" \
  --color-threshold "${COLOR_THRESHOLD:-0}" ${MIN_DIFF_PIXELS:+--min-diff-pixels "$MIN_DIFF_PIXELS"} \
  --title "PR #$PR の画面の変更（${BASE_SHA:0:7} → ${HEAD_SHA:0:7}）"

comments="$(gh api --paginate "repos/$GH_REPO/issues/$PR/comments?per_page=100")"
marked="$(jq -r --arg author "$COMMENT_AUTHOR" --arg marker "$MARKER" \
  '.[] | select(.user.login == $author and (.body // "" | startswith($marker))) | .id' <<<"$comments")"
target="$(head -n 1 <<<"$marked")"

has_images=no
[ -z "$(find "$T/comment" -name '*.png' -print -quit)" ] || has_images=yes

if [ "$has_images" = no ] && [ -z "$marked" ]; then
  echo '差分が無く、更新するコメントも無いので投稿しない'
  exit 0
fi

IMAGES="$T/images"

image_git() { git -C "$IMAGES" -c core.hooksPath=/dev/null -c commit.gpgSign=false "$@"; }

commit_side() {
  find "$IMAGES" -maxdepth 1 -name '*.png' -delete && cp -R "$T/comment/$1/." "$IMAGES" &&
    image_git add -Af &&
    image_git -c user.name='github-actions[bot]' \
      -c user.email='41898282+github-actions[bot]@users.noreply.github.com' \
      commit -q --allow-empty -m "$2"
}

store_images() {
  git init -q "$IMAGES" &&
    commit_side before "PR #$PR の変更前 ($BASE_SHA)" &&
    commit_side after "PR #$PR の変更後 ($HEAD_SHA)" &&
    image_git -c credential.helper= -c credential.helper='!gh auth git-credential' \
      push -q --force "$SERVER/$GH_REPO.git" "HEAD:$IMAGE_REF"
}

publish_report() {
  local output number
  if ! gh pr-artifact --help >/dev/null 2>&1; then
    gh extension install github/gh-pr-artifact --pin v0.5.1 >&2 || return 1
  fi
  output="$(gh pr-artifact publish "$PR" "$T/vrt.html#VRT" --commit "$HEAD_SHA")" || return 1
  number="$(awk -F '\t' '$1 == "created" || $1 == "updated" { print $2; exit }' <<<"$output")"
  [[ "$number" =~ ^[0-9]+$ ]] || return 1
  echo "$SERVER/$GH_REPO/pull/$PR/artifacts/$number"
}

status=0
content="$(cat "$T/comment/comment.md")"
if [ "$has_images" = yes ]; then
  store_images || fail '画像をリポジトリに置けなかった'
  before="$(git -C "$IMAGES" rev-parse HEAD~1)"
  after="$(git -C "$IMAGES" rev-parse HEAD)"
  content="${content//](.\/before\//]($SERVER/$GH_REPO/raw/$before/}"
  content="${content//](.\/after\//]($SERVER/$GH_REPO/raw/$after/}"
  content="${content//%COMPARE_URL%/$SERVER/$GH_REPO/commit/$after}"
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

if [ -n "$target" ]; then
  gh api -X PATCH "repos/$GH_REPO/issues/comments/$target" -F "body=@$body" --jq .html_url
else
  gh api -X POST "repos/$GH_REPO/issues/$PR/comments" -F "body=@$body" --jq .html_url
fi

for id in $(tail -n +2 <<<"$marked"); do delete_comment "$id"; done
exit "$status"
