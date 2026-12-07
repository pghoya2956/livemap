// 테마(2.5.0): 설정 theme 판정(src/lib/theme.mjs), 화면의 테마 고르기(ui/lib/theme.js), check 경고, 산출 키.
import test from 'node:test';
import assert from 'node:assert/strict';
import { configTheme } from '../src/lib/theme.mjs';
import { themeFromQuery, pickTheme, THEMES } from '../ui/lib/theme.js';
import { checkProblems } from '../src/check.mjs';
import { overviewSlice } from '../src/derive.mjs';

test('설정 theme: light, dark, auto 만 받고 없으면 null, 틀리면 config.theme-invalid', () => {
  for (const t of ['light', 'dark', 'auto']) assert.deepEqual(configTheme({ theme: t }), { theme: t, problem: null });
  assert.deepEqual(configTheme({}), { theme: null, problem: null });
  assert.deepEqual(configTheme({ theme: null }), { theme: null, problem: null });
  for (const bad of ['Light', 'sepia', 1, true, ['dark']]) {
    const r = configTheme({ theme: bad });
    assert.equal(r.theme, null);
    assert.equal(r.problem.code, 'config.theme-invalid');
  }
});

test('화면 테마: 주소 인자 ?theme= 가 설정보다 앞서고, 모르는 값은 무시해 auto 로 떨어진다', () => {
  assert.deepEqual(THEMES, ['light', 'dark', 'auto']);
  assert.equal(themeFromQuery('?theme=light'), 'light');
  assert.equal(themeFromQuery('?t=x&theme=dark'), 'dark');
  assert.equal(themeFromQuery('?theme=blue'), null);
  assert.equal(themeFromQuery(''), null);
  assert.equal(pickTheme('light', 'dark'), 'light');
  assert.equal(pickTheme(null, 'dark'), 'dark');
  assert.equal(pickTheme(null, 'sepia'), 'auto');
  assert.equal(pickTheme(null, undefined), 'auto');
});

test('check: 틀린 theme 은 경고 한 줄(--strict 승격 대상 아님), 맞거나 없으면 없음', () => {
  const d = { adapters: [], semantic: { journeys: [] }, summary: { routes: 0, apis: 0, dbFunctions: 0 }, tests: [], tasks: [], decisions: [], roadmap: [], milestones: [], orphans: { screens: [], apis: [], tests: [] }, deploy: null, issues: [] };
  const got = (cfg) => checkProblems(d, cfg).filter((p) => p.code === 'config.theme-invalid');
  const bad = got({ theme: 'sepia' });
  assert.equal(bad.length, 1);
  assert.deepEqual([bad[0].level, bad[0].subject, bad[0].resolutions], ['warn', { kind: 'config', id: 'theme' }, ['config']]);
  assert.equal(got({ theme: 'dark' }).length, 0);
  assert.equal(got({}).length, 0);
});

test('산출: overviewSlice 는 derive 가 실은 theme 을 옮기고, 없으면 키가 없다', async () => {
  const fs = await import('node:fs');
  const { mkdtempSync, cpSync, rmSync } = fs;
  const { tmpdir } = await import('node:os');
  const { join, dirname } = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { buildGraph } = await import('../src/cli.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'livemap 테마 검사-'));
  try {
    cpSync(join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'mini'), dir, { recursive: true });
    const { data } = await buildGraph(dir);
    assert.equal('theme' in data, false);
    assert.equal('theme' in overviewSlice(data), false);
    assert.equal(overviewSlice({ ...data, theme: 'light' }).theme, 'light');
    const cfgFile = join(dir, 'map/config.json');
    const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
    fs.writeFileSync(cfgFile, JSON.stringify({ ...cfg, theme: 'light' }));
    const again = (await buildGraph(dir)).data;
    assert.equal(again.theme, 'light');
    assert.equal(overviewSlice(again).theme, 'light');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
