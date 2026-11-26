// 크롤러 회귀 검사: 개요에서 하위 화면으로 가면 화면이 data/data.json을 받는 동안 「불러오는 중…」(.boot)만 있고 [data-screen]이 없다.
// 크롤러가 그 사이에 재면 화면 없음·개체 없음으로 틀린다(재빌드 serve는 자료 요청마다 5초 지나면 빌드를 먼저 해서 응답이 수 초 늦다).
// data.json 응답을 늦춰 그 조건을 고정하고, 해시 방문(visitHash)과 개요 이동 요소 판정(checkOverviewTarget)이 화면이 그려진 뒤에 재는지 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../src/cli.mjs';
import { execFileSync } from 'node:child_process';
import { serve, DATA_FILES, OPTIONAL_DATA_FILES } from '../src/serve.mjs';
import { launchBrowser, openCrawlContext, fetchJson, buildRouteIndex, visitHash, checkOverviewTarget, KNOWN_EXPECT, whenHolds, whenFacts, openScreen, repoChipPick, rowsAllRepo, navLinksMatch } from '../scripts/route-crawl.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const TARGETS = join(HERE, '..', 'scripts', 'click-targets.json');
const DELAY = 1200; // 크롤러의 잠잠함 창(200ms)보다 충분히 길다

let dir, server, browser, page, log, ctx, served, targets, base, data;
test.before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'livemap 크롤러 검사-'));
  const root = join(dir, 'mini'), out = join(dir, 'out');
  cpSync(join(HERE, 'fixtures', 'mini'), root, { recursive: true });
  await build(root, out);
  // 화면은 ui/ 소스에서 바로 묶어 쓴다. 커밋된 site/ 를 쓰면 번들이 소스보다 낡았을 때 이 검사가 엉뚱하게 떨어진다
  // (site/ 는 통합 뒤 한 번만 다시 만든다). export 배치대로 site 폴더 하나에 화면과 data/ 를 모은다
  const siteDir = join(dir, 'site');
  execFileSync(process.execPath, [join(HERE, '..', 'scripts', 'build-ui.mjs'), siteDir], { stdio: 'ignore' });
  mkdirSync(join(siteDir, 'data'), { recursive: true });
  // 필수 셋과 있으면 쓰는 것(architecture.json·md)까지 옮긴다. 수준 토글이 architecture.json 을 받는다
  for (const f of DATA_FILES) cpSync(join(out, f), join(siteDir, 'data', f));
  for (const f of OPTIONAL_DATA_FILES) if (existsSync(join(out, f))) cpSync(join(out, f), join(siteDir, 'data', f));
  const say = console.log; console.log = () => {};
  try { server = serve({ root, out, port: 0, captures: join(root, 'map/captures'), static: siteDir, build: async () => {} }); await new Promise((r) => server.once('listening', r)); } finally { console.log = say; }
  base = `http://127.0.0.1:${server.address().port}/map/`;
  served = await fetchJson(`${base}data/overview.json`);
  data = await fetchJson(`${base}data/data.json`);
  targets = JSON.parse(readFileSync(TARGETS, 'utf8'));
  ctx = buildRouteIndex(targets, [{ name: 'data.json', data }, { name: 'overview.json', data: served }]);
  browser = await launchBrowser(base);
  ({ page, log } = await openCrawlContext(browser, { generatedAt: served.generatedAt }));
  await page.route('**/data/data.json', async (route) => { await new Promise((r) => setTimeout(r, DELAY)); await route.continue(); });
});
test.after(async () => {
  await browser?.close();
  await new Promise((r) => (server ? server.close(r) : r()));
  if (dir) rmSync(dir, { recursive: true, force: true });
});

test('크롤러: 자료가 늦게 와도 해시 방문은 화면이 그려진 뒤에 잰다', async () => {
  await page.goto(base); await page.waitForSelector('.panel', { timeout: 15000 });
  const v = await visitHash(page, log, ctx, '#/roadmap/first');
  assert.equal(v.screenAttr, true, `화면 루트가 있어야 한다: ${JSON.stringify(v)}`);
  assert.deepEqual(v.screen, ['roadmap']);
  assert.equal(v.pass, true, JSON.stringify(v));
});

test('크롤러: 자료가 늦게 와도 개요 이동 요소 판정은 화면이 그려진 뒤에 잰다', async () => {
  const target = targets.overview.find((t) => t.name === '마일스톤 패널 항목·뒤 마일스톤 행');
  assert.ok(target, '표에 그 행이 있어야 한다');
  const r = await checkOverviewTarget(page, log, ctx, target, { base, served, overviewOnly: false, budgetSel: targets.clickBudget[0] });
  assert.ok(r.navigations?.length >= 1, `이동이 한 번은 있어야 한다: ${JSON.stringify(r)}`);
  for (const n of r.navigations) assert.equal(n.pass, true, JSON.stringify(n));
  assert.equal(r.screenAttrMissing, 0);
  assert.equal(r.pass, true, JSON.stringify(r.checks));
});

// ---- P5-14: 클릭 경로 크롤(SC-18)이 「구조」 표를 실제로 판정한다 ----
// 표를 넣은 커밋이 크롤러를 함께 고치지 않아, 표가 쓰는 기대 키를 크롤러가 모른 채 그 행을 무조건 실패로 적었다.
// 아래 첫 검사가 그 어긋남을 다시 만들지 못하게 막는다 — 표의 모든 기대 키에 실제 확인이 있어야 한다.
test('SC-18 계약: 클릭 대상 표가 쓰는 기대 키는 모두 크롤러가 확인한다', () => {
  const rows = [...targets.overview, ...Object.values(targets.screens || {}).flatMap((s) => s.targets || [])];
  const used = new Set(rows.flatMap((t) => Object.keys(t.expect || {})));
  const missing = [...used].filter((k) => !KNOWN_EXPECT.has(k)).sort();
  assert.deepEqual(missing, [], `크롤러가 모르는 기대 키: ${missing.join(' · ')}`);
  // 반대쪽도 본다: 아무 행도 쓰지 않는 확인은 죽은 코드다
  const unused = [...KNOWN_EXPECT].filter((k) => !used.has(k)).sort();
  assert.deepEqual(unused, [], `표가 쓰지 않는 확인: ${unused.join(' · ')}`);
});

test('SC-18 when 판정: 구조 조건은 data.json 의 구조 절에서 읽는다', () => {
  const facts = whenFacts(served, data);
  assert.equal(whenHolds('architecture >= 1', facts), true);
  assert.equal(whenHolds('communities >= 1', facts), true);
  assert.equal(whenHolds('flows >= 1', facts), true);
  assert.equal(facts.communities, data.architecture.communities.length);
  assert.equal(facts.flows, data.architecture.flows.length);
  // 개요에서 읽던 조건은 그대로다
  assert.equal(facts.journeys.length, served.journeys.length);
  assert.equal(whenHolds('journeys >= 13', facts), served.journeys.length >= 13);
  // 구조 절이 없는 프로젝트(2.0.2 자료)는 세 조건이 모두 거짓이고 구조 표를 건너뛴다
  const none = whenFacts(served, { ...data, architecture: undefined });
  assert.deepEqual([whenHolds('architecture >= 1', none), whenHolds('communities >= 1', none), whenHolds('flows >= 1', none)], [false, false, false]);
  // data.json 을 못 받은 실행에서도 터지지 않는다
  assert.equal(whenHolds('architecture >= 1', whenFacts(served, null)), false);
});

test('SC-18 구조 표: 모든 행이 판정되고 실패가 없다', async () => {
  // 이 파일의 기본 page 는 data.json 응답을 늦추는 route 가 걸려 있다. 구조 표는 늦춤 없는 새 창에서 잰다
  const { ctx: bctx2, page: p2, log: log2 } = await openCrawlContext(browser, { generatedAt: served.generatedAt });
  const spec = targets.screens.architecture;
  const facts = whenFacts(served, data);
  const open = () => openScreen(p2, base, spec.hash, 'architecture');
  await open();
  const rows = [];
  for (const t of spec.targets) rows.push(await checkOverviewTarget(p2, log2, ctx, t, { base, served: facts, overviewOnly: false, budgetSel: targets.clickBudget[0], open, screen: 'architecture' }));
  await bctx2.close();
  const fails = rows.filter((r) => r.pass === false).map((r) => `${r.name}: ${r.reason || JSON.stringify(r.checks)}${r.unimplemented ? ` 미구현 ${r.unimplemented}` : ''}`);
  assert.deepEqual(fails, [], fails.join('\n'));
  assert.equal(rows.filter((r) => r.unimplemented?.length).length, 0, '미구현 기대 키가 남아 있다');
  // 조건이 맞는 행은 건너뛰지 않는다: 묶음 상자·길 패널 기능 목록은 mini 에도 자료가 있다
  const byName = Object.fromEntries(rows.map((r) => [r.name, r]));
  assert.equal(byName['묶음 개요 묶음 상자'].pass, true, JSON.stringify(byName['묶음 개요 묶음 상자']));
  assert.equal(byName['길 패널 기능 목록'].pass, true, JSON.stringify(byName['길 패널 기능 목록']));
  assert.equal(byName['층 배치 노드 상자'].pass, true, JSON.stringify(byName['층 배치 노드 상자']));
  // 초점 여섯째 단계(함수)가 표에서 실제로 밟힌다
  assert.equal(byName['층 배치 심볼 상자'].pass, true, JSON.stringify(byName['층 배치 심볼 상자']));
  assert.ok(rows.filter((r) => r.pass === true).length >= 10, `통과 행 ${rows.filter((r) => r.pass === true).length}`);
});

// ---- 2.3.0 빈 제품 축: 진행 중인 작업 저장소 칩(DEC-27) ----
// filtersRowsByKind 는 둘째 칩을 누르고 첫 태그 글자를 비교해 행 0건 저장소 칩·단계 태그가 있는 행에서 틀린다. 저장소 칩은 속성으로 판정한다
test('빈 축 SC-6 filtersRowsByRepo 칩 고르기: 건수 1 이상인 첫 저장소 칩, 전체 칩 제외, 0건·숨은 칩 건너뜀, 후보 없으면 -1', () => {
  const all = { repo: null, count: 3, shown: true };
  assert.equal(repoChipPick([all, { repo: '상위', count: 0, shown: true }, { repo: 'app', count: 2, shown: false }, { repo: 'svc', count: 1, shown: true }]), 3);
  assert.equal(repoChipPick([all, { repo: '상위', count: 2, shown: true }, { repo: 'app', count: 1, shown: true }]), 1);
  // 전체 칩만 건수가 있고 저장소 칩은 모두 0건이면 후보가 없다(크롤러는 실패로 적는다)
  assert.equal(repoChipPick([all, { repo: '상위', count: 0, shown: true }, { repo: 'app', count: 0, shown: true }]), -1);
  assert.equal(repoChipPick([]), -1);
});

test('빈 축 SC-6 filtersRowsByRepo 행 판정: 보이는 행이 하나 이상이고 모두 그 저장소 태그다', () => {
  assert.equal(rowsAllRepo('app', ['app', 'app']), true);
  assert.equal(rowsAllRepo('app', ['app', '상위']), false);
  // 태그 없는 행(빈 상태 문구 등)이 섞이면 실패다
  assert.equal(rowsAllRepo('app', ['app', null]), false);
  assert.equal(rowsAllRepo('app', []), false);
});

test('빈 축 SC-6 when 사실: productEmpty 는 개요 자료에 있으면 1, 없으면 0', () => {
  assert.equal('productEmpty' in served, false);
  assert.equal(whenFacts(served, data).productEmpty, 0);
  assert.equal(whenHolds('productEmpty == 1', whenFacts(served, data)), false);
  assert.equal(whenHolds('productEmpty == 1', whenFacts({ ...served, productEmpty: true }, data)), true);
});

// ---- 바깥 링크(2.4.0): 표의 linksFrom 기대는 화면의 a.ext 전부를 자료의 navLinks 와 순서대로 대조한다 ----
test('바깥 링크 linksFrom 판정: 주소와 순서가 자료와 같고, external 은 새 탭과 rel, 상대 주소는 target 없음, 글자는 라벨, aria-current 없음', () => {
  const want = [{ label: '핸드북', href: './handbook/' }, { label: '문서', href: 'https://docs.example.invalid/', external: true }];
  const got = [{ href: './handbook/', target: null, rel: null, text: '핸드북', current: null }, { href: 'https://docs.example.invalid/', target: '_blank', rel: 'noopener noreferrer', text: '문서 ↗', current: null }];
  const rel = ['noopener', 'noreferrer'];
  const ALL = { links: true, target: true, rel: true, labels: true, current: true };
  assert.deepEqual(navLinksMatch(want, got, rel), ALL);
  // 글자가 자료의 라벨과 다르면 실패: 라벨이 서로 바뀜, 새 탭 링크에 ↗ 없음, 상대 링크에 ↗ 있음
  assert.equal(navLinksMatch(want, [{ ...got[0], text: '문서' }, { ...got[1], text: '핸드북 ↗' }], rel).labels, false);
  assert.equal(navLinksMatch(want, [got[0], { ...got[1], text: '문서' }], rel).labels, false);
  assert.equal(navLinksMatch(want, [{ ...got[0], text: '핸드북 ↗' }, got[1]], rel).labels, false);
  // 바깥 링크는 화면(라우트)이 아니라 aria-current 를 달지 않는다
  assert.equal(navLinksMatch(want, [{ ...got[0], current: 'page' }, got[1]], rel).current, false);
  // 순서가 바뀌거나 수가 다르면 주소 대조부터 실패한다
  assert.equal(navLinksMatch(want, [got[1], got[0]], rel).links, false);
  assert.equal(navLinksMatch(want, [got[0]], rel).links, false);
  assert.equal(navLinksMatch(want, [...got, got[0]], rel).links, false);
  // 상대 주소에 새 탭이 붙거나 바깥 주소에 새 탭이 없으면 실패
  assert.equal(navLinksMatch(want, [{ ...got[0], target: '_blank' }, got[1]], rel).target, false);
  assert.equal(navLinksMatch(want, [got[0], { ...got[1], target: null }], rel).target, false);
  // 바깥 주소의 rel 에 토큰이 빠지면 실패. 상대 주소의 rel 은 보지 않는다
  assert.equal(navLinksMatch(want, [got[0], { ...got[1], rel: 'noopener' }], rel).rel, false);
  assert.deepEqual(navLinksMatch(want, got), ALL);
  // 자료에 목록이 없는데 화면에 링크가 있으면 실패
  assert.equal(navLinksMatch(undefined, got, rel).links, false);
  assert.deepEqual(navLinksMatch(undefined, [], rel), ALL);
});

test('바깥 링크 표 행: 화면 표 넷(개요, 구조, 작업, 로드맵)에 하나씩 있고 when 과 optional 없이 양쪽을 본다. 내비 행은 엔진 메뉴만 고른다', () => {
  const tables = [targets.overview, ...Object.values(targets.screens).map((x) => x.targets)];
  assert.equal(tables.length, 4);
  for (const rows of tables) {
    assert.equal(rows.filter((t) => t.selector === '.nav a.ext' && t.kind === 'external' && t.expect.linksFrom === 'navLinks' && !t.when && !t.optional).length, 1);
    assert.equal(rows.filter((t) => t.selector === '.nav a:not(.ext)' && t.expect.hrefs?.length === 6).length, 1);
    assert.equal(rows.some((t) => t.selector === '.nav a'), false);
  }
});

test('바깥 링크 행 판정: 자료와 화면 둘 다 없으면 건너뛰고, 한쪽에만 있으면 실패, 둘이 같으면 통과', async () => {
  const row = targets.overview.find((t) => t.name === '상단 바 바깥 링크');
  assert.ok(row, '표에 그 행이 있어야 한다');
  const opts = { base, overviewOnly: false, budgetSel: targets.clickBudget[0] };
  const links = [{ label: '핸드북', href: './handbook/' }, { label: '문서', href: 'https://docs.example.invalid/', external: true }];
  assert.equal('navLinks' in served, false);
  // 링크 없는 mini: 자료에도 화면에도 없다
  const none = await checkOverviewTarget(page, log, ctx, row, { ...opts, served });
  assert.deepEqual([none.pass, none.skipped, none.count], [null, '바깥 링크 없음', 0]);
  // 자료에는 있는데 화면에 없다
  const dataOnly = await checkOverviewTarget(page, log, ctx, row, { ...opts, served: { ...served, navLinks: links } });
  assert.deepEqual([dataOnly.pass, dataOnly.checks.links], [false, false], JSON.stringify(dataOnly));
  // 화면이 받는 자료에만 링크를 넣는다. 화면에는 서는데 크롤러의 기준 자료에는 없으면 실패하고, 기준 자료에도 있으면 통과한다
  const patch = async (route) => { const res = await route.fetch(); await route.fulfill({ response: res, json: { ...(await res.json()), navLinks: links } }); };
  await page.route('**/data/overview.json', patch);
  try {
    const screenOnly = await checkOverviewTarget(page, log, ctx, row, { ...opts, served });
    assert.deepEqual([screenOnly.pass, screenOnly.count, screenOnly.checks.links], [false, 2, false], JSON.stringify(screenOnly));
    const both = await checkOverviewTarget(page, log, ctx, row, { ...opts, served: { ...served, navLinks: links } });
    assert.equal(both.pass, true, JSON.stringify(both));
    assert.deepEqual(both.checks, { links: true, target: true, rel: true, labels: true, current: true });
    assert.deepEqual(both.attrs.map((a) => [a.href, a.target, a.text]), [['./handbook/', null, '핸드북'], ['https://docs.example.invalid/', '_blank', '문서 ↗']]);
    // 자료의 순서가 화면과 다르면 실패
    const swapped = await checkOverviewTarget(page, log, ctx, row, { ...opts, served: { ...served, navLinks: [links[1], links[0]] } });
    assert.equal(swapped.pass, false);
  } finally { await page.unroute('**/data/overview.json', patch); }
});
