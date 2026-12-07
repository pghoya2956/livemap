// 장면 상태와 화면 출처의 대조(2.5.1): 목업 장면에 이은 화면이 모두 실데이터면 step.screen-live-late 경고다.
// 화면 연결 커밋이 여정 파일을 고치지 않아 목업으로 남은 단계를 잡는다. 기존 두 규칙(step.screen-not-live, step.screen-live-early)과 대칭이다.
// mini 픽스처 사본의 여정만 바꿔 실제 빌드(라우터 어댑터의 출처 판정)와 check 를 거친다. /live 는 live, /mocked 는 mock 이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGraph } from '../src/cli.mjs';
import { checkProblems } from '../src/check.mjs';

const MINI = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'mini');
const SEM = 'map/semantic/journeys.json';

async function problemsWith(steps, t) {
  const dir = mkdtempSync(join(tmpdir(), 'livemap 장면 화면 검사-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  cpSync(MINI, dir, { recursive: true });
  const sem = JSON.parse(readFileSync(join(dir, SEM), 'utf8'));
  sem.journeys[0].steps = steps;
  writeFileSync(join(dir, SEM), JSON.stringify(sem));
  const { data, cfg } = await buildGraph(dir);
  return { data, problems: checkProblems(data, cfg) };
}
const step = (id, status, screens) => ({ id, label: id, intent: '뜻', status, screens });

test('목업 장면에 이은 화면이 모두 실데이터면 step.screen-live-late 경고 한 건', async (t) => {
  const { data, problems } = await problemsWith([step('s1', 'mock', ['/live'])], t);
  assert.equal(data.screens.find((s) => s.path === '/live').source, 'live');
  const hit = problems.filter((p) => p.code === 'step.screen-live-late');
  assert.equal(hit.length, 1);
  assert.deepEqual([hit[0].level, hit[0].subject, hit[0].resolutions], ['warn', { kind: 'step', id: 'j1/s1' }, ['source']]);
  assert.equal(hit[0].msg, '여정 하나 › s1: 장면은 mock인데 화면은 모두 동작: /live');
  assert.ok(!problems.some((p) => p.code === 'step.screen-live-early' || p.code === 'step.warning'), '다른 코드로 새지 않는다');
  assert.deepEqual(data.semantic.journeys[0].steps[0].warnings, ['장면은 mock인데 화면은 모두 동작: /live'], '화면 경고 줄에도 같은 문장');
});

test('목업 장면에 견본 화면이 하나라도 있거나 화면이 없으면 경고가 없다', async (t) => {
  const { problems } = await problemsWith([step('a', 'mock', ['/live', '/mocked']), step('b', 'mock', ['/mocked']), step('c', 'mock', [])], t);
  assert.deepEqual(problems.filter((p) => p.code === 'step.screen-live-late'), []);
});

test('기존 대칭 규칙은 그대로다: 동작 장면에 견본 화면은 오류, 다음 장면에 동작 화면은 경고', async (t) => {
  const { problems } = await problemsWith([step('a', 'live', ['/mocked']), step('b', 'next', ['/live'])], t);
  const pick = (code) => problems.filter((p) => p.code === code).map((p) => [p.level, p.subject.id]);
  assert.deepEqual(pick('step.screen-not-live'), [['error', 'j1/a']]);
  assert.deepEqual(pick('step.screen-live-early'), [['warn', 'j1/b']]);
  assert.deepEqual(pick('step.screen-live-late'), []);
});
