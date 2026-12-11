// 어댑터가 읽지 못한 항목(2.6.0): partial 반환, props.reading partial, 같은 어댑터가 출처가 다른 같은 (kind, id)를 다시 add 한 일을
// check 가 경고(adapter.partial, adapter.reading-partial, adapter.duplicate-add)로 낸다. 종료 코드는 바뀌지 않고 --strict 에서도 경고다.
// 엔진 단계(연결, 다리, 워크스페이스)의 속성 보강, 다른 어댑터가 덧붙이기, 출처 없는 참조 add, 마이그레이션의 함수 재정의는 세지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGraph } from '../src/cli.mjs';
import { checkProblems } from '../src/check.mjs';
import { Graph, runAdapter } from '../src/lib/graph.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const BIN = join(resolve(HERE, '..'), 'bin', 'livemap.mjs');
const MINI = join(HERE, 'fixtures', 'mini');
const made = [];
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });
const tmp = () => { const d = mkdtempSync(join(tmpdir(), 'livemap 어댑터 신호 검사-')); made.push(d); return d; };

// 프로젝트 어댑터만 도는 작은 프로젝트. adapters 는 { 이름: 함수 본문 }
function project(adapters) {
  const dir = tmp();
  mkdirSync(join(dir, 'map/adapters'), { recursive: true });
  writeFileSync(join(dir, 'map/config.json'), JSON.stringify({ engine: 2, adapters: Object.keys(adapters), semantic: 'map/semantic/없음.json' }));
  for (const [name, body] of Object.entries(adapters)) writeFileSync(join(dir, 'map/adapters', `${name}.mjs`), `import { setReading } from ${JSON.stringify(join(resolve(HERE, '..'), 'src/lib/reading.mjs'))};\nexport default function ${name}(g) {\n${body}\n}\n`);
  return dir;
}
const problemsOf = async (dir) => { const { data, cfg } = await buildGraph(dir); return { data, problems: checkProblems(data, cfg) }; };
const pick = (problems, code) => problems.filter((p) => p.code === code);
const run = (cwd, args) => spawnSync(process.execPath, [BIN, ...args], { cwd, encoding: 'utf8' });

test('partial 반환: 어댑터 이름과 메시지를 adapter.partial 경고로 낸다', async () => {
  const dir = project({ fx: "  g.add('screen', '/a', '/a', {}, { file: 'x', line: 1, rule: 'fx' });\n  return '후보 10 중 3 못 읽음';" });
  const { problems } = await problemsOf(dir);
  const hit = pick(problems, 'adapter.partial');
  assert.equal(hit.length, 1);
  assert.deepEqual([hit[0].level, hit[0].subject, hit[0].msg], ['warn', { kind: 'adapter', id: 'fx' }, '어댑터 일부만 읽음 fx: 후보 10 중 3 못 읽음']);
});

test('props.reading partial: 그 값을 적은 어댑터 이름, 필드별 수, 이유 표본을 adapter.reading-partial 경고 한 건으로 낸다', async () => {
  const dir = project({
    fx: [
      "  for (const id of ['a', 'b', 'c']) setReading(g.add('test', id, id, { count: 1 }, { file: id, line: 1, rule: 'fx' }), 'count', 'partial', `템플릿 제목 ${id}`);",
      "  setReading(g.get('test', 'a'), 'tags', 'partial');",
      "  setReading(g.add('test', 'd', 'd', { count: 1 }, { file: 'd', line: 1, rule: 'fx' }), 'count', 'rule');",
      '  return null;',
    ].join('\n'),
    other: "  setReading(g.get('test', 'd'), 'lastRun', 'partial', '결과 없음');\n  return null;",
  });
  const { data, problems } = await problemsOf(dir);
  const hit = pick(problems, 'adapter.reading-partial');
  assert.deepEqual(hit.map((p) => p.subject.id), ['fx', 'other'], '값을 적은 어댑터에 돌린다');
  assert.equal(hit[0].level, 'warn');
  assert.equal(hit[0].msg, '어댑터 fx 읽기 상태 partial 4건(test.count 3, test.tags 1). 예: test a count(템플릿 제목 a), test a tags, test b count(템플릿 제목 b)');
  assert.deepEqual(data.adapters.find((a) => a.name === 'fx').readingPartial.fields, { 'test.count': 3, 'test.tags': 1 });
});

test('같은 어댑터가 출처가 다른 같은 (kind, id)를 다시 add: 덮어쓰기 전에 기록하고 adapter.duplicate-add 경고로 낸다', async () => {
  const dir = project({
    fx: [
      "  for (const p of ['/a', '/b', '/c', '/d']) g.add('screen', p, p, { source: 'live' }, { file: 'App.tsx', line: 1, rule: 'fx' });",
      "  g.add('screen', '/a', '/a', { source: 'mock' }, { file: 'Other.tsx', line: 2, rule: 'fx' });",
      "  g.add('screen', '/b', '/b', { source: 'mock' }, { file: 'Other.tsx', line: 3, rule: 'fx' });",
      "  g.add('screen', '/b', '/b', { source: 'mock' }, { file: 'Third.tsx', line: 4, rule: 'fx' });",
      "  g.add('api', '/api/x', 'GET /api/x', { method: 'GET' }, { file: 's', line: 1, rule: 'fx' });",
      "  g.add('api', '/api/x', 'POST /api/x', { method: 'POST' }, { file: 's', line: 9, rule: 'fx' });",
      '  return null;',
    ].join('\n'),
  });
  const { data, problems } = await problemsOf(dir);
  const hit = pick(problems, 'adapter.duplicate-add');
  assert.equal(hit.length, 1);
  assert.deepEqual([hit[0].level, hit[0].subject], ['warn', { kind: 'adapter', id: 'fx' }]);
  assert.equal(hit[0].msg, '어댑터 fx 가 같은 노드를 다시 add 4건(screen 3, api 1). 앞 값을 덮어씀. 예: screen /a(App.tsx:1 → Other.tsx:2), screen /b(App.tsx:1 → Other.tsx:3), screen /b(App.tsx:1 → Third.tsx:4)');
  assert.deepEqual(data.adapters.find((a) => a.name === 'fx').duplicateAdds.kinds, { screen: 3, api: 1 });
});

test('다시 add 로 세지 않는 것: 다른 어댑터의 덧붙이기, 출처 없는 참조 add, 같은 출처, 어댑터 밖 엔진 단계', async () => {
  const dir = project({
    a: "  g.add('api', '/api/x', '/api/x', {}, { file: 'web', line: 1, rule: 'a' });\n  g.add('function', 'f', 'f');\n  g.add('function', 'f', 'f');\n  g.add('screen', '/s', '/s', {}, { file: 'w', line: 2, rule: 'a' });\n  g.add('screen', '/s', '/s', { more: 1 }, { file: 'w', line: 2, rule: 'a' });\n  return null;",
    b: "  g.add('api', '/api/x', 'GET /api/x', { method: 'GET' }, { file: 'server', line: 5, rule: 'b' });\n  g.add('function', 'f', 'f', { qualified: 'x.f' }, { file: 'm.sql', line: 1, rule: 'b' });\n  return null;",
  });
  const { data, problems } = await problemsOf(dir);
  assert.deepEqual(pick(problems, 'adapter.duplicate-add'), []);
  assert.ok(data.adapters.every((a) => !('duplicateAdds' in a) && !('readingPartial' in a)), '없으면 어댑터 항목 모양이 2.5.1 그대로');
  const g = new Graph();
  runAdapter(g, 'a', (g) => { g.add('screen', '/s', '/s', {}, { file: 'w', line: 1, rule: 'a' }); return null; });
  g.add('screen', '/s', '/s', { linked: true }, { file: 'link', line: 9, rule: 'engine' });
  assert.equal(g.duplicateAdds.size, 0, '어댑터 밖(엔진 단계)의 add 는 세지 않는다');
});

test('참조 어댑터의 정상 동작은 경고가 없다: 마이그레이션이 다른 파일에서 함수를 다시 정의해도 adapter.duplicate-add 가 없다', async () => {
  const dir = tmp();
  cpSync(MINI, dir, { recursive: true });
  writeFileSync(join(dir, 'supabase/migrations/20260102000000_redefine.sql'), 'create table if not exists app.resorts (id uuid primary key);\ncreate or replace function app.list_resorts() returns setof app.resorts language sql as $$\n  select * from app.resorts\n$$;\n');
  const { data, problems } = await problemsOf(dir);
  assert.equal(data.functions.find((f) => f.name === 'list_resorts').migration, '20260102000000_redefine.sql', '재정의는 2.5.1 처럼 나중 파일 값으로 합친다');
  assert.deepEqual(pick(problems, 'adapter.duplicate-add'), []);
  assert.deepEqual(pick(problems, 'adapter.reading-partial').map((p) => p.subject.id).filter((x) => x === 'migrations'), []);
});

test('새 경고는 종료 코드를 바꾸지 않고 --strict 에서도 경고다', () => {
  const dir = project({ fx: "  g.add('screen', '/a', '/a', {}, { file: 'x', line: 1, rule: 'fx' });\n  g.add('screen', '/a', '/a', {}, { file: 'y', line: 2, rule: 'fx' });\n  return '후보 10 중 3 못 읽음';" });
  for (const args of [['check'], ['check', '--strict']]) {
    const r = run(dir, args);
    assert.equal(r.status, 0, `${args.join(' ')}: ${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /△ 어댑터 일부만 읽음 fx: 후보 10 중 3 못 읽음/);
    assert.match(r.stdout, /△ 어댑터 fx 가 같은 노드를 다시 add 1건\(screen 1\)/);
  }
  const json = JSON.parse(run(dir, ['check', '--json', '--strict']).stdout);
  assert.deepEqual(json.problems.filter((p) => p.code.startsWith('adapter.')).map((p) => [p.code, p.level]).sort(), [['adapter.duplicate-add', 'warn'], ['adapter.partial', 'warn']]);
});
