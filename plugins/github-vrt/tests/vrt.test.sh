#!/bin/bash
set -u
DIR="$(cd "$(dirname "$0")/.." && pwd)"
[ -d "$DIR/node_modules" ] || { echo "先に npm ci --prefix $DIR を実行する"; exit 1; }
T="$(mktemp -d)"
SCRIPT="$T/vrt.mjs"
cp "$DIR/dist/vrt.mjs" "$SCRIPT"
trap 'rm -rf "$T"' EXIT
FAILED=0
NAME='<img src=x onerror=a>"<'

check() {
  if [ "$2" = "$3" ]; then echo "ok   $1"; return; fi
  echo "FAIL $1: expected [$3] got [$2]"; FAILED=1
}
contains() { case "$1" in *"$2"*) echo yes ;; *) echo no ;; esac; }
image() {
  NODE_PATH="$DIR/node_modules" node -e '
    const { PNG } = require("pngjs")
    const [file, width, height, black, fill] = process.argv.slice(1)
    const png = new PNG({ width: +width, height: +height })
    for (const i of Array(width * height).keys()) png.data.set(JSON.parse(fill), i * 4)
    for (const i of Array(+black).keys()) png.data.set([0, 0, 0], i * 4)
    require("fs").writeFileSync(file, PNG.sync.write(png))' "$1" "$2" "$3" "${4:-0}" "${5:-[255,255,255,255]}"
}
compare() { node "$SCRIPT" --base "$1" --head "$2" --out "$T/out/report.html" "${@:3}" 2>&1; }

mkdir -p "$T/b" "$T/h" "$T/empty"
image "$T/b/same.png" 100 100;    image "$T/h/same.png" 100 100
image "$T/b/noise.png" 100 100;   image "$T/h/noise.png" 100 100 8
image "$T/b/changed.png" 100 100; image "$T/h/changed.png" 100 100 100
image "$T/b/taller.png" 100 100;  image "$T/h/taller.png" 100 150
image "$T/b/gone.png" 10 10
image "$T/h/new.png" 10 10

OUT="$(compare "$T/b" "$T/h" --title '<b>見出し</b>')"
check '差分があっても 0 で終わる' "$?" 0
check '画面の数を状態ごとに数える' "$(contains "$OUT" '6 画面中 変更 2・追加 1・削除 1・一致 2')" yes
check '割合と画素数を示す' "$(contains "$OUT" '変更 changed 1.00% (100px)')" yes
check 'サイズの変化を示す' "$(contains "$OUT" '変更 taller 33.33% (5000px) サイズ変化あり')" yes
check '8px 以下の差分は変更に数えない' "$(contains "$OUT" 'noise')" no
HTML="$(cat "$T/out/report.html")"
check '差分のある画面だけを、スクリプト無しで見える HTML に書き出す' "$(node -e '
  const html = require("fs").readFileSync(process.argv[1], "utf8")
  const parts = html.split("<main")[1].split("</main>")[0].split("<div class=\"variant\"").slice(1)
  console.log(parts.map((part) => {
    const layers = [...part.matchAll(/data-layer="(\w+)"[^>]*src="data:image\/png/g)].map((m) => m[1])
    return part.match(/data-key="([^"]*)"/)[1] + ":" + layers.join("+")
  }).sort().join(" "))' "$T/out/report.html")" 'changed:base+head+diff gone:base new:head taller:base+head+diff'
check '一覧の行き先が、すべて画像と対応し、サムネイルを持つ' "$(node -e '
  const html = require("fs").readFileSync(process.argv[1], "utf8")
  const [before, main] = html.split("<main")
  const jumps = [...before.matchAll(/data-jump="([^"]+)"><i><img [^>]*src="data:image\/png/g)].map((m) => m[1])
  const ids = [...main.matchAll(/class="variant" id="([^"]+)"/g)].map((m) => m[1])
  console.log(jumps.join() === ids.join() && jumps.length === 4 ? "yes" : "no")' "$T/out/report.html")" yes
check '変わらなかった画面の名前を示す' "$(node -e '
  const html = require("fs").readFileSync(process.argv[1], "utf8")
  console.log([...html.split("class=\"unchanged\"")[1].matchAll(/<li>([^<]+)/g)].map((m) => m[1]).join(" "))' "$T/out/report.html")" 'noise same'
check '外部のファイルを参照しない' "$(grep -cE '(src|href)="?(https?:|images/)' "$T/out/report.html")" 0
check '見出しをエスケープする' "$(contains "$HTML" '<h1 id="title">&lt;b&gt;見出し&lt;/b&gt;</h1>')" yes
check '<title> もエスケープする' "$(contains "$HTML" '<title>&lt;b&gt;見出し&lt;/b&gt;</title>')" yes
check '下限を 0 にすると揺らぎも変更に数える' "$(contains "$(compare "$T/b" "$T/h" --min-diff-pixels 0)" '変更 noise')" yes

compare "$T/b" "$T/empty" >/dev/null; check '撮影結果が 1 枚も無ければ失敗にする' "$?" 1
compare "$T/none" "$T/h" >/dev/null; check '比較元が無ければ失敗にする' "$?" 1
echo broken > "$T/h/same.png"
OUT="$(compare "$T/b" "$T/h")"; check '壊れた画像は失敗にする' "$?" 1
check '読めなかった画像の場所を示す' "$(contains "$OUT" "$T/h/same.png")" yes
remains() { [ -e "$T/out/report.html" ] && echo yes || echo no; }
check '壊れた画像で失敗したら前回のレポートを残さない' "$(remains)" no
echo old > "$T/out/report.html"; compare "$T/b" "$T/none" >/dev/null
check '比較先が無くて失敗したら前回のレポートを残さない' "$(remains)" no
echo old > "$T/out/report.html"; compare "$T/b" "$T/h" --min-diff-pixels x >/dev/null
check '下限の指定が不正で失敗したら前回のレポートを残さない' "$(remains)" no

echo old > "$T/out/report.html"; compare "$T/b" "$T/h" --color-threshold 1.5 >/dev/null
check '色のしきい値の指定が不正で失敗したら前回のレポートを残さない' "$(remains)" no

pair() { rm -rf "$T/p"; mkdir -p "$T/p/b" "$T/p/h"; }
compare_pair() { compare "$T/p/b" "$T/p/h" "$@"; }

pair
image "$T/p/b/pale.png" 100 100; image "$T/p/h/pale.png" 100 100 0 '[254,254,254,255]'
image "$T/p/b/nine.png" 100 100; image "$T/p/h/nine.png" 100 100 9
image "$T/p/b/clear.png" 10 10 0 '[0,0,0,0]'; image "$T/p/h/clear.png" 10 20 0 '[0,0,0,0]'
OUT="$(compare_pair)"
check '淡い色の変化も変更に数える' "$(contains "$OUT" '変更 pale 100.00%')" yes
check '9px の差分は変更に数える' "$(contains "$OUT" '変更 nine 0.09% (9px)')" yes
check '差分が 0px でもサイズの変化は変更に数える' "$(contains "$OUT" '変更 clear 0.00% (0px) サイズ変化あり')" yes

mkdir "$T/p/h/sub"; image "$T/p/h/sub/x.png" 10 10
compare_pair >/dev/null; check 'サブディレクトリの画像は失敗にする' "$?" 1
pair
image "$T/p/b/a.png" 10 10; image "$T/p/h/a.png" 10 10; image "$T/p/h/U.PNG" 10 10
compare_pair >/dev/null; check '大文字の拡張子は失敗にする' "$?" 1

pair
image "$T/p/h/$NAME.png" 10 10
compare_pair >/dev/null
HTML="$(cat "$T/out/report.html")"
check 'ファイル名を、一覧と画面の見出しの両方でエスケープする' \
  "$(grep -oE '<(b|h2)>&lt;img src=x onerror=a&gt;&quot;&lt;<' "$T/out/report.html" | wc -l | tr -d ' ')" 2
check 'ファイル名がタグとして残らない' "$(contains "$HTML" '<img src=x')" no

pair
image "$T/p/h/a--constructor.png" 10 10
compare_pair >/dev/null; check '幅の名前が Object の持つ名前でも失敗しない' "$?" 0
check '幅の名前が Object の持つ名前なら、そのまま示す' "$(contains "$(cat "$T/out/report.html")" '<b>constructor</b>')" yes

pair
image "$T/p/seed.png" 10 10
for i in $(seq -w 1 301); do cp "$T/p/seed.png" "$T/p/h/n$i.png"; done
image "$T/p/b/small.png" 10 10; image "$T/p/h/small.png" 10 10 10
OUT="$(compare_pair)"
check '一覧は 20 件までにして省略した件数を示す' "$(contains "$OUT" 'この一覧では 282 件を省略')" yes
check 'レポートから省略した件数を示す' "$(contains "$OUT" 'レポートでは 2 件を省略')" yes
check '省略があるときの標準出力は 24 行になる' "$(printf '%s\n' "$OUT" | wc -l | tr -d ' ')" 24

pair
for n in 10 90 50; do image "$T/p/b/c$n.png" 10 10; image "$T/p/h/c$n.png" 10 10 "$n"; done
image "$T/p/h/z.png" 10 10
check '追加を先に、変更は差分の大きい順に並べる' \
  "$(compare_pair | grep -oE '(追加|変更) [a-z][0-9]*' | tr '\n' ' ')" '追加 z 変更 c90 変更 c50 変更 c10 '

pair
for size in mobile pc; do
  width=390; [ "$size" = pc ] && width=1280
  image "$T/p/b/top--$size.png" "$width" 20; image "$T/p/h/top--$size.png" "$width" 30 10
done
compare_pair >/dev/null
HTML="$(cat "$T/out/report.html")"
check '同じ画面の幅違いを 1 つの見出しにまとめ、広い順に並べる' "$(node -e '
  const main = require("fs").readFileSync(process.argv[1], "utf8").split("<main")[1]
  const names = [...main.matchAll(/<h2>([^<]+)<|class="variant-name"><b>([^<]+)</g)].map((m) => m[1] ?? m[2])
  console.log(names.join(" "))' "$T/out/report.html")" 'top PC スマホ'
check '変わった寸法を示す' "$(contains "$HTML" '高さ 20 → 30px')" yes

with_comment() { rm -rf "$T/c"; compare_pair --comment "$T/c" >/dev/null; }
body() { cat "$T/c/comment.md"; }
pngs() { find "$T/c" -name '*.png' | sed "s|^$T/c/||" | sort | tr '\n' ' '; }
compare_link() { echo "<a href=\"%COMPARE_URL%#diff-$(printf '%s.png' "$1" | shasum -a 256 | cut -d ' ' -f 1)\">比較を開く</a>"; }
same_bytes() { cmp -s "$1" "$2" && echo yes || echo no; }

pair
image "$T/p/b/top--pc.png" 1280 100;    image "$T/p/h/top--pc.png" 1280 80 12800
image "$T/p/b/top--mobile.png" 390 100; image "$T/p/h/top--mobile.png" 390 80 7800
image "$T/p/h/new.png" 10 10
image "$T/p/b/gone.png" 10 20
image "$T/p/b/same.png" 10 10;          image "$T/p/h/same.png" 10 10
with_comment
check 'コメントの本文を、画面ごとにまとめ、狭い幅は畳んで書く' "$(body)" '### 画面の変更: 5 枚のうち 4 枚

**[拡大・重ね合わせ・差分の色付けで見る](%REPORT_URL%)**

#### <code>gone</code>

無くなった画面

| 変更前 |
|---|
| ![変更前](./before/01.png) |

#### <code>new</code>

追加された画面

| 変更後 |
|---|
| ![変更後](./after/02.png) |

#### <code>top</code>

**<code>PC</code>** 30% が変化、高さ 100 → 80px '"$(compare_link 03)"'

| 変更前 | 変更後 |
|---|---|
| ![変更前](./before/03.png) | ![変更後](./after/03.png) |

<details><summary><b><code>スマホ</code></b> 40% が変化、高さ 100 → 80px '"$(compare_link 04)"'</summary>

| 変更前 | 変更後 |
|---|---|
| ![変更前](./before/04.png) | ![変更後](./after/04.png) |

</details>'
check '本文が参照する画像だけを書き出す' "$(pngs)" \
  'after/02.png after/03.png after/04.png before/01.png before/03.png before/04.png '
check '画像は元の PNG とバイト一致する' "$(for spec in before/01:b/gone after/02:h/new before/03:b/top--pc \
  after/03:h/top--pc before/04:b/top--mobile after/04:h/top--mobile; do
  same_bytes "$T/c/${spec%%:*}.png" "$T/p/${spec#*:}.png"; done | tr '\n' ' ')" 'yes yes yes yes yes yes '

pair
image "$T/p/seed.png" 10 10
for i in $(seq -w 1 13); do cp "$T/p/seed.png" "$T/p/h/n$i.png"; done
cp "$T/p/seed.png" "$T/p/b/same.png"; cp "$T/p/seed.png" "$T/p/h/same.png"
with_comment
check 'コメントに載せるのは 10 件まで' "$(body | grep -c '^#### ')" 10
check '載せた分の画像だけを書き出す' "$(find "$T/c" -name '*.png' | wc -l | tr -d ' ')" 10
check 'コメントから省いた枚数を示す' "$(body | tail -n 1)" 'ほか 3 枚はレポートで見られます。'

pair
image "$T/p/h/<img src=x onerror=a>.png" 10 10
image "$T/p/h/@someone.png" 10 10
image "$T/p/h/a|b](c.png" 10 10
image "$T/p/h/top--@w|.png" 10 10
with_comment
check '画面名と幅の名前を、生のままコメントに書かない' \
  "$(body | grep -cE '<img|onerror=|@someone|a\|b|\]\(c|@w')" 0
check '画面名は、文字・数字・空白・ハイフン以外を数値文字参照にする' \
  "$(contains "$(body)" '<code>&#60;img src&#61;x onerror&#61;a&#62;</code>')" yes
check '幅の名前も同じ変換をする' "$(contains "$(body)" '**<code>&#64;w&#124;</code>** 追加された画面')" yes

pair
image "$T/p/b/same.png" 10 10; image "$T/p/h/same.png" 10 10
with_comment
check '差分が 0 件なら「なし」の本文だけを書く' "$(body)" '### 画面の変更: なし

1 枚を比べ、変わった画面はありませんでした。'
check '差分が 0 件なら画像を書かない' "$(pngs)" ''

rm -rf "$T/c"; mkdir "$T/c"; echo keep > "$T/c/keep"
compare_pair --comment "$T/c" >/dev/null; check '空でない --comment 先は失敗にする' "$?" 1
check '空でない --comment 先の中身を残す' "$(ls "$T/c") $(cat "$T/c/keep")" 'keep keep'
exit $FAILED
