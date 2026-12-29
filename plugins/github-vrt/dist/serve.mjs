import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);

// src/serve.ts
import { randomBytes, timingSafeEqual } from "node:crypto";
import { chmodSync, mkdirSync, readdirSync as readdirSync2, readFileSync as readFileSync2, rmSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { basename as basename2, join as join4, resolve as resolve2 } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

// src/list-runs.ts
import { readdirSync, readFileSync } from "node:fs";
import { join as join2 } from "node:path";

// src/run.ts
import { homedir } from "node:os";
import { join } from "node:path";
var RUN_ID = /^\d{8}T\d{9}Z-[0-9a-f]{8}$/;
var RUN_FILE = "run.json";
var REPORT_FILE = "report.html";
var stateDir = (env = process.env) => env.GITHUB_VRT_STATE_DIR || join(env.XDG_STATE_HOME || join(homedir(), ".local", "state"), "github-vrt");
var runsDir = (env = process.env) => join(stateDir(env), "runs");

// src/list-runs.ts
var STATUSES = ["unchanged", "changed", "added", "removed"];
var SHA = /^[0-9a-f]{7,40}$/i;
var isRecord = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
var isSize = (value) => value === void 0 || isRecord(value) && [value.width, value.height].every((length) => Number.isInteger(length) && Number(length) > 0);
var isScreen = (value) => isRecord(value) && typeof value.key === "string" && STATUSES.includes(value.status) && typeof value.diffRatio === "number" && Array.isArray(value.diffRegions) && value.diffRegions.every((region) => typeof region === "number") && [value.baselineSize, value.currentSize, value.diffSize].every(isSize);
var problemOf = (value) => {
  if (!isRecord(value) || value.version !== 1) return "\u4FDD\u5B58\u5F62\u5F0F\u306E\u7248\u304C\u9055\u3044\u307E\u3059";
  const strings = ["id", "savedAt", "title", "repository", "identity", "gitDir", "branch", "baseSha", "headSha"];
  const invalid = `${RUN_FILE} \u306E\u5185\u5BB9\u304C\u4E0D\u6B63\u3067\u3059`;
  if (!strings.every((name) => typeof value[name] === "string")) return invalid;
  if (value.pullRequest !== void 0 && typeof value.pullRequest !== "number") return invalid;
  if (!Array.isArray(value.screens) || !value.screens.every(isScreen)) return invalid;
  if (value.screens.some(({ key }) => /[/\\]/.test(key))) return "\u753B\u9762\u540D\u306B / \u304C\u5165\u3063\u3066\u3044\u307E\u3059";
  if (![value.baseSha, value.headSha].every((sha) => SHA.test(String(sha)))) return "\u30B3\u30DF\u30C3\u30C8\u306E SHA \u304C\u4E0D\u6B63\u3067\u3059";
  return void 0;
};
var readEntry = (dir) => {
  try {
    const value = JSON.parse(readFileSync(join2(dir, RUN_FILE), "utf8"));
    const error = problemOf(value);
    return error ? { dir, error } : { dir, run: value };
  } catch (error) {
    const missing = error.code === "ENOENT";
    return { dir, error: `${RUN_FILE} ${missing ? "\u304C\u3042\u308A\u307E\u305B\u3093" : "\u3092\u8AAD\u3081\u307E\u305B\u3093"}` };
  }
};
var directoriesIn = (root) => {
  try {
    return readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && !entry.name.startsWith(".")).map((entry) => join2(root, entry.name));
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
};
var savedAtOf = (entry) => "run" in entry ? entry.run.savedAt : "";
var listRuns = () => directoriesIn(runsDir()).map(readEntry).sort((a, b) => Number("error" in a) - Number("error" in b) || savedAtOf(b).localeCompare(savedAtOf(a)));

// src/open.ts
import { request } from "node:http";
import { join as join3, resolve } from "node:path";

// .claude-plugin/plugin.json
var plugin_default = {
  name: "github-vrt",
  description: "PR \u306E\u5909\u66F4\u524D\u5F8C\u306E\u753B\u9762\u3092\u6BD4\u3079\u3001\u5DEE\u5206\u306E\u3042\u308B\u753B\u9762\u3060\u3051\u3092 GitHub PR Artifacts \u3068 PR \u30B3\u30E1\u30F3\u30C8\u306B\u8F09\u305B\u308B\u3002Claude \u306F\u753B\u50CF\u3092\u958B\u304B\u305A\u3001\u8981\u7D04\u3060\u3051\u3092\u8AAD\u3080\u3002",
  version: "0.3.0",
  license: "MIT",
  keywords: [
    "vrt",
    "visual-regression",
    "screenshot",
    "pull-request"
  ]
};

// src/open.ts
var VERSION = plugin_default.version;
var socketPath = () => join3(resolve(stateDir()), "server.sock");
var requestControl = (method, path, payload) => new Promise((done) => {
  const client = request({ socketPath: socketPath(), method, path, agent: false, timeout: 2e3 }, (response) => {
    const chunks = [];
    response.on("data", (chunk) => chunks.push(chunk));
    response.on("end", () => done({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString() }));
    response.on("error", () => done(void 0));
  });
  client.on("timeout", () => client.destroy());
  client.on("error", () => done(void 0));
  client.on("close", () => done(void 0));
  client.end(payload && JSON.stringify(payload));
});
var serverStatus = async () => {
  const reply = await requestControl("GET", "/status");
  return reply?.status === 200 ? JSON.parse(reply.body) : void 0;
};

// src/page.ts
import { basename } from "node:path";

// src/style.ts
var THEME = `
:root {
  color-scheme: light dark;
  --bg: #ffffff;
  --well: #f3f4f6;
  --line: #dfe2e6;
  --text: #1c1f23;
  --muted: #5f6670;
  --accent: #0b62d6;
  --header: 78px;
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
    --added: #56c271;
    --removed: #ff8a80;
  }
}
`;
var STYLE = `${THEME}html { scroll-padding-top: calc(var(--header) + 16px); }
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
header h1 { font-size: 15px; line-height: 1.5; }
header p { color: var(--muted); font-size: 13px; }
.title { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.viewer-close, .viewer-move button {
  padding: 5px 12px;
  background: var(--bg);
  border: 1px solid var(--line);
  border-radius: 6px;
}
.viewer-close:hover, .viewer-move button:hover { background: var(--well); }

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
.segments label:has(:disabled) { cursor: default; opacity: 0.45; }
.segments.icons span { display: grid; place-items: center; width: 34px; height: 28px; padding: 0; }
.fade { display: flex; gap: 8px; align-items: center; color: var(--muted); font-size: 12px; }
.fade input { width: 120px; accent-color: var(--accent); }

.nav-toggle {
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
.nav-toggle:hover, .nav-toggle[aria-expanded="true"] { background: var(--well); color: var(--text); }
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
  padding: 6px 8px;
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
  width: 72px;
  height: 54px;
  overflow: hidden;
  background: var(--well);
  border-radius: 3px;
  outline: 1px solid var(--line);
}
#nav i img { display: block; }
.nav-text { display: grid; min-width: 0; }
#nav b { font-weight: 600; overflow-wrap: anywhere; }
#nav b + span { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; }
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

main { padding: 0 32px 64px; }
.screen { padding: 40px 0 48px; border-bottom: 1px solid var(--line); }
.screen h2 { font-size: 22px; line-height: 1.3; overflow-wrap: anywhere; }
.variant { margin-top: 24px; outline: none; }
.variant + .variant { margin-top: 40px; }
.variant-bar { display: flex; flex-wrap: wrap; gap: 8px 20px; align-items: center; min-height: 32px; margin-bottom: 12px; }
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
figcaption { margin-bottom: 6px; color: var(--muted); font-size: 12px; }
.zoom {
  display: grid;
  width: 100%;
  padding: 0;
  background: var(--well);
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
.variant:has([value="overlay"]:checked) figure { grid-area: 1 / 1; }
.variant:has([value="overlay"]:checked) figure:last-child { opacity: var(--fade, 0.5); }

.unchanged { padding-top: 32px; color: var(--muted); }
.unchanged summary { cursor: pointer; }
.unchanged ul { margin: 12px 0 0; padding: 0; list-style: none; columns: 240px; }
.unchanged li { padding: 3px 0; break-inside: avoid; overflow-wrap: anywhere; }
.unchanged li span { margin-left: 8px; font-size: 12px; }

#viewer {
  width: 100vw;
  height: 100dvh;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: var(--well);
  color: var(--text);
}
#viewer[open] { display: flex; flex-direction: column; }
.viewer-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 20px;
  align-items: center;
  padding: 10px 16px;
  background: var(--bg);
  border-bottom: 1px solid var(--line);
}
.viewer-bar h2 { flex: 1; min-width: 160px; font-size: 15px; overflow-wrap: anywhere; }
.viewer-bar h2 span { margin-left: 8px; color: var(--muted); font-weight: 400; }
.viewer-move { display: flex; gap: 4px; }
.viewer-move button:disabled { color: var(--muted); opacity: 0.5; cursor: default; }
.viewer-canvas { flex: 1; overflow: auto; padding: 24px; }
.viewer-canvas:focus-visible { outline-offset: -2px; }
.viewer-stage { position: relative; margin: 0 auto; background: var(--bg); outline: 1px solid var(--line); }
.viewer-stage img { position: absolute; top: 0; left: 0; }
.viewer-stage img[data-layer="diff"] { opacity: 0.4; }
.viewer-foot { display: flex; gap: 8px 20px; align-items: center; justify-content: flex-end; width: 100%; }
.viewer-hint { flex: 1; min-width: 0; color: var(--muted); font-size: 12px; }

@media (max-width: 720px) {
  header { align-items: start; gap: 12px; padding: 12px 16px; }
  .segments span { padding: 3px 9px; }
  main { padding: 0 16px 48px; }
  .pictures { gap: 12px; }
  .viewer-canvas { padding: 12px; }
}
@media (pointer: coarse) {
  .viewer-hint { display: none; }
  .viewer-bar button, #nav button { min-height: 44px; }
  .nav-toggle { width: 44px; height: 44px; }
}
`;

// src/page.ts
var escapeHtml = (value) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
var GITHUB = /^github\.com\/[\w.-]+\/[\w.-]+$/i;
var githubLinks = ({ identity, pullRequest, baseSha, headSha }) => {
  if (!GITHUB.test(identity)) return [];
  const repository = `https://${identity}`;
  const changes = pullRequest !== void 0 && Number.isInteger(pullRequest) && pullRequest > 0 ? [
    { label: `PR #${pullRequest}`, href: `${repository}/pull/${pullRequest}` },
    { label: "\u30B3\u30FC\u30C9\u306E\u5DEE\u5206", href: `${repository}/pull/${pullRequest}/files` }
  ] : [{ label: "\u30B3\u30FC\u30C9\u306E\u5DEE\u5206", href: `${repository}/compare/${baseSha}...${headSha}` }];
  return [...changes, { label: `\u30B3\u30DF\u30C3\u30C8 ${headSha.slice(0, 7)}`, href: `${repository}/commit/${headSha}` }];
};
var countsOf = ({ screens }) => [
  ["\u5909\u66F4", "changed"],
  ["\u8FFD\u52A0", "added"],
  ["\u524A\u9664", "removed"]
].map(([label, status]) => `${label} ${screens.filter((screen) => screen.status === status).length}`).join("\u30FB");
var placeOf = ({ repository, pullRequest, branch, headSha }) => `${repository} \xB7 ${pullRequest === void 0 ? branch || headSha.slice(0, 7) : `PR #${pullRequest}`}`;
var listItem = (entry, selected) => {
  const id = basename(entry.dir);
  if ("error" in entry) {
    return `<li class="broken"><b>${escapeHtml(id)}</b><span>\u8AAD\u3081\u307E\u305B\u3093: ${escapeHtml(entry.error)}</span></li>`;
  }
  const { run } = entry;
  return `<li><a href="/runs/${encodeURIComponent(id)}" data-id="${escapeHtml(id)}"${id === selected ? ' aria-current="page"' : ""}>
<span class="sub place" title="${escapeHtml(placeOf(run))}">${escapeHtml(placeOf(run))}</span>
<b>${escapeHtml(run.title)}</b>
<span class="sub">${countsOf(run)}</span>
<time class="sub" datetime="${escapeHtml(run.savedAt)}">${escapeHtml(new Date(run.savedAt).toLocaleString("ja-JP"))}</time>
<span class="badge" hidden>\u65B0\u7740</span>
</a></li>`;
};
var STYLE2 = `${THEME}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body {
  display: flex;
  height: 100dvh;
  margin: 0;
  overflow: hidden;
  background: var(--bg);
  color: var(--text);
  font: 14px/1.6 ui-sans-serif, system-ui, "Hiragino Sans", "Noto Sans JP", sans-serif;
}
h1, p { margin: 0; }
a { color: var(--accent); }
:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
nav { flex: none; width: 260px; overflow: auto; border-right: 1px solid var(--line); background: var(--bg); }
nav ul { margin: 0; padding: 8px; list-style: none; }
nav a, .broken { display: grid; padding: 8px; border-radius: 6px; color: var(--text); text-decoration: none; overflow-wrap: anywhere; }
.place, h1 { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
nav a:hover { background: var(--well); }
nav a[aria-current] { background: var(--well); box-shadow: inset 3px 0 0 var(--accent); }
.sub, .broken span { color: var(--muted); font-size: 12px; }
.badge { justify-self: start; padding: 0 8px; border: 1px solid var(--accent); border-radius: 999px; color: var(--accent); font-size: 12px; }
main { display: flex; flex: 1; flex-direction: column; min-width: 0; }
header { display: flex; gap: 12px; align-items: center; padding: 8px 16px; border-bottom: 1px solid var(--line); }
header div { display: flex; flex-wrap: wrap; gap: 0 20px; align-items: baseline; min-width: 0; }
h1 { font-size: 15px; overflow-wrap: anywhere; }
.links { display: flex; flex-wrap: wrap; gap: 0 16px; font-size: 14px; }
button { flex: none; padding: 4px 12px; border: 1px solid var(--line); border-radius: 6px; background: var(--bg); color: var(--text); font: inherit; cursor: pointer; }
#status { display: flex; flex-wrap: wrap; gap: 0 12px; padding: 0 16px; background: var(--well); overflow-wrap: anywhere; }
#status:not(:empty) { padding-block: 8px; }
iframe { flex: 1; width: 100%; min-height: 0; border: 0; }
.notice { padding: 16px 16px 0; }
p.notice { color: var(--muted); }
body.nav-closed nav { display: none; }
.backdrop { display: none; }
@media (max-width: 799.98px) {
  nav { position: fixed; z-index: 1; top: var(--top, 56px); bottom: 0; left: 0; display: none; width: min(300px, 85vw); box-shadow: 0 12px 32px rgb(0 0 0 / 0.24); }
  body.nav-open nav { display: block; }
  body.nav-open .backdrop { position: fixed; top: var(--top, 56px); right: 0; bottom: 0; left: 0; display: block; }
  .links a, #status a { padding-block: 8px; }
}
`;
var SCRIPT = `
const list = document.getElementById('run-list')
const status = document.getElementById('status')
const toggle = document.querySelector('button')
const nav = document.querySelector('nav')
const narrow = matchMedia('(max-width: 799.98px)')
const NAV_KEY = 'github-vrt:nav'
const NEW_KEY = 'github-vrt:new'
const baseTitle = document.title
const current = document.querySelector('iframe') ? location.pathname.split('/')[2] : undefined

const revealCurrent = () => list.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
const syncNav = () => toggle.setAttribute('aria-expanded', String(getComputedStyle(nav).display !== 'none'))
const setNav = (open) => {
  document.body.classList.toggle('nav-open', open && narrow.matches)
  document.body.classList.toggle('nav-closed', !open && !narrow.matches)
  syncNav()
  if (open) revealCurrent()
}
const restoreNav = () => {
  setNav(!narrow.matches && localStorage.getItem(NAV_KEY) !== 'closed')
}
restoreNav()
narrow.addEventListener('change', restoreNav)
const header = document.querySelector('header')
const measure = new ResizeObserver(() => {
  document.documentElement.style.setProperty('--top', header.offsetHeight + status.offsetHeight + 'px')
})
measure.observe(header)
measure.observe(status)
document.querySelector('.backdrop').addEventListener('click', () => setNav(false))
toggle.addEventListener('click', () => {
  const open = toggle.getAttribute('aria-expanded') !== 'true'
  if (!narrow.matches) localStorage.setItem(NAV_KEY, open ? 'open' : 'closed')
  setNav(open)
})
addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !narrow.matches || !document.body.classList.contains('nav-open')) return
  setNav(false)
  toggle.focus()
})

const fresh = new Set(JSON.parse(sessionStorage.getItem(NEW_KEY) ?? '[]'))
const linkOf = (id) => [...list.querySelectorAll('a')].find((link) => link.dataset.id === id)

const decorate = () => {
  for (const link of list.querySelectorAll('a')) {
    link.querySelector('.badge').hidden = !fresh.has(link.dataset.id)
    if (link.dataset.id === current) link.setAttribute('aria-current', 'page')
    if (link.dataset.id !== current) link.removeAttribute('aria-current')
    const time = link.querySelector('time')
    const date = new Date(time.dateTime)
    time.textContent = date.toLocaleString('ja-JP')
  }
  const count = [...fresh].filter(linkOf).length
  document.title = count > 0 ? '(' + count + ') ' + baseTitle : baseTitle
}

const remember = () => sessionStorage.setItem(NEW_KEY, JSON.stringify([...fresh]))
fresh.delete(current)
remember()
decorate()

const textElement = (name, text) => {
  const element = document.createElement(name)
  element.textContent = text
  return element
}

const idsIn = (root) => [...root.querySelectorAll('a')].map((link) => link.dataset.id)

const refresh = async () => {
  const template = document.createElement('template')
  template.innerHTML = await (await fetch(location.pathname)).text()
  const next = template.content.getElementById('run-list')
  if (!next) return
  const known = new Set(idsIn(list))
  const added = idsIn(next).filter((id) => !known.has(id))
  const focused = list.contains(document.activeElement) ? document.activeElement.dataset.id : undefined
  list.replaceChildren(...next.children)
  if (focused) linkOf(focused)?.focus({ preventScroll: true })
  added.forEach((id) => fresh.add(id))
  remember()
  decorate()
  const messages = []
  const newest = added.length > 0 ? linkOf(added[0]) : undefined
  if (newest) {
    const link = textElement('a', '\u958B\u304F')
    link.href = newest.getAttribute('href')
    messages.push(textElement('span', '\u65B0\u3057\u3044\u6BD4\u8F03: ' + newest.querySelector('b').textContent), link)
  }
  if (current && !linkOf(current)) messages.push(textElement('span', '\u3053\u306E\u6BD4\u8F03\u306F\u4E00\u89A7\u304B\u3089\u6D88\u3048\u307E\u3057\u305F\u3002\u65B0\u3057\u3044\u7D50\u679C\u306B\u7F6E\u304D\u63DB\u308F\u3063\u305F\u304B\u3001\u4FDD\u5B58\u306E\u4E0A\u9650\u3092\u8D85\u3048\u307E\u3057\u305F'))
  if (messages.length > 0) status.replaceChildren(...messages)
}

const source = new EventSource('/events')
const queue = { last: Promise.resolve() }
const enqueueRefresh = () => {
  queue.last = queue.last.then(refresh).catch(() => {})
}
source.addEventListener('open', enqueueRefresh)
source.addEventListener('run', enqueueRefresh)
source.addEventListener('retire', () => {
  source.close()
  status.append(textElement('span', '\u958B\u3044\u3066\u3044\u308B\u753B\u9762\u304C\u591A\u3044\u305F\u3081\u3001\u3053\u306E\u753B\u9762\u306E\u81EA\u52D5\u66F4\u65B0\u3092\u6B62\u3081\u307E\u3057\u305F\u3002\u518D\u8AAD\u307F\u8FBC\u307F\u3059\u308B\u3068\u518D\u958B\u3057\u307E\u3059'))
})
source.addEventListener('error', () => {
  if (source.readyState !== EventSource.CLOSED) return
  status.append(textElement('span', '\u4E00\u89A7\u753B\u9762\u306E\u30B5\u30FC\u30D0\u30FC\u304C\u5165\u308C\u66FF\u308F\u3063\u305F\u305F\u3081\u3001\u3053\u306E\u753B\u9762\u306F\u66F4\u65B0\u3055\u308C\u307E\u305B\u3093\u3002\u6B21\u306E\u6BD4\u8F03\u3067\u65B0\u3057\u3044\u30BF\u30D6\u304C\u958B\u304D\u307E\u3059'))
})
`;
var EMPTY_SCRIPT = `
new EventSource('/events').addEventListener('run', () => location.replace('/'))
`;
var renderRedirect = (url) => `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<meta http-equiv="refresh" content="0;url=${escapeHtml(url)}" />
<title>VRT</title>
</head>
<body></body>
</html>
`;
var shell = (nonce, title, body) => `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<link rel="icon" href="data:," />
<title>${escapeHtml(title)}</title>
<style nonce="${nonce}">${STYLE2}</style>
</head>
<body>
${body}
</body>
</html>
`;
var renderDenied = (nonce) => shell(nonce, "VRT", `<main>
<h1 class="notice">\u3053\u306E\u753B\u9762\u306F\u8868\u793A\u3067\u304D\u307E\u305B\u3093</h1>
<p class="notice">\u6BD4\u8F03\u306E\u753B\u9762\u306F\u3001\u6BD4\u8F03\u3092\u5B9F\u884C\u3057\u305F\u3068\u304D\u306B\u81EA\u52D5\u3067\u958B\u3044\u305F\u30D6\u30E9\u30A6\u30B6\u3067\u3060\u3051\u898B\u3089\u308C\u307E\u3059\u3002\u958B\u3044\u3066\u3044\u308B\u6BD4\u8F03\u306E\u753B\u9762\u3092\u3059\u3079\u3066\u9589\u3058\u3066\u304B\u3089\u3001\u3082\u3046\u4E00\u5EA6\u6BD4\u8F03\u3092\u5B9F\u884C\u3057\u3066\u304F\u3060\u3055\u3044</p>
</main>`);
var renderPage = ({ entries, nonce, selected, notice }) => {
  const id = selected && basename(selected.dir);
  const title = selected?.run.title ?? "VRT";
  const links = selected ? githubLinks(selected.run).map(({ label, href }) => `<a href="${escapeHtml(href)}" target="_blank" rel="noreferrer">${escapeHtml(label)}</a>`).join("") : "";
  const content = id ? `<iframe src="/runs/${id}/report" sandbox="allow-scripts" title="${escapeHtml(`${title} \u306E\u6BD4\u8F03\u30EC\u30DD\u30FC\u30C8`)}"></iframe>` : `<p class="notice">${escapeHtml(notice ?? "")}</p>`;
  if (entries.length === 0) {
    return shell(
      nonce,
      title,
      `<main>
<h1 class="notice">\u6BD4\u8F03\u306E\u4E00\u89A7</h1>
${content}
</main>
<script nonce="${nonce}">${EMPTY_SCRIPT}</script>`
    );
  }
  const heading = selected ? placeOf(selected.run) : title;
  return shell(
    nonce,
    title,
    `<nav id="runs" aria-label="\u6BD4\u8F03\u306E\u4E00\u89A7"><ul id="run-list">${entries.map((entry) => listItem(entry, id)).join("")}</ul></nav>
<main>
<header>
<button type="button" aria-controls="runs" aria-expanded="true">\u4E00\u89A7</button>
<div><h1 title="${escapeHtml(heading)}">${escapeHtml(heading)}</h1><p class="links">${links}</p></div>
</header>
<p id="status" role="status"></p>
${content}
</main>
<div class="backdrop"></div>
<script nonce="${nonce}">${SCRIPT}</script>`
  );
};

// src/serve.ts
var PORTS = [47831, 47832, 47833, 47834, 47835];
var PROBE_MS = 2e3;
var TICKET_MS = 60 * 1e3;
var HEARTBEAT_MS = 25 * 1e3;
var MAX_STREAMS = 4;
var IDLE_MS = Number(process.env.GITHUB_VRT_IDLE_MS) || 30 * 60 * 1e3;
var COOKIE = "github_vrt";
var TICKET_PAGE = /^open-[0-9a-f]{16}\.html$/;
var COMMON_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cross-Origin-Resource-Policy": "same-origin"
};
var REPORT_CSP = "sandbox allow-scripts; default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; frame-ancestors 'self'";
var pageCsp = (nonce) => `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; frame-src 'self'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
var send = (response, status, headers = {}, body) => {
  response.writeHead(status, { ...COMMON_HEADERS, ...headers });
  response.end(body);
};
var sendHtml = (response, status, render) => {
  const nonce = randomBytes(16).toString("base64");
  const headers = { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": pageCsp(nonce) };
  send(response, status, headers, render(nonce));
};
var sendJson = (response, value) => send(response, 200, { "Content-Type": "application/json" }, JSON.stringify(value));
var readReport = (dir) => {
  try {
    return readFileSync2(join4(dir, REPORT_FILE));
  } catch {
    return void 0;
  }
};
var readBody = async (request2) => {
  const chunks = [];
  for await (const chunk of request2) chunks.push(chunk);
  return Buffer.concat(chunks).toString();
};
var Viewer = class {
  tickets = /* @__PURE__ */ new Map();
  streams = /* @__PURE__ */ new Set();
  session = randomBytes(32).toString("hex");
  host;
  port;
  root;
  stop;
  idle;
  constructor(root, port, stop) {
    this.root = root;
    this.host = `github-vrt-${randomBytes(16).toString("hex")}.localhost:${port}`;
    this.port = port;
    this.stop = stop;
    this.touch();
    setInterval(() => this.streams.forEach((stream) => stream.write(":\n\n")), HEARTBEAT_MS);
  }
  handlePublic(request2, response) {
    this.touch();
    if (request2.headers.host !== this.host) return sendHtml(response, 403, renderDenied);
    if (request2.method !== "GET") return send(response, 405, { Allow: "GET" });
    if (!request2.url?.startsWith("/")) return send(response, 404);
    const url = new URL(`http://localhost${request2.url}`);
    if (url.pathname === "/open") return this.open(url.searchParams, response);
    if (!this.hasSession(request2)) return sendHtml(response, 403, renderDenied);
    if (url.pathname === "/events") return this.subscribe(response);
    if (url.pathname === "/") return this.showLatest(response);
    const [, id, report] = /^\/runs\/([^/]+)(\/report)?$/.exec(url.pathname) ?? [];
    if (!id) return send(response, 404);
    return report ? this.showReport(id, response) : this.showRun(id, response);
  }
  async handleControl(request2, response) {
    this.touch();
    const route = `${request2.method} ${request2.url}`;
    if (route === "GET /status") return sendJson(response, { version: VERSION, port: this.port });
    if (route === "POST /shutdown") {
      response.on("finish", this.stop);
      return send(response, 204);
    }
    if (route !== "POST /announce") return send(response, 404);
    const { id } = JSON.parse(await readBody(request2));
    if (typeof id !== "string" || !RUN_ID.test(id)) return send(response, 400);
    return sendJson(response, this.announce(id));
  }
  announce(id) {
    if (this.streams.size > 0) {
      this.streams.forEach((stream) => stream.write(`event: run
data: ${id}

`));
      return { delivered: true };
    }
    const ticket = randomBytes(32).toString("hex");
    const url = `http://${this.host}/open?ticket=${ticket}&run=${id}`;
    const page = join4(this.root, `open-${randomBytes(8).toString("hex")}.html`);
    writeFileSync(page, renderRedirect(url), { flag: "wx", mode: 384 });
    this.tickets.set(ticket, { expires: Date.now() + TICKET_MS, page });
    setTimeout(() => this.discard(ticket), TICKET_MS);
    return { delivered: false, url, page };
  }
  discard(ticket) {
    const issued = this.tickets.get(ticket);
    if (!issued) return;
    this.tickets.delete(ticket);
    rmSync(issued.page, { force: true });
  }
  open(query, response) {
    const ticket = query.get("ticket") ?? "";
    const run = query.get("run") ?? "";
    const issued = this.tickets.get(ticket);
    if (!issued || issued.expires < Date.now() || !RUN_ID.test(run)) return sendHtml(response, 403, renderDenied);
    this.discard(ticket);
    response.setHeader("Set-Cookie", `${COOKIE}=${this.session}; HttpOnly; SameSite=Strict; Path=/`);
    sendHtml(response, 200, () => renderRedirect(`/runs/${run}`));
  }
  hasSession(request2) {
    const expected = Buffer.from(`${COOKIE}=${this.session}`);
    return (request2.headers.cookie ?? "").split(";").some((pair) => {
      const given = Buffer.from(pair.trim());
      return given.length === expected.length && timingSafeEqual(given, expected);
    });
  }
  subscribe(response) {
    if (this.streams.size >= MAX_STREAMS) {
      const [oldest] = this.streams;
      this.streams.delete(oldest);
      oldest.end("event: retire\ndata: retire\n\n");
    }
    response.writeHead(200, { ...COMMON_HEADERS, "Content-Type": "text/event-stream" });
    response.write(":\n\n");
    this.streams.add(response);
    response.on("close", () => {
      this.streams.delete(response);
      this.touch();
    });
  }
  showLatest(response) {
    const entries = listRuns();
    const latest = entries.find((entry) => "run" in entry && RUN_ID.test(basename2(entry.dir)));
    if (latest) return send(response, 303, { Location: `/runs/${basename2(latest.dir)}` });
    sendHtml(response, 200, (nonce) => renderPage({ entries, nonce, notice: "\u8868\u793A\u3067\u304D\u308B\u6BD4\u8F03\u304C\u3042\u308A\u307E\u305B\u3093\u3002/github-vrt:compare \u3092\u5B9F\u884C\u3059\u308B\u3068\u3001\u3053\u3053\u306B\u51FA\u307E\u3059" }));
  }
  find(id) {
    const entries = listRuns();
    const found = RUN_ID.test(id) ? entries.find((entry) => basename2(entry.dir) === id) : void 0;
    return found && "run" in found ? { entries, selected: found } : { entries, error: found?.error };
  }
  showRun(id, response) {
    const { entries, selected, error } = this.find(id);
    const notice = error ? `\u3053\u306E\u6BD4\u8F03\u3092\u8AAD\u3081\u307E\u305B\u3093: ${error}` : "\u3053\u306E\u6BD4\u8F03\u306F\u6B8B\u3063\u3066\u3044\u307E\u305B\u3093\u3002\u65B0\u3057\u3044\u7D50\u679C\u306B\u7F6E\u304D\u63DB\u308F\u3063\u305F\u304B\u3001\u4FDD\u5B58\u306E\u4E0A\u9650\u3092\u8D85\u3048\u307E\u3057\u305F";
    sendHtml(
      response,
      selected ? 200 : 404,
      (nonce) => renderPage({ entries, nonce, selected, notice: selected ? void 0 : notice })
    );
  }
  showReport(id, response) {
    const { selected } = this.find(id);
    const report = selected && readReport(selected.dir);
    if (!report) return send(response, 404);
    send(response, 200, { "Content-Type": "text/html; charset=utf-8", "Content-Security-Policy": REPORT_CSP }, report);
  }
  touch() {
    clearTimeout(this.idle);
    this.idle = setTimeout(() => this.streams.size > 0 ? this.touch() : this.stop(), IDLE_MS);
  }
};
var listen = (server, options) => new Promise((done, reject) => {
  const onError = (error) => error.code === "EADDRINUSE" ? done(false) : reject(error);
  server.once("error", onError);
  server.listen(options, () => {
    server.off("error", onError);
    done(true);
  });
});
var answersWithin = async (deadline) => {
  if (await serverStatus()) return true;
  if (Date.now() > deadline) return false;
  await sleep(100);
  return answersWithin(deadline);
};
var listenIfSupported = (server, options) => listen(server, options).catch((error) => {
  if (error.code === "EADDRNOTAVAIL" || error.code === "EAFNOSUPPORT") return true;
  throw error;
});
var close = (server) => new Promise((done) => server.close(() => done()));
var listenOnLoopback = async (servers, port) => {
  if (!await listen(servers.ipv4, { host: "127.0.0.1", port })) return false;
  if (await listenIfSupported(servers.ipv6, { host: "::1", port })) return true;
  await close(servers.ipv4);
  return false;
};
var claimPort = async (servers, [port, ...rest], deadline = Date.now() + PROBE_MS) => {
  if (port === void 0) throw new Error("\u7A7A\u3044\u3066\u3044\u308B\u30DD\u30FC\u30C8\u304C\u3042\u308A\u307E\u305B\u3093");
  if (await listenOnLoopback(servers, port)) return port;
  if (await answersWithin(deadline)) return "running";
  return claimPort(servers, rest, deadline);
};
var inodeOf = (file) => statSync(file, { throwIfNoEntry: false })?.ino;
async function main() {
  process.umask(63);
  const root = resolve2(stateDir());
  mkdirSync(root, { recursive: true, mode: 448 });
  chmodSync(root, 448);
  const servers = { ipv4: createServer(), ipv6: createServer() };
  const port = await claimPort(servers, PORTS);
  if (port === "running" || await serverStatus()) process.exit(0);
  const socket = socketPath();
  rmSync(socket, { force: true });
  const control = createServer();
  if (!await listen(control, { path: socket })) process.exit(0);
  chmodSync(socket, 384);
  const removeTicketPages = () => readdirSync2(root).filter((name) => TICKET_PAGE.test(name)).forEach((name) => rmSync(join4(root, name), { force: true }));
  removeTicketPages();
  const inode = inodeOf(socket);
  const stop = () => {
    if (inodeOf(socket) === inode) {
      removeTicketPages();
      rmSync(socket, { force: true });
    }
    process.exit(0);
  };
  for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(signal, stop);
  const viewer = new Viewer(root, port, stop);
  const fail = (response) => response.headersSent ? response.end() : send(response, 500);
  for (const server of Object.values(servers)) {
    server.on("request", (request2, response) => {
      try {
        viewer.handlePublic(request2, response);
      } catch {
        fail(response);
      }
    });
  }
  control.on("request", (request2, response) => {
    viewer.handleControl(request2, response).catch(() => fail(response));
  });
}
await main();
