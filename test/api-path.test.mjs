// API 경로 칸(2.6.0): 같은 경로가 둘째로 나오면 어댑터가 api 노드 id 를 "METHOD 경로"로 짓는다(참조 bff 규칙).
// 2.5.1 은 파생이 id 를 경로 칸(path)에 그대로 넣어 화면이 `GET GET /api/items` 로 그렸다. 이제 path 는 id 에서 메서드를 뗀 경로이고 id 는 따로 싣는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildGraph } from '../src/cli.mjs';

const made = [];
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });

async function build() {
  const dir = mkdtempSync(join(tmpdir(), 'livemap API 경로 검사-'));
  made.push(dir);
  mkdirSync(join(dir, 'map/adapters'), { recursive: true });
  mkdirSync(join(dir, 'map/semantic'), { recursive: true });
  writeFileSync(join(dir, 'map/config.json'), JSON.stringify({ engine: 2, adapters: ['fx'], semantic: 'map/semantic/journeys.json' }));
  writeFileSync(join(dir, 'map/semantic/journeys.json'), JSON.stringify({ project: { name: 'P' }, actors: { u: '사용자' }, journeys: [
    { id: 'j', title: '여정', actor: 'u', steps: [{ id: 's', label: '단계', intent: '뜻', status: 'live', screens: ['/a'] }] },
  ] }));
  writeFileSync(join(dir, 'map/adapters/fx.mjs'), `export default function fx(g) {
  g.add('screen', '/a', '/a', { source: 'live', apiLiterals: [{ path: '/api/items', file: 'a.tsx', line: 1, matched: [] }] }, { file: 'a.tsx', line: 1, rule: 'fx' });
  g.add('api', '/api/items', 'POST /api/items', { method: 'POST', calls: [] }, { file: 's', line: 1, rule: 'fx' });
  g.add('api', 'GET /api/items', 'GET /api/items', { method: 'GET', calls: [] }, { file: 's', line: 2, rule: 'fx' });
  return null;
}
`);
  return (await buildGraph(dir)).data;
}

test('API 표: path 는 메서드를 뗀 경로이고 id 는 노드 id 그대로다', async () => {
  const d = await build();
  assert.deepEqual(d.apis.map((a) => [a.id, a.method, a.path]), [['/api/items', 'POST', '/api/items'], ['GET /api/items', 'GET', '/api/items']]);
});

test('단계 API 노드: 화면 줄(method + path)에 메서드가 두 번 나오지 않는다', async () => {
  const d = await build();
  const nodes = d.semantic.journeys[0].steps[0].apiNodes;
  assert.deepEqual(nodes.map((a) => [a.id, `${a.method} ${a.path}`]), [['/api/items', 'POST /api/items'], ['GET /api/items', 'GET /api/items']]);
  assert.ok(nodes.every((a) => !a.missing), '두 노드 모두 API 표에서 찾는다');
});

test('고아 API 목록과 화면의 apis 는 노드 id 를 그대로 쓴다', async () => {
  const d = await build();
  assert.deepEqual(d.screens[0].apis, ['/api/items', 'GET /api/items']);
  assert.deepEqual(d.orphans.apis, []);
});
