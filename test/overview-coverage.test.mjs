// 진척의 범위(2.6.0): 개요 진척은 여정에 적은 단계만 센다. 여정 밖 화면이 있으면 개요 counts 와 요약 줄, 화면 문구가 그 수를 보인다.
// mini 픽스처 사본의 여정에서 /mocked 를 빼 여정 밖 화면 1을 만든다. 화면 문구는 JSX 없는 ui/lib 함수로 본다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGraph } from '../src/cli.mjs';
import { overviewSlice } from '../src/derive.mjs';
import { outsideScreens, progressNote } from '../ui/lib/format.js';

const MINI = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'mini');
const SEM = 'map/semantic/journeys.json';

async function overviewWith(dropMocked, t) {
  const dir = mkdtempSync(join(tmpdir(), 'livemap 진척 범위 검사-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(MINI, dir, { recursive: true });
  if (dropMocked) {
    const sem = JSON.parse(readFileSync(join(dir, SEM), 'utf8'));
    sem.journeys[0].steps = sem.journeys[0].steps.filter((s) => !s.screens.includes('/mocked'));
    writeFileSync(join(dir, SEM), JSON.stringify(sem));
  }
  const { data, cfg } = await buildGraph(dir);
  return { data, ov: overviewSlice(data, { sinceDays: cfg.git?.sinceDays }) };
}

test('여정 밖 화면이 있으면 개요 counts 에 여정 안 화면 수가 실리고 요약 줄이 여정 밖 화면 수를 보인다', async (t) => {
  const { data, ov } = await overviewWith(true, t);
  assert.deepEqual(data.coverage.screens, { inJourney: 1, total: 2 });
  assert.equal(ov.counts.screensInJourney, 1);
  assert.equal(ov.counts.screens, 2);
  assert.match(ov.line, /화면 \d+\/2 실데이터 · 여정 밖 화면 1 · /);
});

test('여정 밖 화면이 0이면 요약 줄은 2.5.1 과 같고 counts 에 여정 안 화면 수만 더 실린다', async (t) => {
  const { data, ov } = await overviewWith(false, t);
  assert.deepEqual(data.coverage.screens, { inJourney: 2, total: 2 });
  assert.equal(ov.counts.screensInJourney, 2);
  assert.doesNotMatch(ov.line, /여정 밖/);
});

test('화면 문구: 여정 밖 화면 수와 진척 범위 한 줄', () => {
  assert.equal(outsideScreens({ screens: 170, screensInJourney: 76 }), 94);
  assert.equal(outsideScreens({ screens: 2, screensInJourney: 2 }), 0);
  assert.equal(outsideScreens({ screens: 2 }), 0, '2.5.1 개요(키 없음)는 0으로 본다');
  assert.equal(progressNote({ screens: 170, screensInJourney: 76 }), '여정 밖 화면 94');
  assert.equal(progressNote({ screens: 2, screensInJourney: 2 }), null, '여정 밖 화면이 없으면 줄이 없다');
});
