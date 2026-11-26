#!/usr/bin/env node
// 클릭 경로 크롤러(SC-14): 개요의 클릭 대상 표 요소를 누르거나 확인하고, 라우트 패턴마다 자료의 모든 개체 주소를 방문해
// 화면 루트(data-screen)·대상 개체·콘솔 오류·CSP 위반을 본다. 선택자·기대·패턴·개체 출처는 --targets JSON(scripts/click-targets.json)에서 읽는다.
// 코드에 둔 것은 기대 키(expect.*)마다의 확인 방법과 라우트 패턴마다의 대상 개체 검사(ROUTE_CHECKS)다.
// 1.3.0: 표의 screens.<화면>이 있으면 그 화면(hash)을 열어 대화형 요소를 그 화면 행과 대조하고(표에 없으면 실패) 행마다 같은 방법으로 판정한다.
// 이동(클릭·해시 변경) 뒤에는 그 해시의 화면([data-screen])이 서고 「불러오는 중…」이 사라진 다음 잰다. 개요에서 하위 화면으로 가면 화면이 data.json을 받는 동안
// [data-screen]이 없고, 재빌드 serve는 자료 요청이 마지막 빌드 5초 뒤면 빌드를 먼저 해서 응답이 수 초 늦다. 잠잠함(quiet)만 보고 재면 그 사이에 재서 화면 없음으로 틀린다.
// 사용: node scripts/route-crawl.mjs --url http://127.0.0.1:<port>/map/ --targets scripts/click-targets.json [--only <screen>] [--overview-only] [--block-fonts] [--json <결과 파일>]
//   --only <screen>    그 화면(overview|journeys|roadmap|tasks|more)의 라우트 패턴과, 그 화면으로 가는 개요 요소만 본다.
//   --overview-only    이동 요소는 href 패턴만 보고 방문하지 않는다. 라우트 크롤을 건너뛰고, 하위 화면이 필요한 클릭 예산은 deferred로 남긴다.
// 종료 코드: 0 = 통과, 1 = 실패, 2 = 사용법 오류. 판정 스크립트(--routes)도 이 모듈의 runRoutes를 쓴다.
import { chromium } from 'playwright-core';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { get as httpGet } from 'node:http';

export const USAGE = 'node scripts/route-crawl.mjs --url <…/map/> --targets <click-targets.json> [--only <screen>] [--overview-only] [--block-fonts] [--json <결과 파일>]';
export const SCREENS = ['overview', 'journeys', 'architecture', 'roadmap', 'tasks', 'more'];
export const VIEWPORT = { width: 1440, height: 900 };
export const DEFERRED = '--overview-only: 하위 화면으로 이동한 뒤의 검사는 라우트 크롤에서 본다';
const LIMITS = { panels: 8 };
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const hostOf = (raw) => { if (!raw) return null; try { const u = new URL(/^https?:/.test(raw) ? raw : `https://${raw}`); return u.hostname.endsWith('.invalid') ? null : u.hostname; } catch { return null; } };

// ───────────────────────── 브라우저 안 함수 ─────────────────────────

/** addInitScript로 설치한다. window.__crawl 아래 함수. 인자 없는 함수여야 한다. */
export function CRAWL_LIB() {
  if (window.__crawl) return;
  window.__crawlCsp = [];
  document.addEventListener('securitypolicyviolation', (e) => window.__crawlCsp.push(`${e.violatedDirective} ${e.blockedURI}`));
  const J = {};
  J.describe = (el) => {
    const cls = typeof el.className === 'string' ? el.className : el.className?.baseVal || '';
    const panel = el.closest?.('.panel')?.querySelector('h2')?.textContent;
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls ? `.${cls.trim().split(/\s+/).join('.')}` : ''}${panel ? ` @${panel}` : ''}`;
  };
  /** DOM 변경이 ms 동안 없을 때까지(최대 max) 기다린다. */
  J.quiet = (ms = 200, max = 4000) => new Promise((res) => {
    let t = null, cap = null, done = false;
    const obs = new MutationObserver(() => { clearTimeout(t); t = setTimeout(fin, ms); });
    function fin() { if (done) return; done = true; obs.disconnect(); clearTimeout(t); clearTimeout(cap); res(true); }
    obs.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
    t = setTimeout(fin, ms); cap = setTimeout(fin, max);
  });
  /** 이동 뒤 화면이 그려질 때까지 기다린다: 기대 화면의 [data-screen]이 서고 자료를 받는 동안의 「불러오는 중…」(.boot)이 없으면 끝(최대 max ms).
   *  오류 문단(.boot-error)은 더 기다려도 바뀌지 않으므로 바로 끝낸다. 기대 화면이 없으면(표에 없는 해시) .boot가 사라지는 것만 본다. 그 뒤 DOM이 ms 동안 잠잠할 때까지(최대 cap) 기다린다.
   *  이동 직후에는 옛 화면이 아직 서 있거나 .boot만 있어서, 잠잠함만 보면 자료가 오기 전에 잰다. */
  J.settled = async (screen, max = 15000, ms = 200, cap = 3000) => {
    const done = () => {
      if (document.querySelector('.boot-error')) return true;
      if (document.querySelector('.boot')) return false;
      return screen ? !!document.querySelector(`[data-screen="${screen}"]`) : true;
    };
    for (let i = 0; !done() && i * 50 < max; i++) await new Promise((r) => setTimeout(r, 50));
    return J.quiet(ms, cap);
  };
  J.shown = (el) => { if (!el) return false; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  J.inViewport = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
  J.screenAttr = () => [...document.querySelectorAll('[data-screen]')].map((e) => e.getAttribute('data-screen'));
  J.hashLinks = () => [...new Set([...document.querySelectorAll('a[href^="#/"], [data-href^="#/"]')].map((e) => e.getAttribute('href') || e.getAttribute('data-href')))];
  J.label = (e) => (e.getAttribute('aria-label')?.split(',')[0] || e.querySelector('.tt, .jtitle, b')?.textContent || e.textContent || '').replace(/\s+/g, ' ').trim();
  J.isSelected = (e) => e.matches('.sel, .on, [aria-selected="true"], [aria-pressed="true"], [aria-current]');
  J.tabSelected = (tab) => {
    const c = [...document.querySelectorAll('.tabs button, .tabs a, [role="tablist"] [role="tab"]')];
    const id = (e) => e.dataset.t || (e.getAttribute('href') || '').split('/').pop() || e.id;
    const sel = c.filter((e) => e.classList.contains('on') || e.getAttribute('aria-selected') === 'true' || e.hasAttribute('aria-current'));
    return { tabs: c.length, selected: sel.map(id), ok: sel.length === 1 && id(sel[0]) === tab };
  };
  /** 라우트 패턴별 대상 개체 검사. kind와 arg는 노드 쪽 ROUTE_CHECKS가 정한다. */
  J.routeCheck = (kind, a) => {
    const q = (s) => [...document.querySelectorAll(s)].filter(J.shown).filter((e) => !e.closest('.nav'));
    const rows = () => q('tbody tr, .row, [role="row"], ul.log > li').length;
    const hl = () => q('tr.hl, tr.sel, .row.hl, .row.sel, tr[aria-selected="true"], .row[aria-selected="true"], [aria-current="true"]').length;
    switch (kind) {
      case 'none': return { ok: true };
      case 'overview': { const n = q('.panel').length; return { ok: n >= 1 && n <= a.max, panels: n }; }
      case 'unknown': { const n = q('.panel').length; const navSel = document.querySelectorAll('.nav a.on, .nav a[aria-current]').length; return { ok: n >= 1 && navSel === 0, panels: n, navSelected: navSel }; }
      case 'journeyList': {
        const ids = new Set(q('a[href^="#/journeys/"]').map((e) => e.getAttribute('href')).filter((h) => /^#\/journeys\/[^/]+$/.test(h)).map((h) => decodeURIComponent(h.split('/')[2])));
        const missing = a.ids.filter((i) => !ids.has(String(i)));
        return { ok: ids.size === a.ids.length && !missing.length, cards: ids.size, expected: a.ids.length, missing };
      }
      case 'journeyScenes': { const n = q('.scene').length; return { ok: n === a.steps, scenes: n, expected: a.steps }; }
      case 'stepDetail': { const on = q('.scene.on').length, d = q('.detail').length; return { ok: on === 1 && d > 0, sceneOn: on, detail: d }; }
      case 'roadmapList': { const missing = a.ids.filter((i) => !document.getElementById(`rm-${i}`)); return { ok: !missing.length, expected: a.ids.length, missing }; }
      case 'roadmapItem': {
        const el = document.getElementById(`rm-${a.id}`);
        const hi = !!el && el.matches('.on, .hl, .sel, [aria-current]');
        return { ok: !!el && J.shown(el) && J.inViewport(el) && hi, found: !!el, inViewport: !!el && J.inViewport(el), highlighted: hi };
      }
      case 'roadmapMilestone': {
        const el = document.getElementById(`rm-${a.id}`);
        const det = el && (el.tagName === 'DETAILS' ? el : el.closest('details') || el.querySelector('details'));
        return { ok: !!det && det.open && J.inViewport(det), found: !!el, details: !!det, open: !!det?.open };
      }
      case 'rows': { const n = rows(); return { ok: n >= a.min, rows: n, min: a.min }; }
      case 'detailHl': { const d = q('.detail').length, h = hl(); return { ok: d > 0 && h > 0, detail: d, highlighted: h }; }
      case 'tab': { const t = J.tabSelected(a.tab); const n = a.needRows ? rows() : null; return { ok: t.ok && (!a.needRows || n > 0), ...t, rows: n }; }
      default: return { ok: false, reason: `알 수 없는 검사 ${kind}` };
    }
  };
  /** 개요 대화형 요소 중 표 선택자에 맞지 않는 것. 이미 센 대화형 요소의 자손은 뺀다. */
  J.interactive = (selectors) => {
    const counted = new Set(), out = [];
    const isInter = (e) => e.matches('a[href], button, [role="button"], [tabindex]:not([tabindex="-1"]), summary') || getComputedStyle(e).cursor === 'pointer';
    for (const e of document.body.querySelectorAll('*')) {
      let inside = false;
      for (let p = e.parentElement; p; p = p.parentElement) if (counted.has(p)) { inside = true; break; }
      if (inside || !J.shown(e) || !isInter(e)) continue;
      counted.add(e);
      const listed = selectors.some((s) => { try { return e.matches(s); } catch { return false; } });
      if (!listed) out.push({ at: J.describe(e), text: (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40), href: e.getAttribute('href'), cursor: getComputedStyle(e).cursor });
    }
    return { interactive: counted.size, unlisted: out };
  };
  J.runningUnder = (sel) => document.getAnimations().filter((x) => x.playState === 'running' && x.effect?.target?.closest?.(sel)).length;
  J.focusRing = () => { const e = document.activeElement; if (!e || e === document.body) return null; const cs = getComputedStyle(e); return { at: J.describe(e), focusVisible: e.matches(':focus-visible'), outlineStyle: cs.outlineStyle, outlineWidth: parseFloat(cs.outlineWidth) || 0, ok: e.matches(':focus-visible') && cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 2 }; };
  window.__crawl = J;
}

// ───────────────────────── 브라우저·자료 ─────────────────────────

const getOnce = (url) => new Promise((ok, fail) => {
  // node:http를 쓴다. fetch(undici)와 Chromium은 4190(ManageSieve)을 금지 포트로 막는다(Fetch 표준 bad ports).
  httpGet(url, { headers: { 'cache-control': 'no-store' } }, (res) => {
    let body = ''; res.setEncoding('utf8'); res.on('data', (c) => { body += c; });
    res.on('end', () => (res.statusCode === 200 ? ok(body) : fail(new Error(`${url} ${res.statusCode}`))));
  }).on('error', fail);
});

export async function fetchJson(url, tries = 40) {
  // 방금 띄운 serve가 아직 듣지 않으면 연결 거부가 난다. 10초까지 다시 시도한다.
  for (let i = 0; ; i++) {
    try { return JSON.parse(await getOnce(url)); } catch (e) { if (i >= tries || !/ECONNREFUSED/.test(e.code || e.message)) throw e; await new Promise((ok) => setTimeout(ok, 250)); }
  }
}

/** Chromium 금지 포트(예: 4190)도 열리게 대상 포트를 명시 허용한다. */
export const launchBrowser = (url) => chromium.launch({ args: [`--explicitly-allowed-ports=${new URL(url).port || 80}`] });

/** 크롤용 컨텍스트와 수집기(콘솔 오류·pageerror). clock은 generatedAt + 10분(신선도·상대 시각이 매번 같게). */
export async function openCrawlContext(browser, { generatedAt, blockFonts = false, viewport = VIEWPORT }) {
  const ctx = await browser.newContext({ viewport, colorScheme: 'dark' });
  await ctx.addInitScript(CRAWL_LIB);
  const page = await ctx.newPage();
  const log = { console: [], pageerror: [] };
  page.on('console', (m) => { if (m.type() === 'error' && !(blockFonts && /\/fonts\//.test(m.location()?.url || ''))) log.console.push({ text: m.text().slice(0, 300), url: m.location()?.url || '' }); });
  page.on('pageerror', (e) => log.pageerror.push(String(e.message).slice(0, 300)));
  if (blockFonts) await page.route(/\/fonts\//, (route) => route.abort());
  if (generatedAt) await page.clock.setFixedTime(new Date(Date.parse(generatedAt) + 10 * 60000));
  return { ctx, page, log };
}

const settle = async (page, ms) => { await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))); await page.waitForTimeout(ms); };
const C = (page, fn, ...args) => page.evaluate(([f, a]) => window.__crawl[f](...a), [fn, args]);

// ───────────────────────── 라우트 ─────────────────────────

const UNKNOWN_ROUTE = '#/no-such-route';
export const patternRegex = (p) => new RegExp(`^${p.split(/<[^>]+>/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([^/]+)')}$`);
const patternParams = (p) => [...p.matchAll(/<([^>]+)>/g)].map((m) => m[1]);
const getPath = (o, p) => p.split('.').filter(Boolean).reduce((x, k) => x?.[k], o);

/** "semantic.journeys[].steps[].id" 같은 출처를 개체 튜플로 편다. 부모 배열 원소는 같은 튜플에 묶인다. */
export function enumerateParams(sources, params) {
  const ps = Object.entries(params).map(([name, src]) => {
    const enc = /encodeURIComponent/.test(src);
    const segs = src.replace(/\(.*\)/, '').trim().split('[]');
    const leaf = segs.pop().replace(/^\./, '');
    return { name, arrays: segs.map((s) => s.replace(/^\./, '')), leaf, enc };
  });
  const spine = ps.reduce((a, b) => (b.arrays.length > a.arrays.length ? b : a));
  const hit = sources.find((s) => Array.isArray(getPath(s.data, spine.arrays[0])));
  if (!hit) return { tuples: [], source: null };
  const tuples = [];
  const rec = (obj, d, bind) => {
    for (const el of getPath(obj, spine.arrays[d]) || []) {
      const b = { ...bind };
      for (const p of ps) if (p.arrays.length === d + 1) { const v = String(getPath(el, p.leaf)); b[p.name] = p.enc ? encodeURIComponent(v) : v; b[`__el_${p.name}`] = el; }
      if (d + 1 < spine.arrays.length) rec(el, d + 1, b); else tuples.push(b);
    }
  };
  rec(hit.data, 0, {});
  return { tuples, source: hit.name };
}

const fillPattern = (p, t) => p.replace(/<([^>]+)>/g, (_, n) => t[n]);

/** 라우트 패턴 → 브라우저 안 J.routeCheck(kind, arg). 표에 없는 패턴은 화면 루트·콘솔만 본다. */
export const ROUTE_CHECKS = {
  '#/overview': () => ({ kind: 'overview', arg: { max: LIMITS.panels } }),
  [UNKNOWN_ROUTE]: () => ({ kind: 'unknown', arg: {} }),
  '#/journeys': (c) => ({ kind: 'journeyList', arg: { ids: c.ids('#/journeys/<journey>', 'journey') } }),
  '#/journeys/<journey>': (c, t) => ({ kind: 'journeyScenes', arg: { steps: (t.__el_journey?.steps || []).length } }),
  '#/journeys/<journey>/<step>': () => ({ kind: 'stepDetail', arg: {} }),
  '#/roadmap': (c) => ({ kind: 'roadmapList', arg: { ids: c.ids('#/roadmap/<item>', 'item') } }),
  '#/roadmap/<item>': (c, t) => ({ kind: 'roadmapItem', arg: { id: decodeURIComponent(t.item) } }),
  '#/roadmap/<milestone>': (c, t) => ({ kind: 'roadmapMilestone', arg: { id: decodeURIComponent(t.milestone) } }),
  '#/tasks': (c) => ({ kind: 'rows', arg: { min: c.ids('#/tasks/<task>', 'task').length ? 1 : 0 } }),
  '#/tasks/<task>': () => ({ kind: 'detailHl', arg: {} }),
  '#/changes': () => ({ kind: 'tab', arg: { tab: 'changes', needRows: true } }),
  '#/more': () => ({ kind: 'tab', arg: { tab: 'decisions' } }),
  '#/more/changes': () => ({ kind: 'tab', arg: { tab: 'changes', needRows: true } }),
  '#/more/screens/<screen>': () => ({ kind: 'detailHl', arg: {} }),
};
const checkFor = (pattern, c, t) => (ROUTE_CHECKS[pattern] ? ROUTE_CHECKS[pattern](c, t)
  : /^#\/more\/[a-z]+$/.test(pattern) ? { kind: 'tab', arg: { tab: pattern.split('/').pop() } } : { kind: 'none', arg: {} });

/** 크롤 문맥: 표 라우트, 개체 색인, 주소 → 패턴 판정. */
export function buildRouteIndex(targets, sources) {
  const routes = targets.routes.map((r) => ({ ...r, re: patternRegex(r.pattern), names: patternParams(r.pattern) }));
  const entities = new Map(); // pattern → { tuples, source, byHash }
  for (const r of routes) {
    if (!r.params) { entities.set(r.pattern, { tuples: [{}], source: null, byHash: new Map([[r.pattern, {}]]) }); continue; }
    const e = enumerateParams(sources, r.params);
    e.byHash = new Map(e.tuples.map((t) => [fillPattern(r.pattern, t), t]));
    entities.set(r.pattern, e);
  }
  const ctx = {
    routes, entities,
    ids: (pattern, name) => (entities.get(pattern)?.tuples || []).map((t) => decodeURIComponent(t[name])),
    /** 주소가 맞는 표 라우트. 같은 모양(#/roadmap/<item>·<milestone>)은 개체 색인에 있는 쪽. 알 수 없는 경로 패턴은 제외. */
    match: (hash) => {
      const h = hash === '' || hash === '#' ? '#/overview' : hash;
      const cands = routes.filter((r) => r.pattern !== UNKNOWN_ROUTE && r.re.test(h));
      if (!cands.length) return h === UNKNOWN_ROUTE ? { route: routes.find((r) => r.pattern === UNKNOWN_ROUTE), tuple: {} } : null;
      const known = cands.find((r) => entities.get(r.pattern)?.byHash.has(h));
      const route = known || cands[0];
      let tuple = entities.get(route.pattern)?.byHash.get(h);
      if (!tuple) { const m = h.match(route.re); tuple = Object.fromEntries(route.names.map((n, i) => [n, m[i + 1]])); }
      return { route, tuple, known: !!known };
    },
  };
  return ctx;
}

const errCount = (log) => log.console.length + log.pageerror.length;

/** 같은 페이지에서 해시만 바꿔 방문한다. */
export async function visitHash(page, log, ctx, hash) {
  const e0 = errCount(log), c0 = await page.evaluate(() => (window.__crawlCsp || []).length);
  await page.evaluate((h) => { location.hash = h; }, hash);
  const m = ctx.match(hash);
  await C(page, 'settled', m?.route.screen ?? null, SETTLE_MAX, 200, 4000);
  const screens = await C(page, 'screenAttr');
  const chk = m ? checkFor(m.route.pattern, ctx, m.tuple) : null;
  const content = chk ? await C(page, 'routeCheck', chk.kind, chk.arg) : null;
  const errors = [...log.console, ...log.pageerror.map((t) => ({ text: t }))].slice(e0).map((x) => x.text);
  const csp = (await page.evaluate(() => window.__crawlCsp || [])).slice(c0);
  const screenAttr = screens.length > 0;
  const screenOk = screenAttr ? screens.includes(m?.route.screen) : null;
  const finalHash = await page.evaluate(() => location.hash);
  const unknownEntity = !!m && !!m.route.params && !m.known; // 모양은 맞지만 자료에 없는 개체 id
  return { hash, pattern: m?.route.pattern ?? null, unknownEntity, pass: !!m && !unknownEntity && !!content?.ok && errors.length === 0 && csp.length === 0 && screenOk !== false,
    screenAttr, screen: screens, screenOk, check: chk?.kind, content, errors, csp, finalHash };
}

/** 라우트 패턴의 모든 개체를 방문하고, 방문한 화면의 #/ 링크를 따라간다. scope(screen)이 거짓인 화면의 패턴과 링크는 건너뛴다.
 *  facts 를 주면 표의 when 이 거짓인 패턴은 개체를 펴서 방문하지 않는다(2.2.0: 여정 0건 워크스페이스 상위의 기능 패턴, 워크스페이스 밖의 저장소 탭). 화면 링크로 닿으면 따라간다 */
export async function crawlRoutes(page, log, ctx, { maxFollow = 400, scope = () => true, facts = null } = {}) {
  const t0 = Date.now();
  const visited = new Map(), offPattern = new Set(), queue = [], discovered = new Set();
  const byPattern = [];
  const run = async (hash) => {
    const v = await visitHash(page, log, ctx, hash);
    visited.set(hash, v);
    for (const h of await C(page, 'hashLinks')) {
      discovered.add(h);
      if (visited.has(h) || queue.includes(h)) continue;
      const m = ctx.match(h);
      if (!m) offPattern.add(h); else if (scope(m.route.screen)) queue.push(h);
    }
    return v;
  };
  for (const r of ctx.routes.filter((x) => scope(x.screen) && (!facts || !x.when || whenHolds(x.when, facts)))) {
    const e = ctx.entities.get(r.pattern);
    const hashes = r.params ? e.tuples.map((t) => fillPattern(r.pattern, t)) : [r.pattern];
    let passed = 0, sample = null;
    for (const h of hashes) { const v = visited.get(h) || await run(h); if (v.pass) passed++; sample ||= { hash: v.hash, check: v.check, content: v.content, screen: v.screen }; }
    byPattern.push({ pattern: r.pattern, screen: r.screen, entities: hashes.length, source: e.source, passed, sample });
  }
  let followed = 0;
  while (queue.length && followed < maxFollow) {
    const h = queue.shift(); if (visited.has(h)) continue;
    await run(h); followed++;
  }
  const visits = [...visited.values()];
  return {
    visits: visits.length, passed: visits.filter((v) => v.pass).length, followed, discoveredLinks: discovered.size, followCapped: queue.length > 0,
    failures: visits.filter((v) => !v.pass).slice(0, 60),
    screenAttrMissing: visits.filter((v) => !v.screenAttr).length,
    offPattern: [...offPattern], byPattern, ms: Date.now() - t0,
  };
}

/** 개요 밖 화면을 새로 연다(빈 문서를 거쳐 상태를 버린다). */
export async function openScreen(page, base, hash, screen) {
  await page.goto('about:blank');
  await page.goto(`${base}${hash}`, { waitUntil: 'load' });
  await page.waitForSelector(`[data-screen="${screen}"]`, { timeout: 15000 });
  await settle(page, 250);
}
async function reloadOverview(page, base) {
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForSelector('.panel', { timeout: 15000 });
  await settle(page, 250);
}
const shownIdx = (page, sel) => page.locator(sel).evaluateAll((els) => els.map((e, i) => (window.__crawl.shown(e) ? i : -1)).filter((i) => i >= 0));
async function clickLoc(loc, how = 'click') {
  try { await loc[how]({ timeout: 3000 }); return how; } catch { await loc.dispatchEvent(how === 'dblclick' ? 'dblclick' : 'click'); return `dispatch ${how}`; }
}
const quiet = (page) => C(page, 'quiet', 200, 3000);
const SETTLE_MAX = 15000;
/** 이동(클릭·해시 변경) 뒤: 지금 해시가 가리키는 표 라우트의 화면이 그려진 다음 잠잠해질 때까지 기다린다. 표에 없는 해시면 「불러오는 중…」이 사라지는 것만 본다. */
async function settledNav(page, ctx) {
  const hash = await page.evaluate(() => location.hash);
  const screen = ctx?.match(hash)?.route.screen ?? null;
  return C(page, 'settled', screen, SETTLE_MAX, 200, 3000);
}

/** 선택 동기: 각 선택자 목록에서 선택 표시가 붙은 요소의 글자에 label이 들어 있는지. */
// 목록이 잘려(목록 맞춤·미완성 기능만) 그 이름이 없는 목록은 판정하지 않는다(ok: null).
async function syncState(page, sels, label) {
  return page.evaluate(([ss, lb]) => ss.map((s) => {
    const txt = (e) => (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ');
    const all = [...document.querySelectorAll(s)];
    const sel = all.filter((e) => window.__crawl.isSelected(e));
    if (!all.some((e) => txt(e).includes(lb))) return { selector: s, ok: null, reason: '목록에 그 이름 없음', selected: sel.map((e) => window.__crawl.label(e)).slice(0, 3) };
    return { selector: s, ok: sel.some((e) => txt(e).includes(lb)), selected: sel.map((e) => window.__crawl.label(e)).slice(0, 3) };
  }), [sels, label]);
}
const syncOk = (st) => st.some((x) => x.ok === true) && st.every((x) => x.ok !== false);

/** 선택 동기 확인 대상: 동기 목록 하나 이상에 같은 이름이 있는 요소. 많은 목록에 있는 것부터. */
async function syncCandidates(page, sel, sels) {
  return page.evaluate(([s, ss]) => {
    const J = window.__crawl;
    const lists = ss.map((x) => [...document.querySelectorAll(x)].map((e) => (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ')));
    return [...document.querySelectorAll(s)].map((e, i) => ({ i, label: J.label(e), shown: J.shown(e), selected: J.isSelected(e) }))
      .map((x) => ({ ...x, lists: lists.filter((l) => l.some((t) => t.includes(x.label))).length }))
      .filter((x) => x.shown && x.label && x.lists > 0).sort((a, b) => b.lists - a.lists || b.i - a.i);
  }, [sel, sels]);
}

export const whenHolds = (when, facts) => {
  const m = String(when || '').match(/^(\w+)\s*(>=|<=|>|<|==)\s*(\d+)$/); if (!m) return true;
  const raw = facts[m[1]]; const v = Array.isArray(raw) ? raw.length : Number(raw ?? facts.counts?.[m[1]] ?? 0), n = Number(m[3]);
  return { '>=': v >= n, '<=': v <= n, '>': v > n, '<': v < n, '==': v === n }[m[2]];
};

/** 표의 when 조건이 보는 값. 개요 자료(overview.json)에 구조 절 수를 더한다.
 *  구조 수는 data.json 의 architecture 절에서 읽는다 — overviewSlice 는 첫 화면이 쓰는 것만 싣고
 *  구조에서는 boundaryViolations 하나만 싣기로 정해져 있어(스펙 「데이터 모델」), 크롤러만 쓰는 수를 거기 넣지 않는다.
 *  크롤러는 이미 data.json 을 받아 두므로 읽을 곳이 하나 더 늘지 않는다. data.json 을 못 받았으면 구조 조건은 모두 거짓이다. */
export function whenFacts(served, data) {
  const a = data?.architecture || null;
  return {
    ...served,
    architecture: a ? 1 : 0,
    containers: a?.containers?.length ?? 0,
    communities: a?.communities?.length ?? 0,
    flows: a?.flows?.length ?? 0,
    modules: a?.modules?.length ?? 0,
    // 제품 축이 빈 개요(2.3.0): 개요 자료에 참일 때만 실린다. 표의 「productEmpty == 1」이 키 유무에 기대지 않게 수로 둔다
    productEmpty: served?.productEmpty ? 1 : 0,
  };
}

/** filtersRowsByRepo(2.3.0, DEC-27) 칩 고르기: 저장소 칩(data-repo-filter 있음) 중 보이고 건수가 1 이상인 첫 칩의 자리.
 *  전체 칩은 속성이 없어 빠지고 0건 칩은 건너뛴다. 후보가 없으면 -1 */
export const repoChipPick = (chips) => chips.findIndex((c) => c.repo != null && c.repo !== '' && c.shown !== false && Number(c.count) >= 1);
/** filtersRowsByRepo 행 판정: 칩을 누른 뒤 보이는 행이 하나 이상이고 모두 그 저장소 태그(data-repo-tag)인가 */
export const rowsAllRepo = (repo, tags) => tags.length > 0 && tags.every((t) => t === repo);

/** linksFrom(2.4.0) 판정: 화면의 바깥 링크(보이는 요소 전부, 화면 순서)가 자료의 목록과 주소·순서가 같고,
 *  external 인 링크는 새 탭(rel 토큰 포함)이며 아닌 링크는 target 이 없는가. 글자는 자료의 라벨(새 탭 링크는 뒤에 ↗)과 같고 aria-current 는 없어야 한다.
 *  주소 꼴은 다시 가르지 않고 자료의 external 만 읽는다. got 은 { href, target, rel, text, current } 목록이다 */
export function navLinksMatch(want, got, relTokens = []) {
  const w = Array.isArray(want) ? want : [];
  const links = got.length === w.length && w.every((l, i) => got[i].href === l.href);
  const target = links && w.every((l, i) => (l.external ? got[i].target === '_blank' : got[i].target == null));
  const rel = links && w.every((l, i) => !l.external || relTokens.every((tok) => String(got[i].rel || '').split(/\s+/).includes(tok)));
  const labels = links && w.every((l, i) => got[i].text === (l.external ? `${l.label} ↗` : l.label));
  const current = got.every((g) => g.current == null);
  return { links, target, rel, labels, current };
}

export const KNOWN_EXPECT = new Set(['hrefs', 'ariaCurrent', 'hrefIn', 'pattern', 'patternIn', 'visible', 'hostFrom', 'rel', 'linksFrom', 'ariaPressedToggles', 'stopsAnimation', 'ariaPressed',
  'filtersRowsByKind', 'filtersRowsByRepo', 'syncsSelection', 'keys', 'hidesLayer', 'dblclickClearsFocus', 'escapeKey', 'switchesCapture', 'stopsRotation', 'switchesDetail', 'togglesDetails', 'cursor', 'title',
  // 2.1.0 「구조」 화면: 누른 뒤 해시·스크롤·강조·목록이 어떻게 바뀌는지 본다
  'setsFocus', 'setsFlow', 'hashPattern', 'queryParam', 'focusUnchanged', 'scrollYUnchanged', 'highlightsTouchingEdges', 'movesFocusUp', 'switchesView', 'growsList', 'defaultOff', 'chipText', 'ariaLabel']);

const hashPath = (h) => String(h).split('?')[0];
const hashSegs = (h) => hashPath(h).replace(/^#\/?/, '').split('/').filter(Boolean);
/** 해시의 초점 칸(두 번째 조각). 화면이 encodeURIComponent 로 싣는다 */
const focusSeg = (h) => { const p = hashSegs(h); try { return p.length > 1 ? decodeURIComponent(p[1]) : ''; } catch { return p[1] ?? ''; } };
/** 표의 setsFocus 값(예: "part:<container>")에서 literal 접두만 뽑는다. 접두가 없으면 아무 초점이나 받는다 */
const focusPrefixes = (v) => (Array.isArray(v) ? v : [v]).map((t) => String(t).split('<')[0].trim()).map((t) => t.replace(/\s*(또는|or)\s*$/, '').trim());
/** 표의 chipText 값(예: "건수 N 미만 M 숨김")을 정규식으로. 홑 대문자는 수 자리다 */
const chipRegex = (tpl) => new RegExp(String(tpl).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/(^|\s)[A-Z](?=\s|$)/g, '$1\\d+'));
const shownCount = async (page, sel) => (await shownIdx(page, sel)).length;
/** growsList: 목록 상자 안 요소 수. 「이웃 펼치기」처럼 같은 상자가 길어지는 것을 잰다 */
const listSize = (page, sel) => page.locator(sel).evaluateAll((es) => es.reduce((n, e) => n + e.querySelectorAll('*').length, 0));
/** switchesView: 주어진 선택자 중 지금 화면에 선 것 */
async function presentView(page, sels) {
  const out = [];
  for (const s of sels) if (await shownCount(page, s)) out.push(s);
  return out;
}

/** 표 요소 하나를 판정한다. 매번 개요를 새로 연다. scope가 있으면 이동 요소는 그 화면으로 가는 주소만, 제자리·외부·비대화형 요소는 개요 범위에서만 본다. */
export async function checkOverviewTarget(page, log, ctx, t, { base, served, overviewOnly, budgetSel, scope = () => true, open = null, screen = 'overview' }) {
  const x = t.expect || {};
  const out = { name: t.name, selector: t.selector, kind: t.kind, source: t.source, optional: !!t.optional };
  if (t.kind !== 'route' && !scope(screen)) return { ...out, pass: null, skipped: '--only 범위 밖' };
  // 행이 자기 주소를 가지면 그 주소에서 잰다. 표의 화면 주소에는 그 요소가 없는 자리가 있다(예: 초점을 골라야 서는 노드 상자).
  // 주소에 <개체> 자리가 있으면 그 패턴의 개체를 차례로 열어 요소가 있는 첫 자리에서 잰다
  let reopen = open || (() => reloadOverview(page, base));
  if (t.hash) {
    const hashes = t.hash.includes('<') ? [...(ctx.entities.get(t.hash)?.byHash.keys() || [])] : [t.hash];
    if (!hashes.length) return { ...out, pass: null, skipped: `행 주소의 개체 없음(${t.hash})` };
    let picked = null;
    for (const h of hashes.slice(0, 12)) {
      await openScreen(page, base, h, screen);
      if ((await shownIdx(page, t.selector).catch(() => [])).length) { picked = h; break; }
    }
    out.hash = picked ?? hashes[0];
    const at = out.hash;
    reopen = () => openScreen(page, base, at, screen);
  }
  await reopen();
  const unknownKeys = Object.keys(x).filter((k) => !KNOWN_EXPECT.has(k));
  if (unknownKeys.length) out.unimplemented = unknownKeys;
  let idx;
  try { idx = await shownIdx(page, t.selector); } catch (e) { return { ...out, pass: false, reason: `선택자 오류 ${e.message}` }; }
  out.count = idx.length;
  // 설정으로 붙인 바깥 링크(2.4.0): 자료와 화면을 양쪽에서 본다. 둘 다 없으면 건너뛰고, 한쪽에만 있으면 실패다.
  // when 으로 건너뛰면 자료에 없는 링크가 화면에 선 경우를 놓치므로 이 행은 when 을 쓰지 않는다.
  // 보이는 요소 전부를 자료의 목록과 순서대로 대조하고 누르지 않는다(상황판 밖으로 나간다)
  if (t.kind === 'external' && x.linksFrom) {
    const want = getPath(served, x.linksFrom) || [];
    if (!idx.length && !want.length) return { ...out, pass: null, skipped: '바깥 링크 없음' };
    const got = await page.locator(t.selector).evaluateAll((es) => es.filter((e) => window.__crawl.shown(e)).map((e) => ({
      href: e.getAttribute('href'), target: e.getAttribute('target'), rel: e.getAttribute('rel'), current: e.getAttribute('aria-current'), text: (e.textContent || '').replace(/\s+/g, ' ').trim(),
    })));
    out.attrs = got;
    out.checks = navLinksMatch(want, got, x.rel ? x.rel.split(/\s+/) : []);
    out.pass = Object.values(out.checks).every(Boolean) && !unknownKeys.length;
    return out;
  }
  if (t.when && !whenHolds(t.when, served)) return { ...out, pass: null, skipped: `조건 불충족(${t.when})` };
  if (!idx.length) return t.optional ? { ...out, pass: null, skipped: '요소 없음(optional)' } : { ...out, pass: false, reason: '요소 없음' };
  const loc = (i) => page.locator(t.selector).nth(i);
  const checks = {};
  const attr = (i, a) => loc(i).getAttribute(a);

  if (t.kind === 'route') {
    const els = await Promise.all(idx.map(async (i) => ({ i, tag: await loc(i).evaluate((e) => e.tagName.toLowerCase()), href: await attr(i, 'href'), cur: await attr(i, 'aria-current') })));
    const hrefs = [...new Set(els.map((e) => e.href))];
    out.hrefs = hrefs.slice(0, 20);
    checks.anchorWithHref = els.every((e) => e.tag === 'a' && e.href);
    if (x.hrefs) checks.hrefs = hrefs.length === x.hrefs.length && x.hrefs.every((h) => hrefs.includes(h));
    if (x.ariaCurrent) checks.ariaCurrent = els.every((e) => (e.href === x.ariaCurrent ? e.cur === 'page' : !e.cur));
    if (x.hrefIn) checks.hrefIn = hrefs.every((h) => x.hrefIn.includes(h));
    const pats = x.pattern ? [x.pattern] : x.patternIn || null;
    if (pats) checks.pattern = hrefs.every((h) => h && pats.some((p) => patternRegex(p).test(h)));
    const inScope = hrefs.filter((h) => h && scope(ctx.match(h)?.route.screen));
    if (!inScope.length) return { ...out, pass: null, skipped: '--only 범위 밖' };
    if (!overviewOnly) {
      const navs = [];
      for (const href of inScope.slice(0, 6)) {
        await reopen();
        const i = (await page.locator(t.selector).evaluateAll((es, h) => es.map((e, k) => (e.getAttribute('href') === h && window.__crawl.shown(e) ? k : -1)).filter((k) => k >= 0), href))[0];
        if (i == null) { navs.push({ href, pass: false, reason: '다시 연 화면에 요소 없음' }); continue; }
        const e0 = errCount(log);
        const how = await clickLoc(loc(i)); await settledNav(page, ctx);
        const hash = await page.evaluate(() => location.hash);
        const m = ctx.match(hash);
        // 정규식이 같은 패턴(로드맵 항목 id·마일스톤 id)은 자료에 있는 개체로 고른 패턴을 기대값으로 쓴다
        const known = ctx.match(href)?.route.pattern;
        const expectPat = pats ? (pats.includes(known) ? known : pats.find((p) => patternRegex(p).test(href))) : known;
        const screens = await C(page, 'screenAttr');
        const chk = m ? checkFor(m.route.pattern, ctx, m.tuple) : null;
        let content = chk ? await C(page, 'routeCheck', chk.kind, chk.arg) : null;
        if (x.visible) content = { ...(content || {}), visibleSelector: x.visible, visible: await page.locator(x.visible).first().isVisible().catch(() => false) };
        const contentOk = x.visible ? content.visible : !!content?.ok;
        const hashOk = hash === href || (href === '#/overview' && (hash === '' || hash === '#/overview'));
        const screenAttr = screens.length > 0, screenOk = screenAttr ? screens.includes(m?.route.screen) : null;
        navs.push({ href, how, hash, pattern: m?.route.pattern ?? null, expectPattern: expectPat, screenAttr, screen: screens, screenOk, content, errors: errCount(log) - e0,
          pass: hashOk && !!m && (!expectPat || m.route.pattern === expectPat) && contentOk && screenOk !== false && errCount(log) === e0 });
      }
      out.navigations = navs;
      checks.navigations = navs.every((n) => n.pass);
      out.screenAttrMissing = navs.filter((n) => n.screenAttr === false).length;
    }
  } else if (t.kind === 'external') {
    const i = idx[0];
    const href = await attr(i, 'href'), target = await attr(i, 'target'), rel = await attr(i, 'rel');
    out.attrs = { href, target, rel };
    if (x.hostFrom) { let h = null; try { h = new URL(href).hostname; } catch { /* 잘못된 href */ } checks.host = !!h && h === hostOf(getPath(served, x.hostFrom)); }
    checks.target = target === '_blank';
    if (x.rel) checks.rel = x.rel.split(/\s+/).every((tok) => (rel || '').split(/\s+/).includes(tok));
  } else if (t.kind === 'none') {
    const r = await page.locator(t.selector).evaluateAll((es) => es.slice(0, 80).map((e) => {
      const own = getComputedStyle(e).cursor, parent = e.parentElement ? getComputedStyle(e.parentElement).cursor : 'auto';
      const title = !!e.querySelector('title') || [...(e.parentElement?.children || [])].some((c) => c.tagName.toLowerCase() === 'title');
      return { cursorOk: own !== 'pointer' || parent === 'pointer', title };
    }));
    if (x.cursor) checks.cursor = r.every((e) => e.cursorOk);
    if (x.title) checks.title = r.every((e) => e.title);
  } else if (t.kind === 'inplace') {
    const i0 = idx[0];
    // 처음 연 화면의 눌림 상태. 아래 토글 확인이 두 번 눌러 되돌리기 전에 먼저 잰다
    if (x.defaultOff) checks.defaultOff = (await attr(i0, 'aria-pressed')) === 'false';
    if (x.ariaLabel) {
      const labels = await page.locator(t.selector).evaluateAll((es) => es.map((e) => (e.getAttribute('aria-label') || '').trim()));
      checks.ariaLabel = labels.length > 0 && labels.every((l) => l.length > 0);
    }
    if (x.ariaPressedToggles) {
      const p0 = await attr(i0, 'aria-pressed');
      // 클릭 뒤 포인터가 요소 위에 남으면 :hover 정지 규칙이 섞인다. 재기 전에 포인터를 치운다.
      const anim = async () => { if (!x.stopsAnimation) return null; await page.mouse.move(1, (page.viewportSize()?.height || 900) - 1); await page.waitForTimeout(100); return C(page, 'runningUnder', x.stopsAnimation); };
      const a0 = await anim();
      await clickLoc(loc(i0)); await quiet(page); const p1 = await attr(i0, 'aria-pressed'); const a1 = await anim();
      await clickLoc(loc(i0)); await quiet(page); const p2 = await attr(i0, 'aria-pressed'); const a2 = await anim();
      out.toggle = { pressed: [p0, p1, p2], running: x.stopsAnimation ? [a0, a1, a2] : undefined };
      checks.ariaPressedToggles = p0 != null && p1 !== p0 && p2 === p0;
      if (x.stopsAnimation) checks.stopsAnimation = a0 > 0 && a1 === 0 && a2 > 0;
      if (x.hidesLayer) {
        const shapes = () => loc(i0).evaluate((b) => { let c = b.parentElement; while (c && !c.querySelector('svg:not(.stepmark)')) c = c.parentElement; return c ? [...c.querySelector('svg:not(.stepmark)').querySelectorAll('circle, path, line, rect, text')].filter((s) => s.getClientRects().length && getComputedStyle(s).display !== 'none' && getComputedStyle(s).visibility !== 'hidden').length : -1; });
        const s0 = await shapes(); await clickLoc(loc(i0)); await quiet(page); const s1 = await shapes(); await clickLoc(loc(i0)); await quiet(page); const s2 = await shapes();
        out.layer = { shapes: [s0, s1, s2] };
        checks.hidesLayer = s0 > 0 && s1 < s0 && s2 === s0;
      }
    }
    if (x.ariaPressed) {
      const states = await page.locator(t.selector).evaluateAll((es) => es.map((e) => e.getAttribute('aria-pressed')));
      checks.ariaPressed = states.every((s) => s === 'true' || s === 'false');
      if (x.filtersRowsByKind && idx.length > 1) {
        const k = idx[1];
        await clickLoc(loc(k)); await quiet(page);
        const r = await loc(k).evaluate((chip) => {
          const label = [...chip.childNodes].filter((n) => n.nodeType === 3).map((n) => n.nodeValue).join('').trim();
          const panel = chip.closest('.panel') || document;
          const rows = [...panel.querySelectorAll('.row')].filter((e) => window.__crawl.shown(e));
          return { label, pressed: chip.getAttribute('aria-pressed'), rows: rows.length, mismatched: rows.filter((row) => (row.querySelector('.tag')?.textContent || row.textContent).trim().indexOf(label) !== 0).length };
        });
        out.filter = r;
        checks.filtersRowsByKind = r.pressed === 'true' && r.rows > 0 && r.mismatched === 0;
      } else if (x.filtersRowsByKind) checks.filtersRowsByKind = false;
      // 저장소 칩(2.3.0, DEC-27): 글자 모양이 아닌 속성으로 본다. 행 0건 저장소 칩과 단계 태그가 있는 행에서 filtersRowsByKind 가 틀리기 때문이다
      if (x.filtersRowsByRepo) {
        const chips = await page.locator(t.selector).evaluateAll((es) => es.map((e) => ({ repo: e.getAttribute('data-repo-filter'), count: Number(e.querySelector('.n')?.textContent ?? 0), shown: window.__crawl.shown(e) })));
        const k = repoChipPick(chips);
        if (k < 0) { checks.filtersRowsByRepo = false; out.reason = '건수가 1 이상인 저장소 칩 없음'; }
        else {
          await clickLoc(loc(k)); await quiet(page);
          const r = await loc(k).evaluate((chip) => {
            const panel = chip.closest('.panel') || document;
            const rows = [...panel.querySelectorAll('.row')].filter((e) => window.__crawl.shown(e));
            return { repo: chip.getAttribute('data-repo-filter'), pressed: chip.getAttribute('aria-pressed'), tags: rows.map((row) => row.querySelector('[data-repo-tag]')?.getAttribute('data-repo-tag') ?? null) };
          });
          out.repoFilter = r;
          checks.filtersRowsByRepo = r.pressed === 'true' && rowsAllRepo(r.repo, r.tags);
        }
      }
    }
    if (x.syncsSelection) {
      // 선택되지 않은 요소를 먼저 누른다. 기능이 하나뿐이라 모두 이미 선택돼 있으면 그 요소를 다시 눌러 동기가 유지되는지 본다.
      const pickable = (cs) => (cs.some((c) => !c.selected) ? cs.filter((c) => !c.selected) : cs);
      const cands = pickable(await syncCandidates(page, t.selector, x.syncsSelection));
      out.syncCandidates = cands.length;
      if (!cands.length) { checks.syncsSelection = false; out.reason = '동기 목록에 이름이 있는 선택 가능 요소 없음'; }
      else {
        const c = cands[0];
        await clickLoc(loc(c.i)); await quiet(page);
        const st = await syncState(page, x.syncsSelection, c.label);
        out.sync = { label: c.label, lists: st };
        checks.syncsSelection = syncOk(st);
        for (const key of x.keys || []) {
          await reopen();
          const kc = pickable(await syncCandidates(page, t.selector, x.syncsSelection));
          const z = kc[0];
          if (!z) { checks[`key ${JSON.stringify(key)}`] = false; continue; }
          await loc(z.i).focus(); await page.keyboard.press(key === ' ' ? 'Space' : key); await quiet(page);
          const ks = await syncState(page, x.syncsSelection, z.label);
          checks[`key ${JSON.stringify(key)}`] = syncOk(ks);
        }
      }
    }
    if (x.dblclickClearsFocus || x.escapeKey) {
      const state = () => loc(i0).evaluate((w) => `${w.className}|${w.querySelector('svg')?.getAttribute('class') || ''}`);
      const selSel = budgetSel;
      const s0 = await state();
      const pick = async () => { const j = (await shownIdx(page, selSel))[0]; if (j == null) return false; await clickLoc(page.locator(selSel).nth(j)); await quiet(page); return true; };
      const r = { initial: s0 };
      if (x.dblclickClearsFocus) {
        if (!(await pick())) checks.dblclickClearsFocus = false;
        else { r.afterSelect = await state(); await loc(i0).dblclick({ position: { x: 4, y: 4 }, timeout: 3000 }).catch(() => loc(i0).dispatchEvent('dblclick')); await quiet(page); r.afterDblclick = await state(); checks.dblclickClearsFocus = r.afterSelect !== s0 && r.afterDblclick === s0; }
      }
      if (x.escapeKey) {
        await reopen();
        if (!(await pick())) checks.escapeKey = false;
        else { r.afterSelect2 = await state(); await page.keyboard.press('Escape'); await quiet(page); r.afterEscape = await state(); checks.escapeKey = r.afterSelect2 !== s0 && r.afterEscape === s0; }
      }
      out.focusState = r;
    }
    if (x.switchesCapture || x.stopsRotation) {
      const state = (i) => loc(i).evaluate((b) => { const box = b.closest('.live') || b.closest('.panel')?.querySelector('.live'); return `${box?.querySelector('.cnt')?.textContent || ''}|${box?.querySelector(':scope > img, img')?.getAttribute('src') || ''}`; });
      const k = idx.length > 1 ? idx[1] : idx[0];
      const s0 = await state(k); await clickLoc(loc(k)); await quiet(page); const s1 = await state(k);
      if (x.switchesCapture) checks.switchesCapture = idx.length > 1 ? s1 !== s0 : true;
      if (x.stopsRotation) { await page.waitForTimeout(6800); const s2 = await state(k); checks.stopsRotation = s2 === s1; out.capture = { states: [s0, s1, s2] }; }
    }
    if (x.togglesDetails) {
      const open0 = () => loc(i0).evaluate((e) => !!e.closest('details')?.open);
      const o0 = await open0(); await clickLoc(loc(i0)); await quiet(page); const o1 = await open0(); await clickLoc(loc(i0)); await quiet(page); const o2 = await open0();
      out.details = { open: [o0, o1, o2] };
      checks.togglesDetails = o1 !== o0 && o2 === o0;
    }
    if (x.switchesDetail) {
      const k = idx[idx.length - 1];
      const label = await loc(k).evaluate((e) => window.__crawl.label(e));
      await clickLoc(loc(k)); await quiet(page);
      const d = await loc(k).evaluate((e) => (e.closest('.panel')?.querySelector('.detail')?.textContent || '').replace(/\s+/g, ' '));
      out.detail = { label, detailHasLabel: d.includes(label) };
      checks.switchesDetail = !!label && d.includes(label);
    }

    // 「구조」 화면(2.1.0): 상태를 해시로 옮기는 요소. 한 번 눌러 해시·스크롤·강조·목록이 어떻게 바뀌는지 함께 잰다
    const movesState = x.setsFocus || x.setsFlow || x.hashPattern || x.queryParam || x.focusUnchanged
      || x.scrollYUnchanged || x.highlightsTouchingEdges || x.movesFocusUp || x.switchesView || x.growsList || x.chipText;
    if (movesState) {
      await reopen();
      const fresh = await shownIdx(page, t.selector);
      if (!fresh.length) { out.reason = '다시 연 화면에 요소 없음'; checks.movesState = false; }
      else {
        // 토글은 켜는 쪽을 본다. 이미 눌린 것을 누르면 아무것도 바뀌지 않는다
        const pressed = await page.locator(t.selector).evaluateAll((es) => es.map((e) => e.getAttribute('aria-pressed')));
        const j = fresh.find((i) => pressed[i] === 'false') ?? fresh[0];
        const hashNow = () => page.evaluate(() => location.hash);
        // scrollY 는 맨 위에서 재면 0 → 0 이라 아무것도 재지 않는다. 내릴 수 있는 만큼 내린 뒤 잰다
        if (x.scrollYUnchanged) await page.evaluate(() => window.scrollTo(0, Math.min(120, Math.max(0, document.documentElement.scrollHeight - window.innerHeight))));
        const h0 = await hashNow(), y0 = await page.evaluate(() => window.scrollY);
        const view0 = x.switchesView ? await presentView(page, x.switchesView) : null;
        const edge0 = x.highlightsTouchingEdges ? await shownCount(page, x.highlightsTouchingEdges) : null;
        const list0 = x.growsList ? await listSize(page, x.growsList) : null;
        await clickLoc(loc(j)); await quiet(page);
        const h1 = await hashNow(), y1 = await page.evaluate(() => window.scrollY);
        out.state = { hash: [h0, h1], scrollY: [y0, y1] };

        if (x.setsFocus) {
          const pre = focusPrefixes(x.setsFocus), seg = focusSeg(h1);
          checks.setsFocus = h1 !== h0 && hashSegs(h1)[0] === 'architecture' && !!seg && pre.some((p) => (p ? seg.startsWith(p) : true));
          out.state.focus = seg;
        }
        if (x.setsFlow) { const segs = hashSegs(h1); checks.setsFlow = h1 !== h0 && segs[0] === 'architecture' && segs.length >= 3; }
        if (x.hashPattern) checks.hashPattern = patternRegex(x.hashPattern).test(h1);
        if (x.queryParam) { const q = new URLSearchParams(String(h1).split('?')[1] || ''); checks.queryParam = q.has(x.queryParam); out.state.query = String(h1).split('?')[1] || ''; }
        if (x.focusUnchanged) checks.focusUnchanged = h1 === h0;
        if (x.scrollYUnchanged) checks.scrollYUnchanged = y1 === y0;
        if (x.highlightsTouchingEdges) { const edge1 = await shownCount(page, x.highlightsTouchingEdges); out.state.highlight = [edge0, edge1]; checks.highlightsTouchingEdges = edge0 === 0 && edge1 > 0; }
        if (x.movesFocusUp) { checks.movesFocusUp = h1 !== h0 && hashSegs(h1).length < hashSegs(h0).length; }
        if (x.switchesView) {
          const view1 = await presentView(page, x.switchesView);
          out.state.view = [view0, view1];
          checks.switchesView = view0.length === 1 && view1.length === 1 && view0[0] !== view1[0];
        }
        if (x.growsList) { const list1 = await listSize(page, x.growsList); out.state.list = [list0, list1]; checks.growsList = list1 > list0; }
        if (x.chipText) {
          // 화면이 자료를 더 받아 와야 바뀌는 칩이 있다(수준 토글이 architecture.json 을 처음 받는 자리).
          // 한 번만 읽으면 받기 전 상태를 재므로 문구가 나올 때까지 잠깐 기다린다
          const re = chipRegex(x.chipText);
          const read = () => page.locator('.am-bar .chip').evaluateAll((es) => es.map((e) => (e.textContent || '').replace(/\s+/g, ' ').trim()));
          let texts = await read();
          for (let k = 0; k < 12 && !texts.some((tx) => re.test(tx)); k++) { await page.waitForTimeout(300); texts = await read(); }
          out.state.chips = texts;
          checks.chipText = texts.some((tx) => re.test(tx));
        }
        // 키보드로도 같은 일이 일어나는지. 다시 열고 초점을 준 뒤 누른다
        for (const key of (x.setsFocus || x.setsFlow) ? x.keys || [] : []) {
          await reopen();
          const kf = await shownIdx(page, t.selector);
          if (!kf.length) { checks[`key ${JSON.stringify(key)}`] = false; continue; }
          const k0 = await hashNow();
          await loc(kf[0]).focus(); await page.keyboard.press(key === ' ' ? 'Space' : key); await quiet(page);
          checks[`key ${JSON.stringify(key)}`] = (await hashNow()) !== k0;
        }
      }
    }
  } else checks.kind = false;
  out.checks = checks;
  out.pass = Object.values(checks).every(Boolean) && !unknownKeys.length;
  return out;
}

/** clickBudget 선택자 순서대로 누르고 마지막 선택자가 보이는지. 다음 선택자가 이미 보이면 그 단계를 건너뛴다. */
export async function measureClickBudget(page, base, seq, ctx = null) {
  await reloadOverview(page, base);
  const steps = []; let clicks = 0;
  const vis = async (sel, timeout) => { try { await page.locator(sel).first().waitFor({ state: 'visible', timeout }); return true; } catch { return false; } };
  try {
    for (let i = 0; i < seq.length - 1; i++) {
      if (i > 0 && await vis(seq[i + 1], 300)) { steps.push(`skip ${seq[i]}`); continue; }
      if (!(await vis(seq[i], i === 0 ? 1000 : 2500))) return { pass: false, clicks, steps, reason: `${seq[i]} 보이지 않음`, hash: await page.evaluate(() => location.hash) };
      steps.push(`${await clickLoc(page.locator(seq[i]).first())} ${seq[i]}`); clicks++; await settledNav(page, ctx);
    }
    const ok = await vis(seq[seq.length - 1], 3000);
    return { pass: ok && clicks <= 3, clicks, steps, hash: await page.evaluate(() => location.hash), reason: ok ? undefined : `${seq[seq.length - 1]} 보이지 않음` };
  } catch (e) { return { pass: false, clicks, steps, reason: String(e.message).slice(0, 200) }; }
}

async function tabTo(page, sel, max = 250) {
  await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab');
    if (await page.evaluate((s) => { try { return !!document.activeElement?.matches(s); } catch { return false; } }, sel)) return i + 1;
  }
  return null;
}

/** 키보드 경로: 선택자는 clickBudget[0]·[1], stopsAnimation·stopsRotation을 가진 표 요소에서 가져온다. */
export async function measureKeyboard(page, base, targets, { noJourneys = false } = {}) {
  const find = (k) => targets.overview.find((t) => t.expect?.[k]);
  const byPattern = (sel) => targets.overview.find((t) => t.selector === sel);
  const steps = [], rings = [];
  const [selPick, selOpen] = targets.clickBudget;
  // 1. Tab → 선택 요소, Enter → 선택 동기. 여정이 0건이면 1·2단계는 누를 것이 없어 건너뛴다(2.2.0)
  if (noJourneys) steps.push({ step: `Tab → ${selPick}, Enter · Tab → ${selOpen}, Enter`, pass: null, skipped: '여정 0건' });
  else await reloadOverview(page, base);
  if (!noJourneys) {
    const tabs = await tabTo(page, selPick);
    const r = { step: `Tab → ${selPick}, Enter`, tabs };
    if (tabs == null) Object.assign(r, { pass: false, reason: 'Tab으로 닿지 않음' });
    else {
      rings.push(await C(page, 'focusRing'));
      const label = await page.evaluate(() => window.__crawl.label(document.activeElement));
      await page.keyboard.press('Enter'); await quiet(page);
      const sels = byPattern(selPick)?.expect?.syncsSelection || [];
      const st = sels.length ? await syncState(page, sels, label) : [];
      Object.assign(r, { label, sync: st, pass: sels.length > 0 && syncOk(st) });
      if (!sels.length) r.reason = '표에 syncsSelection 없음';
    }
    steps.push(r);
  }
  // 2. Tab → 기능 화면 링크, Enter → 패턴
  if (!noJourneys) {
    const tabs = await tabTo(page, selOpen);
    const pat = byPattern(selOpen)?.expect?.pattern;
    const r = { step: `Tab → ${selOpen}, Enter`, tabs, expectPattern: pat };
    if (tabs == null) Object.assign(r, { pass: false, reason: 'Tab으로 닿지 않음' });
    else {
      rings.push(await C(page, 'focusRing'));
      await page.keyboard.press('Enter'); await quiet(page);
      r.hash = await page.evaluate(() => location.hash);
      r.pass = !!pat && patternRegex(pat).test(r.hash);
    }
    steps.push(r);
  }
  // 3. 전광판 정지 Space
  const pause = find('stopsAnimation');
  await reloadOverview(page, base);
  {
    const r = { step: `Tab → ${pause?.selector}, Space` };
    const tabs = pause ? await tabTo(page, pause.selector) : null;
    r.tabs = tabs;
    if (tabs == null) Object.assign(r, { pass: false, reason: pause ? 'Tab으로 닿지 않음' : '표에 stopsAnimation 요소 없음' });
    else {
      rings.push(await C(page, 'focusRing'));
      const p0 = await page.evaluate(() => document.activeElement.getAttribute('aria-pressed'));
      await page.keyboard.press('Space'); await quiet(page);
      const p1 = await page.evaluate(() => document.activeElement.getAttribute('aria-pressed'));
      Object.assign(r, { pressed: [p0, p1], pass: p0 != null && p0 !== p1 });
    }
    steps.push(r);
  }
  // 4. 캡처 썸네일 Space → 회전 정지(요소가 없으면 건너뜀)
  const thumb = find('stopsRotation');
  await reloadOverview(page, base);
  {
    const r = { step: `Tab → ${thumb?.selector}, Space` };
    const present = thumb ? (await shownIdx(page, thumb.selector)).length > 0 : false;
    if (!present) Object.assign(r, { pass: null, skipped: '썸네일 없음' });
    else {
      r.tabs = await tabTo(page, thumb.selector);
      if (r.tabs == null) Object.assign(r, { pass: false, reason: 'Tab으로 닿지 않음' });
      else {
        rings.push(await C(page, 'focusRing'));
        const state = () => page.evaluate(() => { const b = document.activeElement; const box = b.closest('.live') || b.closest('.panel')?.querySelector('.live'); return `${box?.querySelector('.cnt')?.textContent || ''}|${box?.querySelector('img')?.getAttribute('src') || ''}`; });
        await page.keyboard.press('Space'); await quiet(page);
        const s1 = await state(); await page.waitForTimeout(6800); const s2 = await state();
        Object.assign(r, { states: [s1, s2], pass: s1 === s2 });
      }
    }
    steps.push(r);
  }
  // 5. 초점 고리
  const ringsFound = rings.filter(Boolean);
  steps.push({ step: ':focus-visible 고리 2px', rings: ringsFound, pass: ringsFound.length > 0 && ringsFound.every((x) => x.ok) });
  return { pass: steps.every((s) => s.pass !== false), steps };
}

/** 클릭 대상 표 요소가 이동할 화면. 이동 요소가 아니면 overview. */
const targetScreen = (ctx, t) => { const p = t?.expect?.pattern; return p ? ctx.routes.find((r) => r.pattern === p)?.screen ?? 'overview' : 'overview'; };

/** SC-14 전체. 한 컨텍스트·한 페이지를 쓴다. only(화면 이름)가 있으면 그 화면 범위만 본다. */
export async function runRoutes(browser, { base, served, targetsPath, overviewOnly, blockFonts, only = null }) {
  if (only && !SCREENS.includes(only)) throw new Error(`--only는 ${SCREENS.join('|')} 중 하나`);
  const scope = (screen) => !only || screen === only;
  const t0 = Date.now();
  const targets = JSON.parse(readFileSync(targetsPath, 'utf8'));
  let data = null;
  try { data = await fetchJson(`${base}data/data.json`); } catch (e) { data = null; }
  const ctx = buildRouteIndex(targets, [{ name: 'data.json', data: data || {} }, { name: 'overview.json', data: served }]);
  // 표의 when 이 보는 값. 개요 자료에 data.json 의 구조 절 수를 얹는다
  const facts = whenFacts(served, data);
  const { ctx: bctx, page, log } = await openCrawlContext(browser, { generatedAt: served.generatedAt, blockFonts });
  const timing = {};
  try {
    await reloadOverview(page, base);
    const selectors = targets.overview.map((t) => t.selector);
    const inter = scope('overview') ? await C(page, 'interactive', selectors) : { interactive: null, unlisted: [], skipped: '--only 범위 밖' };
    let t = Date.now();
    const overviewTargets = [];
    for (const target of targets.overview) overviewTargets.push(await checkOverviewTarget(page, log, ctx, target, { base, served: facts, overviewOnly, budgetSel: targets.clickBudget[0], scope }));
    timing.overviewTargets = Date.now() - t; t = Date.now();
    const budgetScreen = targetScreen(ctx, targets.overview.find((o) => o.selector === targets.clickBudget[1]));
    // 여정이 0건이면(2.2.0, 여러 저장소 워크스페이스 상위 등) 기능 지도에 누를 것이 없어 클릭 예산과 키보드 1·2단계를 건너뛴다(예산 검사의 DEC-25 와 같은 조건)
    const noJourneys = !(served.journeys || []).length;
    const clickBudget = noJourneys ? { pass: null, skipped: '여정 0건' } : scope(budgetScreen) ? await measureClickBudget(page, base, targets.clickBudget, ctx) : { pass: null, skipped: '--only 범위 밖' };
    const keyboard = scope('overview') ? await measureKeyboard(page, base, targets, { noJourneys }) : { pass: null, skipped: '--only 범위 밖' };
    timing.clickBudgetKeyboard = Date.now() - t; t = Date.now();
    // 1.3.0: 개요 밖 화면(targets.screens)도 대화형 요소를 표와 대조하고 그 화면의 행을 판정한다. 개요만 보는 실행에서는 건너뛴다
    const screens = {};
    for (const [screen, spec] of Object.entries(targets.screens || {})) {
      if (overviewOnly || !scope(screen)) { screens[screen] = { skipped: overviewOnly ? '--overview-only' : '--only 범위 밖' }; continue; }
      // 화면 조건: 그 화면이 없는 프로젝트(예: 구조 절이 없는 자료)에서는 표를 돌리지 않는다
      if (spec.when && !whenHolds(spec.when, facts)) { screens[screen] = { skipped: `조건 불충족(${spec.when})` }; continue; }
      const open = () => openScreen(page, base, spec.hash, screen);
      await open();
      const si = await C(page, 'interactive', spec.targets.map((x) => x.selector));
      const rows = [];
      for (const target of spec.targets) rows.push(await checkOverviewTarget(page, log, ctx, target, { base, served: facts, overviewOnly, budgetSel: targets.clickBudget[0], scope, open, screen }));
      screens[screen] = { hash: spec.hash, interactive: si.interactive, unlisted: si.unlisted, targets: rows };
    }
    timing.screens = Date.now() - t; t = Date.now();
    let routes, patternsMissing;
    if (overviewOnly) { routes = { skipped: '--overview-only' }; patternsMissing = { skipped: '--overview-only' }; }
    else {
      await reloadOverview(page, base);
      routes = await crawlRoutes(page, log, ctx, { scope, facts });
      // 표에서 optional인 패턴(예: 마일스톤을 쓰지 않는 프로젝트의 마일스톤 경로)과 when 이 거짓인 패턴은 개체가 없어도 실패로 세지 않는다
      const optionalPat = new Set(targets.routes.filter((r) => r.optional || (r.when && !whenHolds(r.when, facts))).map((r) => r.pattern));
      patternsMissing = routes.byPattern.filter((p) => p.entities === 0 && !optionalPat.has(p.pattern)).map((p) => ({ pattern: p.pattern, reason: '자료에 개체 없음(방문 못 함)' }));
      timing.routes = Date.now() - t;
    }
    const screenRows = Object.values(screens).flatMap((x) => x.targets || []);
    const navMissing = sum([...overviewTargets, ...screenRows].map((o) => o.screenAttrMissing || 0));
    const summary = {
      targets: { pass: overviewTargets.filter((o) => o.pass === true).length, fail: overviewTargets.filter((o) => o.pass === false).length, skipped: overviewTargets.filter((o) => o.pass === null).length },
      interactive: inter.interactive, unlisted: inter.unlisted.length,
      visits: routes.visits ?? null, visitsPassed: routes.passed ?? null, visitFailures: routes.failures?.length ?? null, offPattern: routes.offPattern?.length ?? null,
      screenAttrMissing: (routes.screenAttrMissing || 0) + navMissing,
      screens: Object.fromEntries(Object.entries(screens).map(([k, x]) => [k, x.skipped ? { skipped: x.skipped } : { interactive: x.interactive, unlisted: x.unlisted.length,
        targets: { pass: x.targets.filter((o) => o.pass === true).length, fail: x.targets.filter((o) => o.pass === false).length, skipped: x.targets.filter((o) => o.pass === null).length } }])),
    };
    const screensOk = Object.values(screens).every((x) => x.skipped || (x.unlisted.length === 0 && x.targets.every((o) => o.pass !== false)));
    const pass = overviewTargets.every((o) => o.pass !== false) && inter.unlisted.length === 0 && screensOk
      && (overviewOnly || (routes.failures.length === 0 && routes.offPattern.length === 0 && patternsMissing.length === 0))
      && summary.screenAttrMissing === 0 && (clickBudget.pass !== false || (overviewOnly && (clickBudget.deferred = DEFERRED))) && keyboard.pass !== false;
    return { pass, summary, overviewTargets, unlisted: inter.unlisted, screens, routes, patternsMissing, clickBudget, keyboard,
      dataJson: !!data, overviewOnly: !!overviewOnly, only, runtimeMs: Date.now() - t0, timing, targets: resolve(targetsPath) };
  } finally { await bctx.close(); }
}

// ───────────────────────── 명령 ─────────────────────────

export function parseArgs(argv) {
  const o = {}; const bool = new Set(['overview-only', 'block-fonts', 'help']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`알 수 없는 인자: ${a}`);
    const key = a.slice(2);
    if (bool.has(key)) { o[key] = true; continue; }
    const v = argv[++i];
    if (v == null || v.startsWith('--')) throw new Error(`${a} 값 없음`);
    o[key] = v;
  }
  return o;
}

async function main() {
  let a;
  try { a = parseArgs(process.argv.slice(2)); } catch (e) { console.error(`${e.message}\n${USAGE}`); process.exit(2); }
  if (a.help) { console.log(USAGE); return; }
  if (!a.url || !a.targets || (a.only && !SCREENS.includes(a.only))) { console.error(USAGE); process.exit(2); }
  const base = a.url.endsWith('/') ? a.url : `${a.url}/`;
  const served = await fetchJson(`${base}data/overview.json`);
  const browser = await launchBrowser(base);
  let r;
  try { r = await runRoutes(browser, { base, served, targetsPath: resolve(a.targets), overviewOnly: !!a['overview-only'], blockFonts: !!a['block-fonts'], only: a.only || null }); } finally { await browser.close(); }
  if (a.json) { mkdirSync(dirname(resolve(a.json)), { recursive: true }); writeFileSync(resolve(a.json), JSON.stringify(r, null, 2)); }
  console.log(`route-crawl ${r.pass ? 'PASS' : 'FAIL'}${a.only ? ` --only ${a.only}` : ''} ${JSON.stringify(r.summary)} ${r.runtimeMs}ms`);
  const bad = (x) => x && x.pass === false;
  for (const o of r.overviewTargets.filter(bad)) console.log(`  표 요소 실패: ${o.name} ${o.reason || JSON.stringify(o.checks)}`);
  for (const u of r.unlisted.slice(0, 10)) console.log(`  표에 없는 대화형 요소: ${u.at} ${u.text}`);
  for (const [k, x] of Object.entries(r.screens || {})) {
    for (const o of (x.targets || []).filter(bad)) console.log(`  표 요소 실패: [${k}] ${o.name} ${o.reason || JSON.stringify(o.checks)}`);
    for (const u of (x.unlisted || []).slice(0, 10)) console.log(`  표에 없는 대화형 요소: [${k}] ${u.at} ${u.text}`);
  }
  if (Array.isArray(r.patternsMissing)) for (const p of r.patternsMissing) console.log(`  개체 없는 패턴: ${p.pattern}`);
  if (Array.isArray(r.routes.failures)) for (const v of r.routes.failures.slice(0, 15)) console.log(`  방문 실패: ${v.hash} ${v.check} ${JSON.stringify(v.content)}${v.errors.length ? ` 오류 ${v.errors[0]}` : ''}${v.screenOk === false ? ` 화면 ${v.screen}` : ''}`);
  if (r.routes.offPattern?.length) console.log(`  패턴 밖 링크: ${r.routes.offPattern.slice(0, 10).join(' ')}`);
  if (bad(r.clickBudget) && !r.clickBudget.deferred) console.log(`  클릭 예산 실패: ${r.clickBudget.reason}`);
  if (bad(r.keyboard)) console.log(`  키보드 실패: ${JSON.stringify(r.keyboard.steps.filter(bad).map((x) => x.step))}`);
  process.exit(r.pass ? 0 : 1);
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) main().catch((e) => { console.error(e.stack || e); process.exit(2); });
