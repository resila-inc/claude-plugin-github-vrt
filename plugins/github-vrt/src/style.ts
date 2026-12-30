/** 明暗の配色の変数。レポートと一覧画面で共通。 */
export const THEME = `
:root {
  color-scheme: light dark;
  --bg: #ffffff;
  --well: #f1f2f4;
  --line: #dfe2e6;
  --text: #1c1f23;
  --muted: #5f6670;
  --accent: #0b62d6;
  --header: 78px;
  --changed: #db2777;
  --added: #1a7f37;
  --removed: #c5303a;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #0f1216;
    --well: #1a1e24;
    --line: #2f353d;
    --text: #e8eaed;
    --muted: #9aa2ad;
    --accent: #6cabff;
    --changed: #f472b6;
    --added: #56c271;
    --removed: #ff8a80;
  }
}
`

export const STYLE = `${THEME}html { scroll-padding-top: calc(var(--header) + 16px); }
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font: 14px/1.6 ui-sans-serif, system-ui, "Hiragino Sans", "Noto Sans JP", sans-serif;
}
h1, h2, p, figure { margin: 0; }
button { font: inherit; color: inherit; cursor: pointer; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

header {
  position: sticky;
  top: 0;
  z-index: 1;
  display: flex;
  gap: 16px;
  align-items: center;
  padding: 12px 32px 12px 20px;
  background: var(--bg);
  border-bottom: 1px solid var(--line);
}
header * { scroll-margin-top: calc(-16px - var(--header)); }
header h1 { font-size: 16px; line-height: 1.5; }
header h1:target, header:has(h1:target) .created { display: none; }
header p { color: var(--muted); font-size: 13px; }
.title { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.summary { display: flex; flex-wrap: wrap; gap: 6px 24px; align-items: center; justify-content: space-between; }
.segments {
  display: flex;
  flex: none;
  padding: 2px;
  background: var(--well);
  border-radius: 8px;
}
.segments label { position: relative; cursor: pointer; }
.segments input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: inherit; }
.segments span, .segments button {
  display: block;
  padding: 3px 12px;
  background: none;
  border: 0;
  border-radius: 6px;
  color: var(--muted);
  font-size: 13px;
}
.segments small { font-size: 12px; font-variant-numeric: tabular-nums; }
.segments label:hover span, .segments button:hover { color: var(--text); }
.segments :checked + span, .segments button[aria-pressed="true"] {
  background: var(--bg);
  color: var(--text);
  box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
}
.segments :focus-visible + span { outline: 2px solid var(--accent); }
.segments.icons { background: none; }
.segments.icons :is(span, button) { display: grid; place-items: center; width: 34px; height: 28px; padding: 0; }
.segments button:disabled { opacity: 0.35; cursor: default; }
.segments .filter { display: flex; gap: 6px; align-items: center; }
.filter.changed svg { color: var(--changed); }
.filter.added svg { color: var(--added); }
.filter.removed svg { color: var(--removed); }
.fade { display: flex; gap: 8px; align-items: center; color: var(--muted); font-size: 12px; }
.fade input { width: 120px; margin: 0; accent-color: var(--accent); }

.nav-toggle, .viewer-close {
  display: grid;
  flex: none;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  background: none;
  border: 1px solid transparent;
  border-radius: 6px;
  color: var(--muted);
}
.nav-toggle:hover, .viewer-close:hover, .nav-toggle[aria-expanded="true"] { background: var(--well); color: var(--text); }
.layout { display: grid; grid-template-columns: minmax(0, 1fr); }
#nav { padding: 16px 12px; }
@media (min-width: 900px) {
  body:not(.nav-toggled) .layout { grid-template-columns: 248px minmax(0, 1fr); }
  .nav-toggled #nav { display: none; }
  #nav {
    position: sticky;
    top: var(--header);
    align-self: start;
    height: calc(100dvh - var(--header));
    overflow: auto;
    border-right: 1px solid var(--line);
  }
}
@media (max-width: 899.98px) {
  body:not(.nav-toggled) #nav { display: none; }
  #nav {
    position: fixed;
    z-index: 1;
    top: var(--header);
    left: 0;
    width: min(300px, 85vw);
    max-height: calc(100dvh - var(--header));
    overflow: auto;
    background: var(--bg);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.24);
  }
}
#nav ul { margin: 0; padding: 0; list-style: none; }
#nav p { padding: 6px 8px 2px; font-weight: 600; overflow-wrap: anywhere; }
#nav li + li:has(p) { margin-top: 8px; }
#nav li li b { font-weight: 400; }
#nav button {
  display: flex;
  gap: 12px;
  align-items: center;
  width: 100%;
  padding: 4px 8px;
  background: none;
  border: 0;
  border-radius: 6px;
  text-align: left;
}
#nav button:hover { background: var(--well); }
#nav button[aria-current] { background: var(--well); box-shadow: inset 3px 0 0 var(--accent); }
#nav i {
  display: grid;
  flex: none;
  place-items: start center;
  width: 56px;
  max-height: 42px;
  overflow: hidden;
  background: var(--well);
  border-radius: 3px;
  outline: 1px solid var(--line);
}
#nav i img { display: block; }
#nav .flat i { display: none; }
.nav-text { display: flex; flex: 1; gap: 0 8px; align-items: baseline; justify-content: space-between; min-width: 0; }
#nav b { font-size: 13px; font-weight: 600; overflow-wrap: anywhere; }
#nav b + span { flex: none; color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
#nav b + .added { color: var(--added); }
#nav b + .removed { color: var(--removed); }

body:has([name="filter"][value="changed"]:checked) :is(.variant, #nav li[data-status]):not([data-status="changed"]),
body:has([name="filter"][value="added"]:checked) :is(.variant, #nav li[data-status]):not([data-status="added"]),
body:has([name="filter"][value="removed"]:checked) :is(.variant, #nav li[data-status]):not([data-status="removed"]),
body:has([name="filter"][value="changed"]:checked) :is(.screen, #nav li):not(:has([data-status="changed"]), [data-status]),
body:has([name="filter"][value="added"]:checked) :is(.screen, #nav li):not(:has([data-status="added"]), [data-status]),
body:has([name="filter"][value="removed"]:checked) :is(.screen, #nav li):not(:has([data-status="removed"]), [data-status]) {
  display: none;
}

main { min-height: calc(100dvh - var(--header)); padding: 0 32px 64px; background: var(--well); }
.screen { padding: 32px 0; }
.screen + .screen { border-top: 1px solid var(--line); }
.screen h2 { font-size: 20px; line-height: 1.3; overflow-wrap: anywhere; }
.variant { margin-top: 16px; outline: none; }
.variant + .variant { margin-top: 32px; }
.variant-bar { display: flex; flex-wrap: wrap; gap: 8px 20px; align-items: center; min-height: 32px; margin-bottom: 8px; }
.variant-name { display: flex; flex: 1; flex-wrap: wrap; gap: 0 12px; }
.variant:not(:has([value="overlay"]:checked)) .fade { display: none; }
.variant-name b:empty { display: none; }
.variant-name span { color: var(--muted); }
.pictures {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, var(--picture)));
  gap: 24px;
  align-items: start;
}
@media (min-width: 721px) {
  .flat .pictures { grid-template-columns: minmax(0, calc(var(--picture) + 64px)); gap: 8px; }
  .flat figure { display: grid; grid-template-columns: 52px minmax(0, 1fr); gap: 12px; align-items: center; }
  .flat figcaption { margin: 0; }
}
@media (max-width: 720px) {
  .flat .pictures { grid-template-columns: minmax(0, 1fr); }
}
figcaption { margin-bottom: 4px; color: var(--muted); font-size: 12px; }
.zoom {
  display: grid;
  width: 100%;
  padding: 0;
  background: var(--bg);
  border: 0;
  border-radius: 4px;
  outline: 1px solid var(--line);
  overflow: hidden;
  cursor: zoom-in;
}
.zoom:hover { outline-color: var(--muted); }
.zoom:focus-visible { outline: 2px solid var(--accent); }
.zoom img { grid-area: 1 / 1; display: block; width: 100%; }
html:not(.ready) .zoom { cursor: default; pointer-events: none; }
.diff { visibility: hidden; opacity: 0.4; }
.variant:has([value="diff"]:checked) .diff { visibility: visible; }
.variant:has([value="diff"]:checked) .pictures, .variant:has([value="overlay"]:checked) .pictures {
  grid-template-columns: minmax(0, var(--picture));
}
.variant:has([value="diff"]:checked) figure:first-child,
.variant:has([value="diff"]:checked) figcaption,
.variant:has([value="overlay"]:checked) figcaption { display: none; }
.variant:has([value="diff"]:checked) figure, .variant:has([value="overlay"]:checked) figure { display: block; }
.variant:has([value="overlay"]:checked) figure { grid-area: 1 / 1; }
.variant:has([value="overlay"]:checked) figure:last-child { opacity: var(--fade, 0.5); }

.unchanged { padding: 32px 0; border-top: 1px solid var(--line); color: var(--muted); }
.unchanged summary { cursor: pointer; }
.unchanged ul { margin: 12px 0 0; padding: 0; list-style: none; columns: 240px; }
.unchanged li { padding: 3px 0; break-inside: avoid; overflow-wrap: anywhere; }
.unchanged li span { margin-left: 8px; font-size: 12px; }

#viewer {
  --inset: 32px;
  width: calc(100vw - 2 * var(--inset));
  height: calc(100dvh - 2 * var(--inset));
  max-width: none;
  max-height: none;
  margin: auto;
  padding: 0;
  overflow: hidden;
  border: 1px solid var(--line);
  border-radius: 12px;
  box-shadow: 0 24px 64px rgb(0 0 0 / 0.4);
  background: var(--well);
  color: var(--text);
}
#viewer::backdrop { background: rgb(0 0 0 / 0.6); }
#viewer[open] { display: flex; flex-direction: column; }
.viewer-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  padding: 8px 8px 8px 16px;
  background: var(--bg);
  border-bottom: 1px solid var(--line);
}
.viewer-bar h2 { flex: 1; min-width: 160px; font-size: 15px; overflow-wrap: anywhere; }
.viewer-bar h2 span { margin-left: 8px; color: var(--muted); font-weight: 400; }
.viewer-canvas { flex: 1; overflow: auto; overscroll-behavior: contain; padding: 24px 24px 72px; }
.viewer-bar .segments { background: var(--well); }
#viewer-fade {
  position: absolute;
  bottom: 16px;
  left: 50%;
  padding: 0 16px;
  border-radius: 999px;
  background: var(--bg);
  box-shadow: 0 0 0 1px var(--line), 0 8px 24px rgb(0 0 0 / 0.24);
  transform: translateX(-50%);
}
#viewer-fade input { width: 200px; height: 40px; }
.viewer-canvas:focus-visible { outline-offset: -2px; }
.viewer-stage { position: relative; margin: 0 auto; background: var(--bg); outline: 1px solid var(--line); }
.viewer-stage img { position: absolute; top: 0; left: 0; }
.viewer-stage img[data-layer="diff"] { opacity: 0.4; }

@media (max-width: 720px) {
  header { align-items: start; gap: 12px; padding: 12px 16px; }
  header:has(h1:target) { align-items: center; }
  .segments span { padding: 3px 9px; }
  main { padding: 0 16px 48px; }
  .pictures { gap: 12px; }
  .viewer-canvas { padding: 12px 12px 72px; }
  .viewer-bar { gap: 4px 8px; padding-left: 12px; }
  .viewer-bar h2 { flex-basis: calc(100% - 64px); }
  .viewer-bar .segments { order: 1; }
  #viewer { --inset: 12px; }
  .variant .fade { gap: 4px; }
  .variant .fade input { width: 72px; }
}
@media (pointer: coarse) {
  .viewer-bar button, #nav button { min-height: 44px; }
  .nav-toggle, .viewer-close { width: 44px; height: 44px; }
}
`
