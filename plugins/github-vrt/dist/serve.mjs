import { createRequire } from 'node:module'; const require = createRequire(import.meta.url);

// src/serve.ts
import { randomBytes } from "node:crypto";
import { chmodSync, mkdirSync, readFileSync as readFileSync2, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { connect } from "node:net";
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
import { join as join3, resolve } from "node:path";

// .claude-plugin/plugin.json
var plugin_default = {
  name: "github-vrt",
  description: "PR \u306E\u5909\u66F4\u524D\u5F8C\u306E\u753B\u9762\u3092\u6BD4\u3079\u3001\u5DEE\u5206\u306E\u3042\u308B\u753B\u9762\u3060\u3051\u3092 GitHub PR Artifacts \u3068 PR \u30B3\u30E1\u30F3\u30C8\u306B\u8F09\u305B\u308B\u3002Claude \u306F\u753B\u50CF\u3092\u958B\u304B\u305A\u3001\u8981\u7D04\u3060\u3051\u3092\u8AAD\u3080\u3002",
  version: "0.3.1",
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

// src/page.ts
import { basename } from "node:path";

// src/icons.ts
var icon = (path) => `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
var LEFT = '<rect x="1.5" y="2.5" width="5" height="11" rx="1"/>';
var RIGHT = '<rect x="9.5" y="2.5" width="5" height="11" rx="1"/>';
var filled = (shape) => shape.replace("/>", ' fill="currentColor"/>');
var ICONS = {
  before: icon(filled(LEFT) + RIGHT),
  after: icon(LEFT + filled(RIGHT)),
  side: icon(LEFT + RIGHT),
  diff: icon('<rect x="2" y="1.5" width="12" height="13" rx="1.5"/><path d="M8 4v4M6 6h4M6 11.5h4"/>'),
  overlay: icon('<rect x="1.5" y="1.5" width="9" height="9" rx="1"/><rect x="5.5" y="5.5" width="9" height="9" rx="1"/>'),
  fit: icon('<path d="M1.5 3v10M14.5 3v10M4 8h8M6 6 4 8l2 2M10 6l2 2-2 2"/>'),
  previous: icon('<path d="m10 3.5-4.5 4.5 4.5 4.5"/>'),
  next: icon('<path d="m6 3.5 4.5 4.5-4.5 4.5"/>'),
  close: icon('<path d="m4 4 8 8M12 4l-8 8"/>'),
  open: icon('<path d="m4 6 4 4 4-4"/>'),
  menu: icon('<path d="M1.5 3.5h13M1.5 8h13M1.5 12.5h13"/>'),
  all: icon('<rect x="2" y="2" width="4.5" height="4.5" rx="1"/><rect x="9.5" y="2" width="4.5" height="4.5" rx="1"/><rect x="2" y="9.5" width="4.5" height="4.5" rx="1"/><rect x="9.5" y="9.5" width="4.5" height="4.5" rx="1"/>'),
  changed: icon('<circle cx="8" cy="8" r="3.5" fill="currentColor"/>'),
  added: icon('<path d="M8 3v10M3 8h10"/>'),
  removed: icon('<path d="M3 8h10"/>'),
  pullRequest: icon('<circle cx="4" cy="3.5" r="1.75"/><circle cx="4" cy="12.5" r="1.75"/><circle cx="12" cy="12.5" r="1.75"/><path d="M4 5.25v5.5M12 10.75V6a2.5 2.5 0 0 0-2.5-2.5H8M9.5 1.5l-2 2 2 2"/>'),
  code: icon('<path d="m5 4.5-3.5 3.5 3.5 3.5M11 4.5l3.5 3.5-3.5 3.5M9.25 2.5l-2.5 11"/>'),
  github: '<svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>',
  commit: icon('<circle cx="8" cy="8" r="2.75"/><path d="M1 8h4.25M10.75 8H15"/>')
};

// src/style.ts
var THEME = `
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
`;

// src/page.ts
var escapeHtml = (value) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
var GITHUB = /^github\.com\/[\w.-]+\/[\w.-]+$/i;
var githubLinks = ({ identity, pullRequest, baseSha, headSha }) => {
  if (!GITHUB.test(identity)) return [];
  const repository = `https://${identity}`;
  const changes = pullRequest !== void 0 && Number.isInteger(pullRequest) && pullRequest > 0 ? [
    { icon: ICONS.pullRequest, label: `PR #${pullRequest}`, href: `${repository}/pull/${pullRequest}` },
    { icon: ICONS.code, label: "\u30B3\u30FC\u30C9\u306E\u5DEE\u5206", href: `${repository}/pull/${pullRequest}/files` }
  ] : [{ icon: ICONS.code, label: "\u30B3\u30FC\u30C9\u306E\u5DEE\u5206", href: `${repository}/compare/${baseSha}...${headSha}` }];
  return [...changes, { icon: ICONS.commit, label: `\u30B3\u30DF\u30C3\u30C8 ${headSha.slice(0, 7)}`, href: `${repository}/commit/${headSha}` }];
};
var COUNTS = [
  { status: "changed", label: "\u5909\u66F4" },
  { status: "added", label: "\u8FFD\u52A0" },
  { status: "removed", label: "\u524A\u9664" }
];
var countsOf = ({ screens }) => {
  const counts = COUNTS.map(({ status, label }) => ({
    status,
    label,
    count: screens.filter((screen) => screen.status === status).length
  })).filter(({ count }) => count > 0);
  if (counts.length === 0) return '<span class="count">\u5909\u66F4\u306A\u3057</span>';
  return counts.map(({ status, label, count }) => `<span class="count ${status}">${label} ${count}</span>`).join("");
};
var placeOf = ({ repository, pullRequest, branch, headSha }) => `${repository} \xB7 ${pullRequest === void 0 ? branch || headSha.slice(0, 7) : `PR #${pullRequest}`}`;
var savedAtOf2 = ({ savedAt }) => `<time datetime="${escapeHtml(savedAt)}">${escapeHtml(new Date(savedAt).toLocaleString("ja-JP"))}</time>`;
var listItem = (entry, selected) => {
  const id = basename(entry.dir);
  if ("error" in entry) {
    return `<li class="broken"><b>${escapeHtml(id)}</b><span class="sub">\u8AAD\u3081\u307E\u305B\u3093: ${escapeHtml(entry.error)}</span></li>`;
  }
  const { run } = entry;
  return `<li><a href="/runs/${encodeURIComponent(id)}" data-id="${escapeHtml(id)}"${id === selected ? ' aria-current="page"' : ""}>
<b>${escapeHtml(run.title)}</b>
<span class="sub place">${escapeHtml(placeOf(run))}</span>
<span class="sub meta">${countsOf(run)}${savedAtOf2(run)}<span class="badge" hidden>\u65B0\u7740</span></span>
</a></li>`;
};
var STYLE2 = `${THEME}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
body {
  display: flex;
  flex-direction: column;
  height: 100dvh;
  margin: 0;
  overflow: hidden;
  background: var(--bg);
  color: var(--text);
  font: 14px/1.5 ui-sans-serif, system-ui, "Hiragino Sans", "Noto Sans JP", sans-serif;
}
h1, p { margin: 0; font: inherit; }
button { padding: 0; border: 0; background: none; color: inherit; font: inherit; cursor: pointer; }
a { color: var(--accent); }
svg { display: block; flex: none; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }
.sub { color: var(--muted); font-size: 12px; }
.meta { display: flex; flex-wrap: wrap; gap: 0 12px; align-items: center; }
time { font-variant-numeric: tabular-nums; }
.count::before { content: ""; display: inline-block; width: 8px; height: 8px; margin-right: 4px; border-radius: 50%; background: var(--muted); }
.count.changed::before { background: var(--changed); }
.count.added::before { background: var(--added); }
.count.removed::before { background: var(--removed); }

header { display: flex; flex: none; gap: 8px 24px; align-items: center; justify-content: space-between; padding: 8px 16px 8px 8px; border-bottom: 1px solid var(--line); }
header[inert] { background: var(--bg); filter: brightness(0.4); }
h1 { min-width: 0; }
.switch { display: flex; gap: 12px; align-items: center; max-width: 100%; padding: 4px 8px 4px 12px; border-radius: 8px; text-align: left; }
.switch:hover, .switch[aria-expanded="true"] { background: var(--well); }
.switch > span { display: grid; min-width: 0; }
.switch b, .switch .sub { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.switch b { font-size: 16px; }
.switch .meta { display: block; }
.switch .meta > * + * { margin-left: 12px; }
.switch svg { color: var(--muted); }
#new-count { flex: none; padding: 0 8px; border-radius: 999px; background: var(--accent); color: var(--bg); font-size: 12px; font-weight: 600; }
.links { display: flex; flex: none; gap: 4px; align-items: center; }
.links span { margin-right: 4px; }
.links a { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 8px; color: var(--muted); }
.links a:hover { background: var(--well); color: var(--text); }

#runs {
  position: fixed;
  z-index: 2;
  top: calc(var(--top, 64px) + 4px);
  left: 8px;
  width: min(480px, calc(100vw - 16px));
  max-height: min(640px, calc(100dvh - var(--top, 64px) - 16px));
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--bg);
  box-shadow: 0 16px 48px rgb(0 0 0 / 0.24);
}
#runs ul { margin: 0; padding: 8px; list-style: none; }
#runs a, .broken { display: grid; padding: 8px 12px; border-radius: 8px; color: var(--text); text-decoration: none; overflow-wrap: anywhere; }
#runs a:hover, #runs a[aria-current] { background: var(--well); }
#runs a[aria-current] b { color: var(--accent); }
.badge { color: var(--accent); font-weight: 600; }
.backdrop { position: fixed; z-index: 1; inset: 0; }

main { display: flex; flex: 1; flex-direction: column; min-height: 0; }
iframe { flex: 1; width: 100%; min-height: 0; border: 0; }
.notice { padding: 24px 24px 0; }
h1.notice { font-size: 16px; font-weight: 600; }
p.notice { max-width: 640px; color: var(--muted); }
.toast {
  position: fixed;
  z-index: 1;
  right: 16px;
  bottom: 16px;
  display: flex;
  gap: 12px;
  align-items: start;
  max-width: min(440px, calc(100vw - 32px));
  padding: 12px 12px 12px 16px;
  border-radius: 12px;
  background: var(--text);
  color: var(--bg);
  box-shadow: 0 12px 32px rgb(0 0 0 / 0.24);
  overflow-wrap: anywhere;
}
.toast:not(:has(#status > *)) { display: none; }
#status { display: grid; gap: 4px; min-width: 0; }
.toast a, #status button { justify-self: start; color: inherit; font-weight: 600; text-decoration: underline; }
.toast > button { padding: 4px; border-radius: 4px; }
.toast :focus-visible { outline-color: currentColor; }
@media (max-width: 799.98px) {
  header { gap: 4px; padding: 8px; }
  .links { gap: 0; }
  .links span { margin: 0; }
}
@media (pointer: coarse) {
  .links a, .toast > button { display: grid; place-items: center; width: 44px; height: 44px; }
}
`;
var SCRIPT = `
const list = document.getElementById('run-list')
const status = document.getElementById('status')
const toggle = document.querySelector('.switch')
const nav = document.getElementById('runs')
const backdrop = document.querySelector('.backdrop')
const newCount = document.getElementById('new-count')
const NEW_KEY = 'github-vrt:new'
const baseTitle = document.title
const current = document.querySelector('iframe') ? location.pathname.split('/')[2] : undefined

const setOpen = (open) => {
  nav.hidden = !open
  backdrop.hidden = !open
  toggle.setAttribute('aria-expanded', String(open))
  if (open) list.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
}
toggle.addEventListener('click', () => setOpen(nav.hidden))
backdrop.addEventListener('click', () => {
  setOpen(false)
  if (header.inert) frame.focus()
})
const header = document.querySelector('header')
const frame = document.querySelector('iframe')
const closeViewer = () => frame.contentWindow.postMessage({ close: true }, '*')
const focusControls = () => (header.inert ? frame : toggle).focus()
addEventListener('message', ({ source, data }) => {
  if (frame && source === frame.contentWindow) header.inert = data?.viewer === true
})
addEventListener('click', ({ target }) => {
  if (header.inert && target === document.body) closeViewer()
})
addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return
  if (nav.hidden) return header.inert && closeViewer()
  setOpen(false)
  focusControls()
})
new ResizeObserver(() => {
  document.documentElement.style.setProperty('--top', header.offsetHeight + 'px')
}).observe(header)

const UNITS = [['day', 86400], ['hour', 3600], ['minute', 60]]
const relative = new Intl.RelativeTimeFormat('ja-JP', { numeric: 'auto' })
const describeTime = (date) => {
  const seconds = (Date.now() - date) / 1000
  const [unit, size] = UNITS.find(([, length]) => seconds >= length) ?? []
  return unit ? relative.format(-Math.floor(seconds / size), unit) : '\u305F\u3063\u305F\u4ECA'
}
const showTimes = () => {
  for (const time of document.querySelectorAll('time')) {
    const date = new Date(time.dateTime)
    time.textContent = describeTime(date)
    time.title = date.toLocaleString('ja-JP')
  }
}
setInterval(showTimes, 60000)

const fresh = new Set(JSON.parse(sessionStorage.getItem(NEW_KEY) ?? '[]'))
const linkOf = (id) => [...list.querySelectorAll('a')].find((link) => link.dataset.id === id)

const decorate = () => {
  for (const link of list.querySelectorAll('a')) {
    link.querySelector('.badge').hidden = !fresh.has(link.dataset.id)
    if (link.dataset.id === current) link.setAttribute('aria-current', 'page')
    if (link.dataset.id !== current) link.removeAttribute('aria-current')
  }
  showTimes()
  const count = [...fresh].filter(linkOf).length
  document.title = count > 0 ? '(' + count + ') ' + baseTitle : baseTitle
  newCount.hidden = count === 0
  newCount.textContent = '\u65B0\u7740 ' + count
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

const notices = new Map()
const notify = (key, ...elements) => {
  if (elements.length > 0) notices.set(key, elements)
  if (elements.length === 0) notices.delete(key)
  status.replaceChildren(...[...notices.values()].flat())
}
document.querySelector('.toast > button').addEventListener('click', () => {
  notices.clear()
  notify('news')
  focusControls()
})

const announceNews = () => {
  const links = [...list.querySelectorAll('a')].filter((link) => fresh.has(link.dataset.id))
  if (links.length === 0) return notify('news')
  if (links.length === 1) {
    const link = textElement('a', '\u958B\u304F')
    link.href = links[0].getAttribute('href')
    return notify('news', textElement('span', '\u65B0\u3057\u3044\u6BD4\u8F03: ' + links[0].querySelector('b').textContent), link)
  }
  const button = textElement('button', '\u4E00\u89A7\u3092\u898B\u308B')
  button.type = 'button'
  button.addEventListener('click', () => {
    notify('news')
    setOpen(true)
    links[0].focus()
  })
  notify('news', textElement('span', '\u65B0\u3057\u3044\u6BD4\u8F03 ' + links.length + ' \u4EF6'), button)
}

const refresh = async (announced) => {
  const template = document.createElement('template')
  template.innerHTML = await (await fetch(location.pathname)).text()
  const next = template.content.getElementById('run-list')
  if (!next) return
  const known = new Set(idsIn(list))
  const added = idsIn(next).filter((id) => id !== current && (id === announced || !known.has(id)))
  const focused = list.contains(document.activeElement) ? document.activeElement.dataset.id : undefined
  list.replaceChildren(...next.children)
  if (focused) linkOf(focused)?.focus({ preventScroll: true })
  added.forEach((id) => fresh.add(id))
  remember()
  decorate()
  if (added.length > 0) announceNews()
  if (current && !linkOf(current)) notify('gone', textElement('span', '\u3053\u306E\u6BD4\u8F03\u306F\u4E00\u89A7\u304B\u3089\u6D88\u3048\u307E\u3057\u305F\u3002\u65B0\u3057\u3044\u7D50\u679C\u306B\u7F6E\u304D\u63DB\u308F\u3063\u305F\u304B\u3001\u4FDD\u5B58\u306E\u4E0A\u9650\u3092\u8D85\u3048\u307E\u3057\u305F'))
}

const source = new EventSource('/events')
const queue = { last: Promise.resolve() }
const enqueueRefresh = (announced) => {
  queue.last = queue.last.then(() => refresh(announced)).catch(() => {})
}
const connection = { timer: undefined }
source.addEventListener('open', () => {
  clearTimeout(connection.timer)
  connection.timer = undefined
  notify('stopped')
  enqueueRefresh()
})
source.addEventListener('run', ({ data }) => enqueueRefresh(data))
source.addEventListener('error', () => {
  connection.timer ??= setTimeout(() => {
    notify('stopped', textElement('span', '\u4E00\u89A7\u753B\u9762\u306E\u30B5\u30FC\u30D0\u30FC\u304C\u6B62\u307E\u3063\u3066\u3044\u307E\u3059\u3002\u6B21\u306E\u6BD4\u8F03\u306E\u3068\u304D\u306B\u3001\u3053\u306E\u753B\u9762\u304C\u3064\u306A\u304C\u308A\u76F4\u3059\u304B\u3001\u65B0\u3057\u3044\u753B\u9762\u304C\u958B\u304D\u307E\u3059'))
  }, 10000)
})
source.addEventListener('retire', () => {
  source.close()
  notify('retired', textElement('span', '\u958B\u3044\u3066\u3044\u308B\u753B\u9762\u304C\u591A\u3044\u305F\u3081\u3001\u3053\u306E\u753B\u9762\u306E\u81EA\u52D5\u66F4\u65B0\u3092\u6B62\u3081\u307E\u3057\u305F\u3002\u518D\u8AAD\u307F\u8FBC\u307F\u3059\u308B\u3068\u518D\u958B\u3057\u307E\u3059'))
})
`;
var EMPTY_SCRIPT = `
new EventSource('/events').addEventListener('run', () => location.replace('/'))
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
var renderPage = ({ entries, nonce, selected, notice }) => {
  const id = selected && basename(selected.dir);
  const title = selected?.run.title ?? "VRT";
  const links = selected ? githubLinks(selected.run).map(({ icon: icon2, label, href }) => {
    const name = escapeHtml(`GitHub \u3067\u958B\u304F: ${label}`);
    return `<a href="${escapeHtml(href)}" target="_blank" rel="noreferrer" aria-label="${name}" title="${name}">${icon2}</a>`;
  }).join("") : "";
  const content = id ? `<iframe src="/runs/${id}/report#title" sandbox="allow-scripts" title="${escapeHtml(`${title} \u306E\u6BD4\u8F03\u30EC\u30DD\u30FC\u30C8`)}"></iframe>` : `<p class="notice">${escapeHtml(notice ?? "")}</p>`;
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
  const details = selected ? `<span class="sub meta"><span>${escapeHtml(placeOf(selected.run))}</span>${countsOf(selected.run)}${savedAtOf2(selected.run)}</span>` : "";
  const heading = selected ? title : "\u6BD4\u8F03\u3092\u9078\u3076";
  return shell(
    nonce,
    title,
    `<header>
<h1><button type="button" class="switch" aria-controls="runs" aria-expanded="false" title="${escapeHtml(heading)}">
<span><b>${escapeHtml(heading)}</b>${details}</span><span id="new-count" hidden></span>${ICONS.open}
</button></h1>
<p class="links">${links && `<span title="GitHub">${ICONS.github}</span>`}${links}</p>
</header>
<nav id="runs" aria-label="\u6BD4\u8F03\u306E\u4E00\u89A7" hidden><ul id="run-list">${entries.map((entry) => listItem(entry, id)).join("")}</ul></nav>
<div class="backdrop" hidden></div>
<main>${content}</main>
<div class="toast"><div id="status" role="status"></div><button type="button" aria-label="\u901A\u77E5\u3092\u9589\u3058\u308B">${ICONS.close}</button></div>
<script nonce="${nonce}">${SCRIPT}</script>`
  );
};

// src/serve.ts
var PORTS = [47831, 47832, 47833, 47834, 47835];
var STALE_CHECKS = 3;
var STALE_INTERVAL_MS = 50;
var OPENING_MS = 10 * 1e3;
var RECONNECT_MS = 1e3;
var SETTLE_MS = Number(process.env.GITHUB_VRT_SETTLE_MS) || 2 * RECONNECT_MS;
var HEARTBEAT_MS = 25 * 1e3;
var MAX_STREAMS = 4;
var IDLE_MS = Number(process.env.GITHUB_VRT_IDLE_MS) || 30 * 60 * 1e3;
var HOSTS = ["claude-vrt.localhost", "localhost", "127.0.0.1", "[::1]"];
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
var readBody = async (request) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString();
};
var runEvent = (id) => `event: run
data: ${id}

`;
var Viewer = class {
  streams = /* @__PURE__ */ new Set();
  undelivered = /* @__PURE__ */ new Set();
  port;
  stop;
  settled = sleep(SETTLE_MS);
  openingUntil = 0;
  idle;
  constructor(port, stop) {
    this.port = port;
    this.stop = stop;
    this.touch();
    setInterval(() => this.streams.forEach((stream) => stream.write(":\n\n")), HEARTBEAT_MS);
  }
  handlePublic(request, response) {
    this.touch();
    if (!this.isTrusted(request)) return send(response, 403);
    if (request.method !== "GET") return send(response, 405, { Allow: "GET" });
    if (!request.url?.startsWith("/")) return send(response, 404);
    const { pathname } = new URL(`http://localhost${request.url}`);
    if (pathname === "/events") return this.subscribe(response);
    if (pathname === "/") return this.showLatest(response);
    const [, id, report] = /^\/runs\/([^/]+)(\/report)?$/.exec(pathname) ?? [];
    if (!id) return send(response, 404);
    return report ? this.showReport(id, response) : this.showRun(id, response);
  }
  async handleControl(request, response) {
    this.touch();
    const route = `${request.method} ${request.url}`;
    if (route === "GET /status") return sendJson(response, { version: VERSION, port: this.port });
    if (route === "POST /shutdown") {
      response.on("finish", this.stop);
      return send(response, 204);
    }
    if (route === "POST /launch-failed") {
      this.openingUntil = 0;
      return send(response, 204);
    }
    if (route !== "POST /announce") return send(response, 404);
    const { id } = JSON.parse(await readBody(request));
    if (typeof id !== "string" || !RUN_ID.test(id)) return send(response, 400);
    return sendJson(response, await this.announce(id));
  }
  /** ほかの Web サイトからの要求を拒む。リンクをたどって画面を開くことだけは許す。 */
  isTrusted({ headers }) {
    if (!HOSTS.some((host) => headers.host === `${host}:${this.port}`)) return false;
    const site = headers["sec-fetch-site"];
    return site === void 0 || site === "same-origin" || site === "none" || headers["sec-fetch-dest"] === "document";
  }
  async announce(id) {
    if (this.streams.size === 0) await this.settled;
    if (this.streams.size > 0) {
      this.streams.forEach((stream) => stream.write(runEvent(id)));
      return { state: "delivered" };
    }
    if (Date.now() < this.openingUntil) {
      this.undelivered.add(id);
      return { state: "queued" };
    }
    this.openingUntil = Date.now() + OPENING_MS;
    return { state: "unopened", url: `http://${HOSTS[0]}:${this.port}/runs/${id}` };
  }
  subscribe(response) {
    if (this.streams.size >= MAX_STREAMS) {
      const [oldest] = this.streams;
      this.streams.delete(oldest);
      oldest.end("event: retire\ndata: retire\n\n");
    }
    response.writeHead(200, { ...COMMON_HEADERS, "Content-Type": "text/event-stream" });
    response.write(`retry: ${RECONNECT_MS}

`);
    this.undelivered.forEach((id) => response.write(runEvent(id)));
    this.undelivered.clear();
    this.streams.add(response);
    this.openingUntil = 0;
    response.on("close", () => {
      this.streams.delete(response);
      if (this.streams.size === 0) this.settled = sleep(SETTLE_MS);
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
var claimPort = async (servers, [port, ...rest]) => {
  if (port === void 0) throw new Error("\u7A7A\u3044\u3066\u3044\u308B\u30DD\u30FC\u30C8\u304C\u3042\u308A\u307E\u305B\u3093");
  if (await listenOnLoopback(servers, port)) return port;
  return claimPort(servers, rest);
};
var identityOf = (file) => {
  const stats = statSync(file, { throwIfNoEntry: false });
  return stats && `${stats.ino}:${stats.birthtimeMs}:${stats.ctimeMs}`;
};
var isRefused = (path) => new Promise((done) => {
  const client = connect({ path });
  client.on("connect", () => {
    client.destroy();
    done(false);
  });
  client.on("error", (error) => done(error.code === "ECONNREFUSED"));
});
var isAbandoned = async (path, identity, checks = STALE_CHECKS) => {
  if (checks === 0) return identityOf(path) === identity;
  if (!await isRefused(path)) return false;
  await sleep(STALE_INTERVAL_MS);
  return isAbandoned(path, identity, checks - 1);
};
var claimSocket = async (server, path) => {
  if (await listen(server, { path })) return true;
  const identity = identityOf(path);
  if (identity === void 0) return claimSocket(server, path);
  if (!await isAbandoned(path, identity)) return false;
  rmSync(path, { force: true });
  return claimSocket(server, path);
};
async function main() {
  process.umask(63);
  const root = resolve2(stateDir());
  mkdirSync(root, { recursive: true, mode: 448 });
  chmodSync(root, 448);
  const socket = socketPath();
  const control = createServer();
  const starting = (_, response) => send(response, 503);
  control.on("request", starting);
  if (!await claimSocket(control, socket)) process.exit(0);
  chmodSync(socket, 384);
  const identity = identityOf(socket);
  const stop = () => {
    if (identityOf(socket) === identity) rmSync(socket, { force: true });
    process.exit(0);
  };
  for (const signal of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(signal, stop);
  const servers = { ipv4: createServer(), ipv6: createServer() };
  const port = await claimPort(servers, PORTS).catch((error) => {
    rmSync(socket, { force: true });
    throw error;
  });
  const viewer = new Viewer(port, stop);
  const fail = (response) => response.headersSent ? response.end() : send(response, 500);
  for (const server of Object.values(servers)) {
    server.on("request", (request, response) => {
      try {
        viewer.handlePublic(request, response);
      } catch {
        fail(response);
      }
    });
  }
  control.off("request", starting);
  control.on("request", (request, response) => {
    viewer.handleControl(request, response).catch(() => fail(response));
  });
}
await main();
