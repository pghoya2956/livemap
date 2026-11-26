#!/usr/bin/env bash
# tarball 스모크: 팩을 저장소 밖 임시 폴더(공백·한글 포함)의 픽스처 프로젝트에 설치하고 모든 명령을 node_modules/.bin/livemap으로 부른다.
# 필요: Playwright chromium 브라우저(npx playwright install chromium). PLAYWRIGHT_VERSION으로 설치 버전을 바꾼다.
# 화면 단계(예산, 하위 화면 콘솔 0, SC-9 경로 변경, 클릭 경로)는 실패해도 다음 단계를 계속 돌리고, 끝에 실패한 단계를 모아 exit 1이다.
# 하위 화면 방문과 클릭 경로 크롤은 저장소의 scripts/route-crawl.mjs·scripts/click-targets.json을 쓴다(팩에는 없다).
set -euo pipefail
cd "$(dirname "$0")/.."
REPO=$PWD
PW=${PLAYWRIGHT_VERSION:-$(node -p 'require("./package.json").devDependencies["@playwright/test"]')}
T=$(mktemp -d "${TMPDIR:-/tmp}/livemap 스모크 검증.XXXXXX")
PIDS=()
cleanup() { for p in ${PIDS[@]+"${PIDS[@]}"}; do kill "$p" 2>/dev/null || true; done; rm -rf "$T"; }
trap cleanup EXIT
step() { echo "== $*"; }
FAILED=()
# 실패해도 계속하는 단계. if 조건 문맥이라 안쪽 명령이 실패해도 set -e로 멈추지 않는다.
soft() { local name=$1; shift; step "$name"; if "$@"; then :; else echo "실패: $name"; FAILED+=("$name"); fi; }
# 프로젝트 폴더에서 livemap serve를 뒤에 띄운다: bg_serve <프로젝트> <포트> [--static <폴더>]
bg_serve() { local dir=$1 port=$2; shift 2; (cd "$dir" && exec node_modules/.bin/livemap serve --port "$port" "$@" >"$T/serve-$port.log" 2>&1) & PIDS+=($!); }
CRAWL="$REPO/scripts/route-crawl.mjs"; TARGETS="$REPO/scripts/click-targets.json"

npm pack --pack-destination "$T" >/dev/null 2>&1
TGZ=$(ls "$T"/pghoya2956-livemap-*.tgz)
mkdir "$T/p" && cp -R "$REPO/test/fixtures/mini/." "$T/p/" && cd "$T/p"
npm i --no-save --no-audit --no-fund "$TGZ" "@playwright/test@$PW" >/dev/null
L=node_modules/.bin/livemap

step "playwright 한 벌"
n=$(npm ls @playwright/test --all --parseable | grep -c 'node_modules/@playwright/test$'); [ "$n" = 1 ]

step "check: exit 1과 픽스처의 의도된 오류"
set +e; "$L" check > "$T/check.txt"; code=$?; set -e
[ "$code" = 1 ] || { cat "$T/check.txt"; echo "check exit $code"; exit 1; }
grep -qF '라우트 없음: /nope' "$T/check.txt"

step "--version"
[ "$("$L" --version)" = "$(node -p "require('$REPO/package.json').version")" ]

step "build · export"
"$L" build
"$L" export "$T/site"

CFG=node_modules/@pghoya2956/livemap/budget/playwright.config.mjs
budget_serve() { npx --no playwright test --config "$CFG" && test -f map/.out/overview-1440.png; }
soft "예산: serve" budget_serve
budget_static() { LIVEMAP_BUDGET_STATIC="$T/site" npx --no playwright test --config "$CFG"; }
soft "예산: serve --static" budget_static

# 하위 화면 방문기: 클릭 대상 표의 라우트 패턴 중 개요 밖 패턴의 모든 개체 주소를 연다.
#   console: 방문마다 콘솔 오류·CSP 위반 0, 화면 루트(data-screen) 있음
#   sc9 <여정 파일> <로드맵 파일>: 더해 프로젝트 문구([data-text="project"]) 밖 글자에 "여정"·"장면" 0, 화면에 설정한 두 경로가 보이고 기본 경로는 없음
cat > "$T/subscreens.mjs" <<'JS'
import { readFileSync } from 'node:fs';
const [crawl, targetsPath, url, mode, semantic, roadmap] = process.argv.slice(2);
const { launchBrowser, openCrawlContext, fetchJson, buildRouteIndex, visitHash } = await import(crawl);
const base = url.endsWith('/') ? url : `${url}/`;
const served = await fetchJson(`${base}data/overview.json`), data = await fetchJson(`${base}data/data.json`);
const targets = JSON.parse(readFileSync(targetsPath, 'utf8'));
const ctx = buildRouteIndex(targets, [{ name: 'data.json', data }, { name: 'overview.json', data: served }]);
const hashes = ctx.routes.filter((r) => r.screen !== 'overview')
  .flatMap((r) => ctx.entities.get(r.pattern).tuples.map((t) => r.pattern.replace(/<([^>]+)>/g, (_, n) => t[n])));
const browser = await launchBrowser(base);
const problems = []; let all = '';
try {
  const { page, log } = await openCrawlContext(browser, { generatedAt: served.generatedAt });
  await page.goto(base); await page.waitForSelector('.panel', { timeout: 15000 });
  for (const h of hashes) {
    const v = await visitHash(page, log, ctx, h);
    if (v.errors.length || v.csp.length) problems.push(`${h} 콘솔 ${JSON.stringify([...v.errors, ...v.csp]).slice(0, 200)}`);
    if (!v.screenAttr) problems.push(`${h} data-screen 없음`);
    if (mode !== 'sc9') continue;
    const t = await page.evaluate(() => { const c = document.getElementById('root').cloneNode(true); c.querySelectorAll('[data-text="project"]').forEach((e) => e.remove()); return { engine: c.textContent, full: document.getElementById('root').textContent }; });
    const words = t.engine.match(/여정|장면/g);
    if (words) problems.push(`${h} 엔진 문자열 ${[...new Set(words)].join('·')}`);
    all += `\n${t.full}`;
  }
  if (mode === 'sc9') {
    for (const p of [semantic, roadmap]) if (!all.includes(p)) problems.push(`설정 경로가 화면에 없음: ${p}`);
    for (const p of ['map/semantic/journeys.json', 'tasks/roadmap.md']) if (all.includes(p)) problems.push(`기본 경로가 화면에 있음: ${p}`);
  }
} finally { await browser.close(); }
console.log(`${mode}: 방문 ${hashes.length}, 문제 ${problems.length}`);
for (const p of problems.slice(0, 20)) console.log(`  ${p}`);
process.exit(problems.length ? 1 : 0);
JS

bg_serve "$T/p" 4185
subscreens_console() { node "$T/subscreens.mjs" "$CRAWL" "$TARGETS" http://127.0.0.1:4185/map/ console; }
soft "하위 화면 콘솔 0" subscreens_console

# SC-9: semantic·roadmap.file을 기본값과 다른 경로로 옮긴 복사본
cp -R "$T/p" "$T/p9" && cd "$T/p9"
mkdir -p map/features docs/plan && mv map/semantic/journeys.json map/features/journeys.json && mv tasks/roadmap.md docs/plan/roadmap.md
node -e 'const f="map/config.json",c=JSON.parse(require("fs").readFileSync(f,"utf8"));c.semantic="map/features/journeys.json";c.roadmap.file="docs/plan/roadmap.md";require("fs").writeFileSync(f,JSON.stringify(c,null,2))'
"$L" build >/dev/null
bg_serve "$T/p9" 4186
sc9() { node "$T/subscreens.mjs" "$CRAWL" "$TARGETS" http://127.0.0.1:4186/map/ sc9 map/features/journeys.json docs/plan/roadmap.md; }
soft "SC-9 경로 변경" sc9

# 클릭 경로(SC-14): 마일스톤 절을 더한 복사본에서 모든 라우트 패턴에 개체가 있게 한다. git 없는 폴더라 활동 0·캡처 없음 상태도 함께 본다.
cp -R "$T/p" "$T/pc" && cd "$T/pc"
node -e '
const fs = require("fs"), f = "tasks/roadmap.md";
let s = fs.readFileSync(f, "utf8");
s = s.replace("# 로드맵\n", "# 로드맵\n\n## 마일스톤: 스모크 묶음\n\n스모크 크롤이 마일스톤 경로를 방문하게 한다.\n\n- id: smoke-ms\n- 상태: 진행\n");
s = s.replace("- id: first\n", "- id: first\n- 마일스톤: smoke-ms\n");
fs.writeFileSync(f, s);'
"$L" build >/dev/null
"$L" export "$T/pc-site" >/dev/null
bg_serve "$T/pc" 4187
bg_serve "$T/pc" 4188 --static "$T/pc-site"
crawl_serve() { node "$CRAWL" --url http://127.0.0.1:4187/map/ --targets "$TARGETS"; }
crawl_static() { node "$CRAWL" --url http://127.0.0.1:4188/map/ --targets "$TARGETS"; }
soft "클릭 경로: serve" crawl_serve
soft "클릭 경로: serve --static" crawl_static

# 여러 저장소 워크스페이스(2.2.0): makeWorkspace 픽스처(상위 + 자식 app·svc, 각자 git 저장소, 상위 여정 0건)에 팩을 설치한다.
# 요약 줄의 저장소 수, 예산(serve, 여정 0건 skip), 클릭 경로(저장소 탭·작업 저장소 필터 포함), 저장소 탭 상황판 링크가 설정 board 인지 본다
step "워크스페이스: 픽스처와 팩 설치"
WS=$(node --input-type=module -e "const m = await import(process.argv[1]); console.log(await m.makeWorkspace({ dir: process.argv[2] }))" "$REPO/test/helpers/workspace-fixture.mjs" "$T")
(cd "$WS" && npm init -y >/dev/null && npm i --no-save --no-audit --no-fund "$TGZ" "@playwright/test@$PW" >/dev/null)

step "워크스페이스: build 요약 줄에 저장소 3 · 어긋남 0"
(cd "$WS" && "$L" build | tail -1 | grep -F ' · 저장소 3 · 어긋남 0')
ws_budget() { (cd "$WS" && npx --no playwright test --config "$CFG"); }
soft "워크스페이스: 예산(serve)" ws_budget
bg_serve "$WS" 4189
ws_crawl() { node "$CRAWL" --url http://127.0.0.1:4189/map/ --targets "$TARGETS"; }
soft "워크스페이스: 클릭 경로" ws_crawl
cat > "$T/ws-board.mjs" <<'JS'
const [crawl, url, want] = process.argv.slice(2);
const { launchBrowser, fetchJson } = await import(crawl);
await fetchJson(`${url}data/overview.json`);
const browser = await launchBrowser(url);
let ok = false;
try {
  const page = await browser.newPage();
  await page.goto(`${url}#/more/repos`);
  await page.waitForSelector('[data-repo]', { timeout: 15000 });
  const rows = await page.locator('[data-repo]').count();
  const href = await page.locator('[data-repo="app"] a[target=_blank]').getAttribute('href');
  console.log(`저장소 행 ${rows}, app 상황판 ${href}`);
  ok = rows === 3 && href === want;
} finally { await browser.close(); }
process.exit(ok ? 0 : 1);
JS
ws_board() { node "$T/ws-board.mjs" "$CRAWL" http://127.0.0.1:4189/map/ https://example.test/map/; }
soft "워크스페이스: 저장소 탭 상황판 링크" ws_board

# 빈 제품 축(2.3.0): 여정·화면·API가 없는 단일 저장소 픽스처(작업 폴더·장부·위키 결정만, 장부 한 행은 첫 칸에 작업 링크).
# 개요가 저장소·작업 패널을 그리고 저장소 표 아래 여정 안내 한 줄을 보이는지, 예산·클릭 경로가 통과하는지 본다.
# 이어 복사본에 로드맵 항목 하나를 더해 첫 자리가 마일스톤·로드맵 패널로 남고 진행 작업 분포가 빠지는지 패널 순서만 다시 본다(SC-3)
step "빈 제품 축: 단일 저장소 픽스처와 팩 설치"
EP="$T/empty-product"
mkdir "$EP" && cp -R "$REPO/test/fixtures/empty-product/." "$EP/"
gitc() { GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1 GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.com GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.com git -C "$@"; }
gitc "$EP" init -q -b main && gitc "$EP" add -A && gitc "$EP" commit -q -m "docs: 빈 제품 축 픽스처"
(cd "$EP" && npm init -y >/dev/null && npm i --no-save --no-audit --no-fund "$TGZ" "@playwright/test@$PW" >/dev/null && node_modules/.bin/livemap build >/dev/null)
cat > "$T/panel-order.mjs" <<'JS'
// 개요 패널 클래스 순서(.panel 둘째 클래스, 없으면 -)가 기대와 같고, 안내 글자가 주어지면 개요에 있는지 본다
const [crawl, url, want, hint] = process.argv.slice(2);
const { launchBrowser, fetchJson } = await import(crawl);
await fetchJson(`${url}data/overview.json`);
const browser = await launchBrowser(url);
let ok = false;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${url}#/overview`);
  await page.waitForSelector('main.grid .panel', { timeout: 15000 });
  const r = await page.evaluate(() => ({ order: [...document.querySelectorAll('main.grid .panel')].map((p) => p.classList[1] || '-').join(' '), text: document.querySelector('main.grid').innerText }));
  const hintOk = !hint || r.text.includes(hint);
  console.log(`패널 ${r.order}${hint ? ` · 안내 ${hintOk ? '있음' : '없음'}` : ''}`);
  ok = r.order === want && hintOk;
} finally { await browser.close(); }
process.exit(ok ? 0 : 1);
JS
ep_budget() { (cd "$EP" && npx --no playwright test --config "$CFG"); }
soft "빈 제품 축: 단일 저장소 예산(serve)" ep_budget
bg_serve "$EP" 4190
ep_crawl() { node "$CRAWL" --url http://127.0.0.1:4190/map/ --targets "$TARGETS"; }
soft "빈 제품 축: 단일 저장소 클릭 경로" ep_crawl
ep_order() { node "$T/panel-order.mjs" "$CRAWL" http://127.0.0.1:4190/map/ "repos spread changes work-tasks repo-trend signals ledger decisions" "여정 파일에 적으면 기능 패널로 돌아갑니다"; }
soft "빈 제품 축: 단일 저장소 패널 순서와 여정 안내" ep_order
cp -R "$EP" "$EP-roadmap" && cd "$EP-roadmap"
node -e 'const fs=require("fs"),f="map/config.json",c=JSON.parse(fs.readFileSync(f,"utf8"));c.adapters.push("roadmap");c.roadmap={file:"tasks/roadmap.md"};fs.writeFileSync(f,JSON.stringify(c,null,2));fs.writeFileSync("tasks/roadmap.md","# 로드맵\n\n## 첫 화면 세우기\n\n- id: first\n- 상태: 진행\n- 작업: 20260920-running\n")'
node_modules/.bin/livemap build >/dev/null
bg_serve "$EP-roadmap" 4191
ep_roadmap_order() { node "$T/panel-order.mjs" "$CRAWL" http://127.0.0.1:4191/map/ "ms repos changes work-tasks repo-trend signals ledger decisions"; }
soft "빈 제품 축: 단일 저장소 로드맵 복사본 패널 순서" ep_roadmap_order

# 분포 막대 회귀(2.3.1): 워크스페이스 export 의 overview.json 에 저장소 7개 합성 자료를 넣어 정적으로 띄우고,
# 1440×900 에서 진행 작업 분포 막대 수가 저장소 표 행 수와 같고(둘 다 「외 n」을 같은 값에서 센다) 세로 넘침이 없는지 본다.
# 2.3.0 되돌림(저장소 6개에서 막대 5개)을 픽스처 없이 재현하던 합성본 측정을 스모크 단계로 고정한 것이다
step "빈 제품 축: 저장소 7개 합성본 export"
(cd "$WS" && "$L" export "$T/ws-site7" >/dev/null)
node -e '
const fs = require("fs"), f = process.argv[1], o = JSON.parse(fs.readFileSync(f, "utf8"));
const names = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf"];
o.productEmpty = true;
o.repos = names.map((name, i) => ({ name, role: i ? null : "상위", build: "ok", commits: 10 * (7 - i), running: (i % 3) + 1, stepsLive: 0, stepsTotal: 0, drift: 0 }));
o.work = o.work || { tasks: [], ledger: [], decisions: [] };
o.work.tasks = names.flatMap((name, i) => Array.from({ length: (i % 3) + 1 }, (_, k) => ({ id: `${name}:2026010${k + 1}-t`, title: `${name} 작업 ${k + 1}`, stage: ["계획", "실행", "조사·기록"][k], date: "2026-01-0" + (k + 1), pnDone: k, pnOpen: 1, repo: name })));
fs.writeFileSync(f, JSON.stringify(o));' "$T/ws-site7/data/overview.json"
bg_serve "$WS" 4195 --static "$T/ws-site7"
cat > "$T/spread-bars.mjs" <<'JS'
// 진행 작업 분포 막대 수 = 저장소 표 행 수, 둘 다 1 이상, 세로 넘침 0 이하
const [crawl, url] = process.argv.slice(2);
const { launchBrowser, fetchJson } = await import(crawl);
await fetchJson(`${url}data/overview.json`);
const browser = await launchBrowser(url);
let ok = false;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${url}#/overview`);
  await page.waitForSelector('main.grid .panel.spread .bar', { timeout: 15000 });
  const r = await page.evaluate(() => ({
    bars: document.querySelectorAll('main.grid .panel.spread .bar').length,
    rows: document.querySelectorAll('main.grid .panel.repos a.row').length,
    barsMore: document.querySelector('main.grid .panel.spread .ph a.more')?.textContent?.trim() ?? '',
    rowsMore: document.querySelector('main.grid .panel.repos .ph a.more')?.textContent?.trim() ?? '',
    overflowY: document.documentElement.scrollHeight - window.innerHeight,
  }));
  console.log(`분포 막대 ${r.bars}(${r.barsMore || '외 없음'}) · 저장소 표 행 ${r.rows}(${r.rowsMore || '외 없음'}) · 넘침 ${r.overflowY}`);
  ok = r.bars >= 6 && r.bars === r.rows && r.barsMore === r.rowsMore && r.overflowY <= 0;
} finally { await browser.close(); }
process.exit(ok ? 0 : 1);
JS
spread_bars() { node "$T/spread-bars.mjs" "$CRAWL" http://127.0.0.1:4195/map/; }
soft "빈 제품 축: 저장소 7개 합성본 분포 막대" spread_bars

# 바깥 링크(2.4.0): mini 사본의 설정에 nav.links 셋(상대 둘, 바깥 하나)을 달고 budget.navItems 를 9 로 올린다.
# 예산(바깥 링크 절 포함)과 클릭 경로(표의 「상단 바 바깥 링크」 행)가 통과하는지 본다.
# 같은 export 의 자료 시각만 20시간 전으로 돌린 사본에서 예산의 바깥 링크 절을 한 번 더 잰다. 신선도 알약이 넓어진 묵은 자료에서도 판정이 같아야 한다(검사가 시각을 자료에 맞춰 고정한다).
# 이어 export 의 overview.json 에 긴 프로젝트 이름과 알약, 새 탭 링크 둘을 합성해 정적으로 띄우고 1440×900 에서 메뉴 여덟 항목이 한 줄인지 본다.
# 자리가 모자라면 메뉴 글자가 꺾이지 않고 프로젝트 이름이 말줄임으로 줄어야 한다(.top.has-ext 규칙). 이름이 일부 남고 가로로 넘치지 않는 구간에 합성본을 둔다
step "바깥 링크: mini 사본에 링크 셋"
cp -R "$T/p" "$T/pn" && cd "$T/pn"
node -e '
const fs = require("fs"), f = "map/config.json", c = JSON.parse(fs.readFileSync(f, "utf8"));
c.nav = { links: [{ label: "핸드북", href: "./handbook/" }, { label: "대시보드", href: "../dashboard/" }, { label: "문서", href: "https://docs.example.invalid/" }] };
c.budget.navItems = 9;
fs.writeFileSync(f, JSON.stringify(c, null, 2));'
"$L" build >/dev/null
node -e 'const l = JSON.parse(require("fs").readFileSync("map/.out/overview.json", "utf8")).navLinks; process.exit(l && l.length === 3 && l[2].external === true && !("external" in l[0]) ? 0 : 1)'
pn_budget() { (cd "$T/pn" && npx --no playwright test --config "$CFG"); }
soft "바깥 링크: 예산(serve)" pn_budget
bg_serve "$T/pn" 4192
pn_crawl() { node "$CRAWL" --url http://127.0.0.1:4192/map/ --targets "$TARGETS"; }
soft "바깥 링크: 클릭 경로" pn_crawl
"$L" export "$T/pn-site" >/dev/null
cp -R "$T/pn-site" "$T/pn-old"
node -e '
const fs = require("fs"), at = new Date(Date.now() - 20 * 3600 * 1000).toISOString();
for (const f of process.argv.slice(1)) { const o = JSON.parse(fs.readFileSync(f, "utf8")); o.generatedAt = at; fs.writeFileSync(f, JSON.stringify(o)); }' "$T/pn-old/data/overview.json" "$T/pn-old/data/data.json"
pn_budget_old() { (cd "$T/pn" && LIVEMAP_BUDGET_STATIC="$T/pn-old" npx --no playwright test --config "$CFG" -g 바깥); }
soft "바깥 링크: 20시간 묵은 정적 자료의 예산 절" pn_budget_old
node -e '
const fs = require("fs"), f = process.argv[1], o = JSON.parse(fs.readFileSync(f, "utf8"));
o.project = { name: "Customer Portal Platform", tagline: "고객 포털과 운영 도구", host: "https://customer-portal.internal.example.com" };
o.signals.deploy = "ok";
o.navLinks = ["가", "나"].map((ch, i) => ({ label: ch.repeat(4), href: "https://docs" + i + ".example.invalid/", external: true }));
fs.writeFileSync(f, JSON.stringify(o));' "$T/pn-site/data/overview.json"
bg_serve "$T/pn" 4193 --static "$T/pn-site"
cat > "$T/nav-one-line.mjs" <<'JS'
// 좁은 위쪽 바: 메뉴 항목(엔진 여섯 + 바깥 둘)의 글자가 꺾이지 않고 한 줄이며, 프로젝트 이름이 말줄임으로 줄되 일부는 남고, 페이지가 가로로 넘치지 않는지 본다.
// 옛 규칙(메뉴가 줄어드는 flex)에서는 같은 자료에서 여덟 항목이 모두 세 줄로 꺾인다
const [crawl, url] = process.argv.slice(2);
const { launchBrowser, fetchJson } = await import(crawl);
await fetchJson(`${url}data/overview.json`);
const browser = await launchBrowser(url);
let ok = false;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(`${url}#/overview`);
  await page.waitForSelector('.top.has-ext .nav a.ext', { timeout: 15000 });
  await page.evaluate(() => document.fonts.ready);
  const r = await page.evaluate(() => {
    // 자리가 모자라 글자가 꺾이면 모든 항목이 똑같이 두 줄이 된다. 항목끼리 비교하지 않고 한 줄 높이(줄 높이 + 위아래 여백)와 견준다
    const items = [...document.querySelectorAll('.nav a')].map((a) => {
      const cs = getComputedStyle(a), b = a.getBoundingClientRect();
      const line = (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.45) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      return { top: Math.round(b.top), wrapped: b.height > line + 1 };
    });
    const name = document.querySelector('.brand b');
    return { items: items.length, wrapped: items.filter((i) => i.wrapped).length, rows: new Set(items.map((i) => i.top)).size, nameCut: name.scrollWidth - name.clientWidth, nameShown: name.clientWidth, over: document.documentElement.scrollWidth - window.innerWidth };
  });
  console.log(`메뉴 항목 ${r.items}, 꺾인 항목 ${r.wrapped}, 줄 ${r.rows}, 이름 잘림 ${r.nameCut}px(남은 폭 ${r.nameShown}px), 가로 넘침 ${r.over}px`);
  ok = r.items === 8 && r.wrapped === 0 && r.rows === 1 && r.nameCut > 0 && r.nameShown >= 40 && r.over <= 0;
} finally { await browser.close(); }
process.exit(ok ? 0 : 1);
JS
pn_tight() { node "$T/nav-one-line.mjs" "$CRAWL" http://127.0.0.1:4193/map/; }
soft "바깥 링크: 좁은 위쪽 바 합성본 메뉴 한 줄" pn_tight

step "init 두 번(두 번째 무변경)"
mkdir "$T/e" && cd "$T/e" && npm init -y >/dev/null && npm i --no-save --no-audit --no-fund "$TGZ" >/dev/null
snap() { find . -path ./node_modules -prune -o -type f -print | sort | while IFS= read -r f; do shasum "$f"; done; }
node_modules/.bin/livemap init; snap > "$T/init1.txt"
node_modules/.bin/livemap init; snap > "$T/init2.txt"
diff "$T/init1.txt" "$T/init2.txt"
if [ ${#FAILED[@]} -gt 0 ]; then printf 'smoke: 실패 단계 %s\n' "${FAILED[@]}"; exit 1; fi
echo "smoke: ok"
