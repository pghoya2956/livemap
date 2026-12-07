// 화면 예산 검사: 첫 화면(개요)이 단순함 규칙을 지키는지 잰다. 어기면 CI가 실패한다.
//   CSP 아래 오류 0(바탕 --bg) · 1440×900에서 스크롤 없음 · 패널 8 이하 · 목록 묶음마다 6행 이하 · 기능 지도 12행 이하
//   · 내비(엔진 메뉴 6 + 설정한 바깥 링크)가 예산 안이고 모두 보임 · #root 글자에 시스템 식별자 0 · 기능 지도 선택 → a.open → 단계 카드 → 단계 상세 3번 안
//   · 패널 숨은 스크롤 0 · 모션 줄임에서 애니메이션 0 · 범례 상태 모양 4종 구분 · 모션 줄임 스크린샷
// 임계값은 map/config.json의 budget(viewport·maxPanels·maxRowsPerPanel·navItems)이다.
// 1.3.0: 로드맵 화면 절(-g 로드맵)과 캡처 패널 절(-g 캡처)을 더한다. 로드맵은 개요 임계값을 물려받지 않고 개수 상한 없이 성질만 잰다.
// 2.4.0: 바깥 링크 절(-g 바깥). 설정 nav.links 로 링크를 붙인 프로젝트에서만 잰다(overview.json 에 navLinks 가 없으면 skip).
// 2.5.0: 개요 검사를 예산 뷰포트와 좁은 뷰포트(1280×720, 1040×732) × 테마(어두운, 밝은)마다 돌린다(playwright.config.mjs 의 projects).
//   글자 12px 이상, 글자 대비 4.5:1 이상, 첫 화면 네 패널(진척, 마일스톤, 특보, 기능 현황) 절을 더했다. 좁은 배치에서는 두 보기(현황, 기능 지도와 변경)를 다 잰다.
//   하위 화면(로드맵, 캡처, 구조)과 화면 이동 검사는 기준 프로젝트(예산 뷰포트, 어두운 테마)에서만 돈다.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// 설정·스크린샷은 프로젝트 루트(cwd) 기준이다. 패키지 폴더 기준으로 쓰면 산출물이 node_modules 안에 생긴다.
const cfg = JSON.parse(readFileSync(resolve(process.cwd(), 'map/config.json'), 'utf8')).budget;
const IDENT = /\/api\/|\.tsx\b|\.mjs\b|\.sql\b|\bweb\/src\b|\b[0-9a-f]{7,40}\b/;

// 프로젝트(2.5.0): metadata.theme 이 있으면 주소 인자 ?theme= 로 테마를 고정한다. 기준 프로젝트(metadata.base)나 projects 없이 부르면 2.4.0 과 같다
const meta = () => test.info().project.metadata || {};
const isBase = () => !meta().theme || !!meta().base;
const BG = { dark: 'rgb(5, 7, 10)', light: 'rgb(242, 244, 247)' };
const onlyBase = () => test.skip(!isBase(), '기준 프로젝트(예산 뷰포트, 어두운 테마)에서만 잰다');
// 좁은 배치(2.5.0)면 개요 보기 탭이 보인다. 넓은 화면에서는 두 보기의 패널이 함께 보여 보기를 바꿀 일이 없다
const views = async (page) => ((await page.locator('.ovtabs').isVisible()) ? ['status', 'map'] : [null]);
const showView = async (page, v) => { if (v) { await page.locator('.ovtabs button').nth(v === 'map' ? 1 : 0).click(); await page.waitForTimeout(150); } };
const productEmpty = (page) => page.evaluate(() => fetch('data/overview.json', { cache: 'no-store' }).then((r) => r.json()).then((o) => !!o.productEmpty));

const openOverview = async (page) => {
  await page.goto(`/map/${meta().theme ? `?theme=${meta().theme}` : ''}#/overview`);
  await page.waitForSelector('.panel', { timeout: 10_000 });
  await page.evaluate(() => document.fonts.ready);
};

test('CSP 아래서 오류 없이 렌더된다', async ({ page }) => {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`)));
  await openOverview(page);
  expect(errors, errors.join('\n')).toEqual([]);
  const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bg).toBe(BG[meta().theme || 'dark']);
});

test('개요는 한 화면에 들어간다', async ({ page }) => {
  await openOverview(page);
  // 제품 축이 빈 개요(.grid.work)에는 좁은 배치가 없다. 좁은 뷰포트에서는 2.4.0 처럼 세로로 스크롤한다
  test.skip(!isBase() && await productEmpty(page), '제품 축이 빈 개요는 좁은 배치가 없다');
  for (const v of await views(page)) {
    await showView(page, v);
    const [scrollH, clientH, scrollW, clientW] = await page.evaluate(() => [document.documentElement.scrollHeight, document.documentElement.clientHeight, document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(scrollH, `${v || ''} 스크롤 높이 ${scrollH} > 뷰포트 ${clientH}`).toBeLessThanOrEqual(clientH);
    expect(scrollW, `${v || ''} 가로 ${scrollW} > 뷰포트 ${clientW}`).toBeLessThanOrEqual(isBase() ? cfg.viewport[0] : clientW);
  }
});

test('첫 화면에 진척, 마일스톤, 특보, 기능 현황이 다 보인다', async ({ page }) => {
  await openOverview(page);
  test.skip(await productEmpty(page), '제품 축이 빈 개요는 패널이 다르다');
  const out = await page.evaluate(() => {
    const want = { 진척: /^진척$/, 마일스톤: /^(마일스톤|로드맵)$/, 특보: /^특보$/, '기능 현황': /^기능 현황$/ };
    return Object.entries(want).filter(([, re]) => {
      const p = [...document.querySelectorAll('.panel')].find((x) => re.test(x.querySelector('h2')?.textContent.trim() || ''));
      if (!p || getComputedStyle(p).display === 'none') return true;
      const r = p.getBoundingClientRect();
      return !(r.width > 0 && r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight + 0.5 && r.right <= innerWidth + 0.5);
    }).map(([k]) => k);
  });
  expect(out, `첫 화면에 다 보이지 않는 패널: ${out.join(', ')}`).toEqual([]);
});

// 글자(2.5.0): 엔진이 정하는 글자 크기와 색이라 프로젝트 문구가 달라도 판정이 같다. 보이는 글자 요소만 센다.
// 대비는 글자색과, 조상의 배경색을 겹쳐 칠한 값으로 잰다. 캡처 그림 위 글자(.live, .thumbs)는 그림 위라 뺀다. 지도 배지(.badge)는 2.5.1 부터 토큰 색이라 잰다.
// 2.5.1: 반투명 강조색이 color-mix 라 계산값이 color(srgb r g b / a)로 나온다. rgb() 와 같이 읽어 겹쳐 칠한다
const textReport = (page) => page.evaluate(() => {
  const shown = (e) => { const r = e.getBoundingClientRect(); if (!r.width || !r.height) return false; for (let x = e; x; x = x.parentElement) { const c = getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden' || +c.opacity === 0) return false; } return true; };
  const leaves = [...document.querySelectorAll('#root *')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && shown(e));
  const rgb = (v) => { const m = /rgba?\(([^)]+)\)/.exec(v); if (m) { const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [r, g, b, a]; } const s = /color\(srgb ([^)]+)\)/.exec(v); if (!s) return null; const [r, g, b, a = 1] = s[1].split(/[ /]+/).filter(Boolean).map(Number); return [r * 255, g * 255, b * 255, a]; };
  const lum = ([r, g, b]) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
  const bgOf = (e) => { const st = []; for (let x = e; x; x = x.parentElement) { const c = rgb(getComputedStyle(x).backgroundColor); if (c && c[3] > 0) { st.push(c); if (c[3] >= 1) break; } } return st.reverse().reduce((b, c) => over(c, b), [255, 255, 255, 1]); };
  const name = (e) => `${(e.className?.baseVal ?? e.className) || e.tagName}「${e.textContent.trim().slice(0, 14)}」`;
  const small = leaves.filter((e) => parseFloat(getComputedStyle(e).fontSize) < 12).map((e) => `${name(e)} ${getComputedStyle(e).fontSize}`);
  const low = [];
  for (const e of leaves) {
    if (e.closest('.live, .thumbs')) continue;
    const cs = getComputedStyle(e), svg = e instanceof SVGElement;
    const c = rgb(svg ? cs.fill : cs.color); if (!c) continue;
    const bg = bgOf(svg ? e.closest('div, section') : e), fg = over(c, bg);
    const a = lum(fg), b = lum(bg), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (ratio < 4.5) low.push(`${name(e)} ${ratio.toFixed(2)}`);
  }
  return { small, low };
});

test('개요 글자는 12px 이상이고 대비가 4.5:1 이상이다', async ({ page }) => {
  await openOverview(page);
  for (const v of await views(page)) {
    await showView(page, v);
    const { small, low } = await textReport(page);
    expect(small, `${v || ''} 12px 보다 작은 글자\n${small.join('\n')}`).toEqual([]);
    expect(low, `${v || ''} 대비 4.5:1 미만\n${low.join('\n')}`).toEqual([]);
  }
});

test('패널·행·내비 수가 예산 안이고 내비가 모두 보인다', async ({ page }) => {
  await openOverview(page);
  expect(await page.locator('.panel').count()).toBeLessThanOrEqual(cfg.maxPanels);
  const nav = page.locator('.nav a');
  expect(await nav.count()).toBeLessThanOrEqual(cfg.navItems);
  for (let i = 0; i < await nav.count(); i += 1) await expect(nav.nth(i)).toBeVisible();
  const lists = page.locator('.panel[data-budget="list"]');
  for (let i = 0; i < await lists.count(); i += 1) {
    const rows = await lists.nth(i).locator('.row, .bar').count();
    // 한 패널에 목록 묶음(.rows)이 여럿이면 묶음마다 6행 이하로 본다.
    const groups = await lists.nth(i).locator('.rows, .bars').count();
    expect(rows, `패널 ${i} 행 ${rows}`).toBeLessThanOrEqual(cfg.maxRowsPerPanel * Math.max(1, groups));
  }
  const matrix = page.locator('.panel[data-budget="matrix"] .jrow');
  expect(await matrix.count()).toBeLessThanOrEqual(12);
});

// 바깥 링크(2.4.0): 프로젝트가 설정으로 붙인 링크가 위쪽 바를 깨지 않는지 잰다. 링크가 없는 프로젝트는 건너뛰므로 판 올림만으로 새로 실패하지 않는다.
// 위쪽 바는 자리가 모자라면 넘치지 않고 프로젝트 이름이 말줄임으로 줄어든다. 그래서 가로 넘침이 아니라 이름이 잘렸는지와 남는 폭을 잰다.
// 남는 폭은 메뉴 끝과 알약 묶음 사이에서 간격(TOP_GAP)을 뺀 값이고 TOP_SLACK 이상이어야 한다.
// 신선도 알약은 자료 나이에 따라 폭이 달라진다(「LIVE」 58px, 「20시간 전 자료」 91px). 언제 재도 결과가 같도록 화면의 시각을 자료를 만든 때로 고정해
// 가장 좁은 「LIVE」로 재고, 배포된 화면에서 그 알약이 33px 까지 넓어지는 몫은 TOP_SLACK 이 맡는다. 묵은 정적 export 를 재도 같은 판정이 나온다
const TOP_GAP = 28, TOP_SLACK = 40;
test('바깥 링크가 있어도 위쪽 바 메뉴가 한 줄이고 프로젝트 이름이 잘리지 않는다', async ({ page }) => {
  onlyBase();
  const ov = await (await page.request.get('data/overview.json')).json();
  test.skip(!(ov.navLinks || []).length, '설정한 바깥 링크가 없다');
  await page.clock.setFixedTime(new Date(ov.generatedAt));
  await openOverview(page);
  const m = await page.evaluate(() => {
    const box = (sel) => document.querySelector(sel).getBoundingClientRect();
    // 항목마다 글자가 한 줄인지(높이가 줄 높이 + 위아래 여백 이하)와 윗변 위치. 자리가 모자라 글자가 꺾이면 모든 항목이 똑같이 두 줄이 되므로 서로 비교해서는 알 수 없다
    const items = [...document.querySelectorAll('.nav a')].map((a) => {
      const cs = getComputedStyle(a), r = a.getBoundingClientRect();
      const line = (parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.45) + parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
      return { top: Math.round(r.top), wrapped: r.height > line + 1 };
    });
    const name = document.querySelector('.brand b');
    return {
      ext: [...document.querySelectorAll('.nav a.ext')].map((a) => a.getAttribute('href')),
      wrapped: items.filter((i) => i.wrapped).length, rows: new Set(items.map((i) => i.top)).size, nameCut: name.scrollWidth - name.clientWidth,
      free: Math.round(box('.top .right').left - box('.nav').right),
      live: [...document.querySelectorAll('.top .right .pill')].some((p) => p.textContent.trim() === 'LIVE'),
    };
  });
  expect(m.ext, '화면의 바깥 링크 주소').toEqual(ov.navLinks.map((l) => l.href));
  expect(m.live, '신선도 알약이 LIVE 가 아니다(시각 고정이 듣지 않았다)').toBe(true);
  // 1279px 이하에서는 위쪽 바가 두 줄이고 메뉴 항목이 다음 줄로 넘어갈 수 있다. 한 줄 배치 폭에서만 잰다
  test.skip(page.viewportSize().width < 1280, '뷰포트가 한 줄 배치 폭(1280px)보다 좁다');
  expect(m.wrapped, `글자가 꺾인 메뉴 항목 ${m.wrapped}개`).toBe(0);
  expect(m.rows, `메뉴가 ${m.rows}줄이다`).toBe(1);
  expect(m.nameCut, `프로젝트 이름이 ${m.nameCut}px 잘린다. 바깥 링크를 줄이거나 라벨을 줄인다`).toBeLessThanOrEqual(0);
  expect(m.free, `메뉴와 알약 사이 여유 ${m.free - TOP_GAP}px < ${TOP_SLACK}px. 바깥 링크를 줄이거나 라벨을 줄인다`).toBeGreaterThanOrEqual(TOP_GAP + TOP_SLACK);
});

test('첫 화면에는 시스템 식별자가 없다', async ({ page }) => {
  await openOverview(page);
  const text = await page.locator('#root').innerText();
  const hit = text.split('\n').find((l) => IDENT.test(l));
  expect(hit, `식별자 노출: ${hit}`).toBeUndefined();
});

test('기능 지도 선택 → a.open → 단계 상세까지 3번 안에 닿는다', async ({ page }) => {
  onlyBase();
  await openOverview(page);
  // 여정이 0건인 프로젝트(여러 저장소 워크스페이스 상위 등)는 기능 지도가 비어 누를 것이 없다(DEC-25). 여정이 있으면 그대로 잰다
  test.skip(await page.locator('.jrow').count() === 0, '여정이 0건이라 기능 지도가 비었다');
  await page.locator('.jrow').first().click();
  await page.locator('a.open').click();
  await page.waitForSelector('.scene');
  await page.locator('.scene').first().click();
  await page.waitForSelector('.detail');
  expect(await page.locator('.detail .node').count()).toBeGreaterThan(0);
});

test('제품 축이 비면 저장소 패널', async ({ page }) => {
  await openOverview(page);
  // 2.3.0: 제품 축(여정·단계·화면·API·DB 함수)이 비면 overview.json 에 productEmpty 가 실리고, 개요는 기능 지도·화면 캡처 대신
  // 저장소·작업 패널을 그린다. 패키지에 ui/가 없어 화면 모듈을 부르지 못하므로 자료의 키만 보고 화면 요소를 센다
  const ov = await page.evaluate(() => fetch('data/overview.json', { cache: 'no-store' }).then((r) => r.json()));
  test.skip(!ov.productEmpty, '제품 축이 있다');
  expect(await page.locator('.mapwrap').count(), '기능 지도').toBe(0);
  expect(await page.locator('.capture').count(), '화면 캡처').toBe(0);
  expect(await page.locator('.panel.work-tasks').count(), '진행 중인 작업 패널').toBe(1);
});

test('패널 숨은 스크롤이 없다', async ({ page }) => {
  await openOverview(page);
  test.skip(!isBase() && await productEmpty(page), '제품 축이 빈 개요는 좁은 배치가 없다');
  for (const v of await views(page)) {
  await showView(page, v);
  // .panel·.pb·.rows와 패널 안 overflow-y auto/scroll 자손. 줄 수 제한 글자와 지도·캡처 상자는 뺀다.
  const hidden = await page.evaluate(() => {
    const set = new Set(document.querySelectorAll('.panel, .pb, .rows'));
    document.querySelectorAll('.panel *').forEach((e) => { const o = getComputedStyle(e).overflowY; if (o === 'auto' || o === 'scroll') set.add(e); });
    return [...set].filter((e) => !e.closest('.mapwrap, .live'))
      .filter((e) => { const c = getComputedStyle(e).webkitLineClamp; return !c || c === 'none'; })
      .filter((e) => e.scrollHeight - e.clientHeight > 1)
      .map((e) => `${e.className} ${e.closest('.panel')?.querySelector('h2')?.textContent || ''} +${e.scrollHeight - e.clientHeight}px`);
  });
  expect(hidden, `${v || ''} ${hidden.join('\n')}`).toEqual([]);
  }
});

test('범례 상태 모양 4종이 서로 다르다', async ({ page }) => {
  await openOverview(page);
  test.skip(await page.locator('.layers svg.stepmark').count() === 0, '기능이 없어 범례가 없다');
  // 동작 = 채운 원(테두리 없음), 목업 = 반원 채움 + 실선, 계획 = 채움 없음 + 실선, 구상 = 채움 없음 + 점선
  const kinds = await page.evaluate(() => {
    const WORD = { 동작: 'live', 목업: 'mock', 계획: 'planned', 구상: 'next' };
    return [...document.querySelectorAll('.layers svg.stepmark')].map((svg) => {
      const word = Object.keys(WORD).find((w) => (svg.closest('button')?.textContent || '').includes(w));
      const shapes = [...svg.querySelectorAll('circle, path')].map((s) => { const cs = getComputedStyle(s); return { tag: s.tagName, fill: cs.fill !== 'none' && cs.fillOpacity !== '0', stroke: cs.stroke !== 'none' && parseFloat(cs.strokeWidth) > 0, dash: cs.strokeDasharray !== 'none' }; });
      const filledCircle = shapes.some((x) => x.tag === 'circle' && x.fill && !x.stroke);
      const filledPath = shapes.some((x) => x.tag === 'path' && x.fill);
      const solid = shapes.some((x) => x.stroke && !x.dash), dashed = shapes.some((x) => x.stroke && x.dash);
      const kind = filledCircle && !solid && !dashed ? 'live' : filledPath && solid ? 'mock' : dashed ? 'next' : solid ? 'planned' : 'unknown';
      return { word, expect: WORD[word], kind };
    });
  });
  expect(kinds.filter((k) => k.expect).length, JSON.stringify(kinds)).toBe(4);
  for (const k of kinds.filter((x) => x.expect)) expect(k.kind, `${k.word} 표식`).toBe(k.expect);
});

test.describe('모션 줄임', () => {
  test.use({ reducedMotion: 'reduce' });

  test('모션 줄임에서 애니메이션이 없다', async ({ page }) => {
    await openOverview(page);
    await page.waitForTimeout(500);
    const names = await page.evaluate(() => document.getAnimations().map((a) => a.animationName || a.constructor.name));
    expect(names, names.join(', ')).toEqual([]);
  });

  test('개요 스크린샷(모션 줄임)', async ({ page }) => {
    await openOverview(page);
    await page.waitForTimeout(300);
    // 기준 프로젝트는 2.4.0 과 같은 이름(overview-1440.png), 그 밖은 뷰포트와 테마를 이름에 단다
    const { width, height } = page.viewportSize();
    const file = isBase() ? 'overview-1440.png' : `overview-${width}x${height}-${meta().theme}.png`;
    await page.screenshot({ path: resolve(process.cwd(), 'map/.out', file) });
  });
});

// ---- 로드맵 화면(1.3.0, DEC-26·DEC-44): 개요 임계값을 물려받지 않고 개수 상한 없이 성질만 잰다. data.roadmap이 비면 건너뛴다 ----
// 기대값은 data.json에서 이 파일 안에서 계산한다(패키지에 ui/가 없어 화면 모듈을 부르지 못한다). 규칙은 ui/lib/tree.js와 같다:
// 있는 선행만 선, 잠김 = 완료·진행이 아니고 선행 중 미완, 고른 길 = 고른 항목과 조상끼리·고른 항목과 자손끼리의 선.
const loadData = (page) => page.evaluate(() => fetch('data/data.json', { cache: 'no-store' }).then((r) => r.json()));
const openRoadmap = async (page, hash = '#/roadmap') => {
  await page.goto(`/map/${hash}`);
  await page.waitForSelector('[data-screen="roadmap"]', { timeout: 10_000 });
  await page.evaluate(() => document.fonts.ready);
  return loadData(page);
};
function roadmapModel(d) {
  const items = [...d.roadmap].sort((a, b) => a.order - b.order);
  const byId = new Map(items.map((m) => [m.id, m]));
  const deps = new Map(items.map((m) => [m.id, [...new Set((m.deps || []).map((x) => (typeof x === 'string' ? x : x.id)))].filter((x) => byId.has(x))]));
  const children = new Map(items.map((m) => [m.id, []]));
  for (const m of items) for (const x of deps.get(m.id)) children.get(x).push(m.id);
  const edges = items.flatMap((m) => deps.get(m.id).map((x) => `${x}>${m.id}`));
  const locked = items.filter((m) => !['완료', '진행'].includes(m.status) && deps.get(m.id).some((x) => byId.get(x).status !== '완료'));
  const reach = (id, next) => { const seen = new Set(); const st = [...next.get(id)]; while (st.length) { const x = st.pop(); if (x === id || seen.has(x)) continue; seen.add(x); st.push(...next.get(x)); } return seen; };
  const pathEdges = (id) => {
    const up = new Set([id, ...reach(id, deps)]), down = new Set([id, ...reach(id, children)]);
    return edges.filter((e) => { const [a, b] = e.split('>'); return (up.has(a) && up.has(b)) || (down.has(a) && down.has(b)); });
  };
  return { items, byId, deps, children, edges, locked, pathEdges };
}

test.describe('로드맵 화면', () => {
  test.beforeEach(() => onlyBase());
  test('SC-1·SC-2 로드맵: CSP 아래 오류 없이 노드 수·선 수가 자료와 같고 같은 열은 같은 x에 선다', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`)));
    const d = await openRoadmap(page);
    test.skip(!(d.roadmap || []).length, '로드맵 항목이 없다');
    await page.waitForSelector('.rt-node');
    const M = roadmapModel(d);
    expect(await page.locator('.rt-node').count(), '노드 수').toBe(M.items.length);
    expect((await page.$$eval('.rt-edge', (es) => es.map((e) => e.dataset.edge))).sort(), '선').toEqual([...M.edges].sort());
    // 열(.rt-col)마다 노드의 왼쪽 x가 하나이고 열끼리는 다르다
    const cols = await page.$$eval('.rt-col', (cs) => cs.map((c) => [...new Set([...c.querySelectorAll('.rt-node')].map((n) => Math.round(n.getBoundingClientRect().left)))]));
    for (const [i, xs] of cols.entries()) expect(xs.length, `열 ${i} 노드 x ${xs}`).toBeLessThanOrEqual(1);
    const xs = cols.filter((c) => c.length).map((c) => c[0]);
    expect(new Set(xs).size, '열끼리 x가 겹친다').toBe(xs.length);
    const left = Object.fromEntries(await page.$$eval('.rt-node', (ns) => ns.map((n) => [n.dataset.id, n.getBoundingClientRect().left])));
    if (!(d.milestones || []).length) {
      // 층 모드: 선행은 항목보다 왼쪽 열이다(순환 선은 뺀다)
      const cyc = new Set(await page.$$eval('.rt-edge.is-cyc', (es) => es.map((e) => e.dataset.edge)));
      for (const e of M.edges.filter((x) => !cyc.has(x))) { const [a, b] = e.split('>'); expect(left[a], `${e} 선행이 오른쪽`).toBeLessThan(left[b]); }
    } else {
      // 마일스톤 모드: 같은 마일스톤(목록에 없는 id는 미배정 하나로) 항목은 같은 열이다
      const known = new Set(d.milestones.map((m) => m.id));
      const group = new Map();
      for (const m of M.items) { const k = known.has(m.milestone) ? m.milestone : ''; group.set(k, [...(group.get(k) || []), Math.round(left[m.id])]); }
      for (const [k, ls] of group) expect(new Set(ls).size, `마일스톤 ${k || '없음'} 열이 갈림`).toBe(1);
    }
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('SC-3 로드맵: 잠긴 노드 이름에 "잠김"과 막는 선행 제목이 있다', async ({ page }) => {
    const d = await openRoadmap(page);
    test.skip(!(d.roadmap || []).length, '로드맵 항목이 없다');
    await page.waitForSelector('.rt-node');
    const M = roadmapModel(d);
    const names = Object.fromEntries(await page.$$eval('.rt-node', (ns) => ns.map((n) => [n.dataset.id, n.getAttribute('aria-label') || ''])));
    expect(Object.values(names).filter((n) => n.includes('잠김')).length, '잠김 수').toBe(M.locked.length);
    for (const m of M.locked) {
      const blocking = M.deps.get(m.id).filter((x) => M.byId.get(x).status !== '완료');
      for (const x of blocking) expect(names[m.id], `${m.id} 이름에 선행 ${x}`).toContain(M.byId.get(x).title);
    }
  });

  test('SC-4 로드맵: 노드를 누르면 그 항목의 조상·자손 사이 선만 밝아지고 카드가 문서에 하나다', async ({ page }) => {
    const d = await openRoadmap(page);
    test.skip(!(d.roadmap || []).length, '로드맵 항목이 없다');
    await page.waitForSelector('.rt-node');
    const M = roadmapModel(d);
    // 선이 가장 많이 켜지는 항목을 고른다(선이 없으면 첫 항목)
    const pick = [...M.items].sort((a, b) => M.pathEdges(b.id).length - M.pathEdges(a.id).length)[0];
    await page.locator(`.rt-node[data-id="${pick.id}"]`).click();
    await page.waitForFunction((id) => location.hash === `#/roadmap/${id}`, pick.id);
    // 해시가 바뀐 뒤 화면이 다시 그려질 때까지 기다린다(고른 노드에 .sel)
    await expect(page.locator(`.rt-node.sel[data-id="${pick.id}"]`)).toHaveCount(1);
    const on = await page.$$eval('.rt-edge.on', (es) => es.map((e) => e.dataset.edge));
    expect(on.sort()).toEqual([...M.pathEdges(pick.id)].sort());
    expect(await page.locator(`[id="rm-${pick.id}"]`).count(), 'rm-<id> 유일').toBe(1);
  });

  test('로드맵: 노드가 뷰포트나 트리 상자 가로 스크롤 안에 있고 트리 상자에 세로 숨은 스크롤이 없다', async ({ page }) => {
    const d = await openRoadmap(page);
    test.skip(!(d.roadmap || []).length, '로드맵 항목이 없다');
    await page.waitForSelector('.rt-node');
    const outside = await page.evaluate(() => {
      const box = document.querySelector('.rt-box'), b = box.getBoundingClientRect();
      const lo = b.left - box.scrollLeft - 1, hi = b.left - box.scrollLeft + box.scrollWidth + 1;
      return [...document.querySelectorAll('.rt-node')].filter((n) => { const r = n.getBoundingClientRect(); return !r.width || r.left < lo || r.right > hi; }).map((n) => n.dataset.id);
    });
    expect(outside, outside.join(', ')).toEqual([]);
    // 개요와 같은 식: 계산값이 auto·scroll이어도 실제 넘침이 1px 이하면 숨은 스크롤이 아니다(가로 스크롤 상자는 브라우저가 overflow-y를 auto로 올린다)
    const hidden = await page.evaluate(() => {
      const set = new Set(document.querySelectorAll('[data-screen="roadmap"] .panel'));
      document.querySelectorAll('[data-screen="roadmap"] .panel *').forEach((e) => { const o = getComputedStyle(e).overflowY; if (o === 'auto' || o === 'scroll') set.add(e); });
      return [...set].filter((e) => { const c = getComputedStyle(e).webkitLineClamp; return !c || c === 'none'; })
        .filter((e) => e.scrollHeight - e.clientHeight > 1).map((e) => `${e.className} +${e.scrollHeight - e.clientHeight}px`);
    });
    expect(hidden, hidden.join('\n')).toEqual([]);
  });

  test('SC-12 로드맵: Tab으로 첫 노드에 닿고 화살표 ←첫 선행 →첫 후속 ↑↓같은 열 이웃으로 옮긴다', async ({ page }) => {
    const d = await openRoadmap(page);
    test.skip(!(d.roadmap || []).length, '로드맵 항목이 없다');
    await page.waitForSelector('.rt-node');
    const M = roadmapModel(d);
    const first = await page.locator('.rt-node').first().getAttribute('data-id');
    let reached = null;
    for (let i = 0; i < 80 && !reached; i += 1) { await page.keyboard.press('Tab'); reached = await page.evaluate(() => document.activeElement?.closest('.rt-node')?.dataset.id || null); }
    expect(reached, 'Tab으로 노드에 닿지 않는다').toBe(first);
    const column = Object.fromEntries((await page.$$eval('.rt-col', (cs) => cs.map((c) => [...c.querySelectorAll('.rt-node')].map((n) => n.dataset.id)))).flatMap((ids) => ids.map((id, i) => [id, [ids[i - 1], ids[i + 1]]])));
    const expectMove = (id, key) => ({ ArrowLeft: M.deps.get(id)[0], ArrowRight: M.children.get(id)[0], ArrowUp: column[id][0], ArrowDown: column[id][1] }[key] ?? id);
    // 네 방향이 모두 움직이는 항목이 있으면 그것, 없으면 가장 많이 움직이는 항목
    const score = (id) => ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].filter((k) => expectMove(id, k) !== id).length;
    const from = [...M.items].map((m) => m.id).sort((a, b) => score(b) - score(a))[0];
    const moved = [];
    for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) {
      await page.locator(`.rt-node[data-id="${from}"]`).focus();
      await page.keyboard.press(key);
      const now = await page.evaluate(() => document.activeElement?.dataset.id);
      expect(now, `${from} ${key}`).toBe(expectMove(from, key));
      if (now !== from) moved.push(key);
    }
    if (M.items.length > 1) expect(moved.length, '화살표로 움직인 방향이 없다').toBeGreaterThan(0);
  });

  test.describe('모션 줄임', () => {
    test.use({ reducedMotion: 'reduce' });
    test('로드맵: 모션 줄임에서 애니메이션이 없다', async ({ page }) => {
      const d = await openRoadmap(page);
      test.skip(!(d.roadmap || []).length, '로드맵 항목이 없다');
      await page.waitForSelector('.rt-node');
      await page.locator('.rt-node').first().click();
      await page.waitForTimeout(300);
      const names = await page.evaluate(() => document.getAnimations().map((a) => a.animationName || a.constructor.name));
      expect(names, names.join(', ')).toEqual([]);
    });
  });
});

// ---- 캡처 패널(1.3.0, DEC-24·DEC-38~DEC-40·DEC-52): 누르기 전 5장 이하, 누른 기능 캡처만, 없으면 빈 상태, 범위를 바꾸면 1장째 ----
test.describe('캡처 패널', () => {
  test.beforeEach(() => onlyBase());
  test.use({ reducedMotion: 'reduce' });
  const overviewData = (page) => page.evaluate(() => fetch('data/overview.json', { cache: 'no-store' }).then((r) => r.json()));
  const count = (o, id) => o.captures.filter((c) => c.journey === id).length;
  const row = (page, o, id) => page.locator(`.jrow[aria-label^=${JSON.stringify(o.journeys.find((j) => j.id === id).title)}]`).first();

  test('SC-14 캡처: 누르기 전 썸네일은 5장 이하다', async ({ page }) => {
    await openOverview(page);
    const o = await overviewData(page);
    test.skip(!o.captures.length, '캡처가 없다');
    expect(await page.locator('.capture .thumbs button').count()).toBeLessThanOrEqual(5);
  });

  test('SC-7·SC-8 캡처: 기능을 누르면 그 기능 캡처만 돌고, 캡처가 없는 기능은 "캡처 없음"', async ({ page }) => {
    await openOverview(page);
    const o = await overviewData(page);
    const onMap = new Set(await page.$$eval('.jrow', (rs) => rs.map((r) => r.getAttribute('aria-label') || '')));
    const shown = o.journeys.filter((j) => [...onMap].some((l) => l.startsWith(j.title)));
    const withCaps = shown.filter((j) => count(o, j.id) > 0).sort((a, b) => count(o, b.id) - count(o, a.id))[0];
    const without = shown.find((j) => count(o, j.id) === 0);
    test.skip(!withCaps && !without, '지도에 누를 기능이 없다');
    if (withCaps) {
      await row(page, o, withCaps.id).click();
      await expect(page.locator('.capture .thumbs button')).toHaveCount(count(o, withCaps.id));
      await expect(page.locator('.capture .cnt')).toHaveText(new RegExp(`^1/${count(o, withCaps.id)}$`));
    }
    if (without) {
      await row(page, o, without.id).click();
      await expect(page.locator('.capture .live')).toContainText('캡처 없음');
      await expect(page.locator('.capture .thumbs button')).toHaveCount(0);
    }
  });

  test('DEC-39 캡처: 범위를 바꾸면 장 번호가 1로 돌아간다', async ({ page }) => {
    await openOverview(page);
    const o = await overviewData(page);
    const onMap = new Set(await page.$$eval('.jrow', (rs) => rs.map((r) => r.getAttribute('aria-label') || '')));
    const many = o.journeys.filter((j) => [...onMap].some((l) => l.startsWith(j.title)) && count(o, j.id) >= 2);
    test.skip(many.length < 1 || o.journeys.filter((j) => count(o, j.id) > 0).length < 2, '캡처 2장 이상 기능과 다른 캡처 기능이 필요하다');
    const a = many[0];
    const b = o.journeys.find((j) => j.id !== a.id && count(o, j.id) > 0 && [...onMap].some((l) => l.startsWith(j.title)));
    test.skip(!b, '두 번째로 누를 캡처 기능이 지도에 없다');
    await row(page, o, a.id).click();
    await page.locator('.capture .thumbs button').nth(1).click();
    await expect(page.locator('.capture .cnt')).toHaveText(/^2\//);
    await row(page, o, b.id).click();
    await expect(page.locator('.capture .cnt')).toHaveText(new RegExp(`^1/${count(o, b.id)}$`));
  });
});

// ---- 구조 화면(2.1.0, DEC-12): 로드맵과 같은 취급이다. 개요 임계값(스크롤 0·패널 8·행 6)을 물려받지 않고 개수 상한 없이 성질만 잰다.
// 기대값은 data.json 에서 이 파일 안에서 계산한다(팩에 ui/ 가 없어 화면 모듈을 부르지 못한다). 규칙은 ui/lib/arch.js 와 같다:
//   보이는 층 = lanes[].visible !== false, 보이는 묶음 = communities[].visible !== false 에서 검사 묶음(zone == null) 을 뺀 것,
//   묶음 개요의 선 = 그 보이는 묶음끼리 이어지는 communityLinks 를 무방향 짝으로 모은 수(그린 선 + 상한에 걸려 감춘 선).
// data.architecture 가 없으면(graphify 어댑터 미설정) 절 전체를 건너뛴다 ----
const openArch = async (page, hash = '#/architecture') => {
  await page.goto(`/map/${hash}`);
  await page.waitForSelector('[data-screen="architecture"]', { timeout: 10_000 });
  await page.evaluate(() => document.fonts.ready);
  return loadData(page);
};
function archModel(d) {
  const a = d.architecture || {};
  const lanes = (a.lanes || []).filter((l) => l.visible !== false);
  const vis = (a.communities || []).filter((c) => c.visible !== false && c.zone != null);
  const shown = new Set(vis.map((c) => c.id));
  const pairs = new Set();
  for (const e of a.communityLinks || []) if (shown.has(e.from) && shown.has(e.to)) pairs.add([Math.min(e.from, e.to), Math.max(e.from, e.to)].join('|'));
  return { a, lanes, vis, pairs, containers: a.containers || [] };
}

test.describe('구조 화면', () => {
  test.beforeEach(() => onlyBase());
  test('구조: CSP 아래 오류 없이 부품 상자 수가 자료의 부품 수와 같다', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e.message)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (e) => console.error(`CSP ${e.violatedDirective} ${e.blockedURI}`)));
    const d = await openArch(page);
    test.skip(!d.architecture, '구조 자료가 없다');
    const M = archModel(d);
    await page.waitForSelector('.am-sys .am-box');
    expect(await page.locator('.am-sys .am-box').count(), '부품 상자 수').toBe(M.containers.length);
    // 상자 글자에 파일 경로·import 수가 없다(SC-5)
    const text = await page.locator('.am-sys').innerText();
    expect(text, `시스템 그림에 파일 경로: ${text}`).not.toMatch(/\.tsx\b|\.mjs\b|\.sql\b|\bweb\/src\b/);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('구조: 층 상자 수가 보이는 층 수와 같고 층 사이 선이 자료의 층 짝과 같다', async ({ page }) => {
    const d = await openArch(page);
    test.skip(!d.architecture, '구조 자료가 없다');
    const M = archModel(d);
    await page.waitForSelector('.am-lanes .am-box');
    expect(await page.locator('.am-lanes .am-box').count(), '층 상자 수').toBe(M.lanes.length);
    const ids = new Set(M.lanes.map((l) => l.id));
    const want = (M.a.laneLinks || []).filter((e) => ids.has(e.from) && ids.has(e.to)).map((e) => `${e.from}>${e.to}`);
    expect((await page.$$eval('.am-lanes .am-edge', (es) => es.map((e) => e.dataset.edge))).sort(), '층 사이 선').toEqual([...want].sort());
  });

  test('구조: 묶음 상자 수가 보이는 묶음 수와 같고 선 수가 집계한 묶음 짝 수와 같다', async ({ page }) => {
    const d = await openArch(page, '#/architecture?split=code');
    test.skip(!d.architecture, '구조 자료가 없다');
    const M = archModel(d);
    test.skip(!M.vis.length, '보이는 묶음이 없다');
    await page.waitForSelector('.am-comm .am-box');
    expect(await page.locator('.am-comm .am-box').count(), '묶음 상자 수').toBe(M.vis.length);
    // 그린 선과 상한에 걸려 감춘 선의 합이 집계한 묶음 짝 수와 같다(감춘 선은 바닥 칩에 수로 남는다)
    const n = await page.locator('.am-comm').evaluate((e) => [Number(e.dataset.lines), Number(e.dataset.hiddenLines), Number(e.dataset.pairs)]);
    expect(await page.locator('.am-comm .am-edge').count(), '그린 선 수').toBe(n[0]);
    expect(n[0] + n[1], '그린 선 + 감춘 선').toBe(n[2]);
    expect(n[2], '집계한 묶음 짝 수').toBe(M.pairs.size);
    // 숨긴 묶음으로 가는 선은 그리지 않고 상자 라벨의 수로만 보인다
    const edgeIds = new Set(await page.$$eval('.am-comm .am-edge', (es) => es.map((e) => e.dataset.edge)));
    const shown = new Set(M.vis.map((c) => c.id));
    for (const e of edgeIds) for (const side of e.split('>')) expect(shown.has(Number(side)), `숨긴 묶음으로 가는 선 ${e}`).toBe(true);
  });

  test('구조: 묶음을 고르면 그 묶음에 닿는 선만 진해진다(OQ-11 결정 focus)', async ({ page }) => {
    const d = await openArch(page, '#/architecture?split=code');
    test.skip(!d.architecture, '구조 자료가 없다');
    const M = archModel(d);
    test.skip(!M.vis.length, '보이는 묶음이 없다');
    await page.waitForSelector('.am-comm .am-edge');
    // 초점이 없으면 진한 선도 흐린 선도 없다(모두 옅은 한 상태)
    expect(await page.locator('.am-comm .am-edge.on').count(), '초점 없을 때 진한 선').toBe(0);
    expect(await page.locator('.am-comm .am-edge.dim').count(), '초점 없을 때 흐린 선').toBe(0);
    // 선이 가장 많이 닿는 묶음을 고른다
    const touch = (id) => [...M.pairs].filter((k) => k.split('|').includes(String(id))).length;
    const pick = [...M.vis].sort((a, b) => touch(b.id) - touch(a.id))[0];
    test.skip(!touch(pick.id), '어느 묶음에도 선이 닿지 않는다');
    await page.locator(`.am-cbox[data-id="${pick.id}"]`).click();
    await page.waitForFunction((id) => location.hash.includes(`community%3A${id}`), pick.id);
    await expect(page.locator(`.am-cbox.sel[data-id="${pick.id}"]`)).toHaveCount(1);
    const on = (await page.$$eval('.am-comm .am-edge.on', (es) => es.map((e) => e.dataset.edge))).sort();
    const want = [...M.pairs].filter((k) => k.split('|').includes(String(pick.id))).map((k) => k.split('|').join('>')).sort();
    expect(on, '진한 선 = 그 묶음에 닿는 선').toEqual(want);
    const all = await page.locator('.am-comm .am-edge').count();
    expect(await page.locator('.am-comm .am-edge.dim').count(), '나머지는 흐리게').toBe(all - on.length);
  });

  test('구조: 드문 선 숨김 토글은 기본이 꺼짐이고 켜면 숨긴 수가 바닥 칩 문구와 같다(OQ-11 결정 focus)', async ({ page }) => {
    const d = await openArch(page, '#/architecture?split=code');
    test.skip(!d.architecture, '구조 자료가 없다');
    test.skip(!archModel(d).vis.length, '보이는 묶음이 없다');
    await page.waitForSelector('.am-comm .am-edge');
    const toggle = page.locator('.am-toggles button.chip', { hasText: '드문 선 숨김' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    expect(await page.locator('.am-comm').evaluate((e) => Number(e.dataset.hiddenLines)), '기본은 하나도 숨기지 않는다').toBe(0);
    await toggle.click();
    await expect(page.locator('.am-toggles button.chip', { hasText: '드문 선 숨김' })).toHaveAttribute('aria-pressed', 'true');
    const n = await page.locator('.am-comm').evaluate((e) => [Number(e.dataset.lines), Number(e.dataset.hiddenLines), Number(e.dataset.pairs), Number(e.dataset.cut)]);
    expect(await page.locator('.am-comm .am-edge').count(), '그린 선').toBe(n[0]);
    expect(n[0] + n[1], '그린 선 + 숨긴 선').toBe(n[2]);
    if (n[1] > 0) expect(await page.locator('.am-comm .am-linechip').innerText(), '바닥 칩 문구').toContain(`건수 ${n[3]} 미만 ${n[1]} 숨김`);
  });

  test('구조: 부품·묶음을 골라도 scrollY 가 움직이지 않는다(SC-10)', async ({ page }) => {
    const d = await openArch(page);
    test.skip(!d.architecture, '구조 자료가 없다');
    await page.waitForSelector('.am-sys .am-box');
    await page.evaluate(() => window.scrollTo(0, Math.min(120, document.documentElement.scrollHeight)));
    const before = await page.evaluate(() => window.scrollY);
    await page.locator('.am-sys .am-box').first().click();
    await page.waitForFunction(() => location.hash.startsWith('#/architecture/'));
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.scrollY), '부품 선택 전후 scrollY').toBe(before);
    await page.goto('/map/#/architecture?split=code');
    await page.waitForSelector('.am-comm .am-box');
    await page.evaluate(() => window.scrollTo(0, Math.min(120, document.documentElement.scrollHeight)));
    const before2 = await page.evaluate(() => window.scrollY);
    await page.locator('.am-comm .am-box').first().click();
    await page.waitForFunction(() => location.hash.includes('community'));
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.scrollY), '묶음 선택 전후 scrollY').toBe(before2);
  });

  test('구조: 위반 선이 점선이고 접근 가능한 이름에 대상이 있다', async ({ page }) => {
    const d = await openArch(page);
    test.skip(!d.architecture, '구조 자료가 없다');
    const bad = (d.architecture.modules || []).find((m) => (m.violations || []).length);
    test.skip(!bad, '규칙 위반이 0건이다');
    await page.goto(`/map/#/architecture/${encodeURIComponent(bad.id)}`);
    await page.waitForSelector('.am-nodes .am-box');
    const node = page.locator(`.am-nbox[data-id="${bad.id.replace(/"/g, '\\"')}"]`);
    await expect(node).toHaveClass(/bad/);
    expect(await node.getAttribute('aria-label')).toContain('규칙 위반');
    const dashed = await page.$$eval('.am-node-edge.is-bad', (es) => es.map((e) => getComputedStyle(e).strokeDasharray));
    for (const x of dashed) expect(x, '위반 선 점선').not.toBe('none');
    // 영향 패널 규칙 절에 파일·줄 좌표
    await expect(page.locator('.am-rules.bad .am-vio .at')).toHaveCount(bad.violations.length);
  });

  test('구조: 세로 숨은 스크롤이 없다', async ({ page }) => {
    const d = await openArch(page);
    test.skip(!d.architecture, '구조 자료가 없다');
    await page.waitForSelector('.am-sys .am-box');
    // 개요·로드맵과 같은 식: 계산값이 auto·scroll 이어도 실제 넘침이 1px 이하면 숨은 스크롤이 아니다.
    // 그림 상자(.am-wrap)는 스스로 스크롤하는 자리라 뺀다(로드맵의 .rt-box 와 같은 취급)
    const hidden = await page.evaluate(() => {
      const set = new Set(document.querySelectorAll('[data-screen="architecture"] .panel'));
      document.querySelectorAll('[data-screen="architecture"] .panel *').forEach((e) => { const o = getComputedStyle(e).overflowY; if (o === 'auto' || o === 'scroll') set.add(e); });
      return [...set].filter((e) => !e.classList.contains('am-wrap') && !e.classList.contains('am-list'))
        .filter((e) => { const c = getComputedStyle(e).webkitLineClamp; return !c || c === 'none'; })
        .filter((e) => e.scrollHeight - e.clientHeight > 1).map((e) => `${e.className} +${e.scrollHeight - e.clientHeight}px`);
    });
    expect(hidden, hidden.join('\n')).toEqual([]);
  });

  test('구조: Tab 으로 첫 노드에 닿고 화살표로 노드를 옮긴다', async ({ page }) => {
    const d = await openArch(page);
    test.skip(!d.architecture, '구조 자료가 없다');
    const part = (d.architecture.containers || []).find((c) => c.kind === 'ours' && (c.counts?.files ?? 0) > 1);
    test.skip(!part, '파일이 둘 이상인 부품이 없다');
    await page.goto(`/map/#/architecture/${encodeURIComponent(`part:${part.id}`)}`);
    await page.waitForSelector('.am-nodes .am-nbox');
    const first = await page.locator('.am-nodes .am-nbox').first().getAttribute('data-id');
    let reached = null;
    for (let i = 0; i < 120 && !reached; i += 1) { await page.keyboard.press('Tab'); reached = await page.evaluate(() => document.activeElement?.closest('.am-nbox')?.dataset.id || null); }
    expect(reached, 'Tab 으로 노드에 닿지 않는다').toBe(first);
    await page.keyboard.press('ArrowDown');
    const down = await page.evaluate(() => document.activeElement?.closest('.am-nbox')?.dataset.id || null);
    expect(down, '↓ 로 같은 열 이웃').not.toBe(first);
    await page.keyboard.press('ArrowUp');
    expect(await page.evaluate(() => document.activeElement?.closest('.am-nbox')?.dataset.id || null), '↑ 로 되돌아온다').toBe(first);
    await page.keyboard.press('ArrowRight');
    expect(await page.evaluate(() => document.activeElement?.closest('.am-nbox')?.dataset.id || null), '→ 로 뒤 열').not.toBe(first);
  });

  test.describe('모션 줄임', () => {
    test.use({ reducedMotion: 'reduce' });
    test('구조: 모션 줄임에서 애니메이션이 없다', async ({ page }) => {
      const d = await openArch(page);
      test.skip(!d.architecture, '구조 자료가 없다');
      await page.waitForTimeout(500);
      const names = await page.evaluate(() => document.getAnimations().map((a) => a.animationName || a.constructor.name));
      expect(names, names.join(', ')).toEqual([]);
    });
  });
});
