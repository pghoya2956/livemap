// 캡처 검사(2.6.0): 캡처는 <captures>/<id>.jpg 다. 파일이 있는지만 보던 검사에 둘을 더한다.
// capture.duplicate: 첫 화면 라우트가 다른 장면들의 캡처 파일 바이트가 같다(node:crypto sha256). 같은 첫 화면을 공유하는 장면이 같은 그림을 쓰는 것은 정상이다.
// capture.too-small: JPEG SOF 머리의 폭·높이가 하한(320×200) 아래다.
// 시험 그림은 이 파일 안에서 만든다: SOI, APP0, SOFn, EOI 만 있는 JPEG 머리와 채움 바이트(장면마다 다른 바이트를 주려고).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGraph } from '../src/cli.mjs';
import { checkProblems } from '../src/check.mjs';
import { jpegSize, CAPTURE_MIN } from '../src/lib/captures.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const MINI = join(HERE, 'fixtures', 'mini');
const BIN = join(resolve(HERE, '..'), 'bin', 'livemap.mjs');
const SEM = 'map/semantic/journeys.json';
const made = [];
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });

const u16 = (n) => [(n >> 8) & 0xff, n & 0xff];
// 폭·높이를 적은 JPEG 머리. sof 는 0xC0(기본) 또는 0xC2(점진). fill 은 장면마다 바이트를 다르게 하는 꼬리 글자
function jpeg(width, height, { sof = 0xc0, fill = '' } = {}) {
  const app0 = [0xff, 0xe0, ...u16(16), 0x4a, 0x46, 0x49, 0x46, 0x00, 1, 1, 0, ...u16(1), ...u16(1), 0, 0];
  const sofSeg = [0xff, sof, ...u16(17), 8, ...u16(height), ...u16(width), 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1];
  return Buffer.concat([Buffer.from([0xff, 0xd8, ...app0, ...sofSeg]), Buffer.from(fill), Buffer.from([0xff, 0xd9])]);
}

test('jpegSize: APP 구간을 건너 SOF 머리의 폭·높이를 읽고, JPEG 가 아니거나 잘린 파일은 null', () => {
  assert.deepEqual(jpegSize(jpeg(1440, 900)), { width: 1440, height: 900 });
  assert.deepEqual(jpegSize(jpeg(720, 450, { sof: 0xc2 })), { width: 720, height: 450 });
  assert.equal(jpegSize(Buffer.from('\x89PNG\r\n\x1a\n')), null);
  assert.equal(jpegSize(jpeg(1440, 900).subarray(0, 26)), null, 'SOF 머리 가운데서 잘림');
  assert.equal(jpegSize(Buffer.from([0xff, 0xd8, 0xff, 0xc4, 0, 4, 0, 0, 0xff, 0xd9])), null, 'SOF 가 없으면 null(DHT 는 SOF 가 아니다)');
  assert.deepEqual(CAPTURE_MIN, { width: 320, height: 200 });
});

// mini 사본의 여정 단계에 캡처 id 를 달고 captures 폴더에 그림을 쓴다. steps: [[단계 id, 캡처 id, 첫 화면]], files: { id: Buffer }
async function build(steps, files, t) {
  const dir = mkdtempSync(join(tmpdir(), 'livemap 캡처 검사-'));
  made.push(dir);
  cpSync(MINI, dir, { recursive: true });
  const sem = JSON.parse(readFileSync(join(dir, SEM), 'utf8'));
  sem.journeys[0].steps = steps.map(([id, capture, screen]) => ({ id, label: id, intent: '뜻', status: 'mock', screens: [screen], capture }));
  writeFileSync(join(dir, SEM), JSON.stringify(sem));
  mkdirSync(join(dir, 'map/captures'), { recursive: true });
  for (const [id, buf] of Object.entries(files)) writeFileSync(join(dir, 'map/captures', `${id}.jpg`), buf);
  const { data, cfg } = await buildGraph(dir);
  return { dir, problems: checkProblems(data, cfg) };
}
const pick = (problems, code) => problems.filter((p) => p.code === code);

test('capture.duplicate: 첫 화면이 다른 두 장면의 캡처 바이트가 같으면 경고 한 건', async (t) => {
  const same = jpeg(720, 450, { fill: 'same' });
  const { problems } = await build([['pay', 'j-token-pay', '/live'], ['view', 'j-token', '/mocked']], { 'j-token-pay': same, 'j-token': same }, t);
  const hit = pick(problems, 'capture.duplicate');
  assert.equal(hit.length, 1);
  assert.deepEqual([hit[0].level, hit[0].subject, hit[0].resolutions], ['warn', { kind: 'step', id: 'j1/pay' }, ['source']]);
  assert.equal(hit[0].msg, '캡처: 그림 바이트가 같은데 첫 화면이 다름: j-token-pay.jpg(/live, 여정 하나 › pay), j-token.jpg(/mocked, 여정 하나 › view)');
  assert.deepEqual(hit[0].anchors.map((a) => a.file), ['map/captures/j-token-pay.jpg', 'map/captures/j-token.jpg']);
});

test('capture.duplicate 가 아닌 것: 같은 첫 화면을 공유하는 장면, 같은 캡처 파일, 바이트가 다른 그림', async (t) => {
  const a = jpeg(720, 450, { fill: 'a' });
  const { problems } = await build([
    ['s1', 'shared', '/live'], ['s2', 'shared', '/mocked'],
    ['s3', 'live-a', '/live'], ['s4', 'live-b', '/live'],
    ['s5', 'other', '/mocked'],
  ], { shared: jpeg(720, 450, { fill: 'shared' }), 'live-a': a, 'live-b': a, other: jpeg(720, 450, { fill: 'other' }) }, t);
  assert.deepEqual(pick(problems, 'capture.duplicate'), []);
});

test('capture.too-small: 하한 아래 그림은 파일마다 경고 한 건, 하한 이상과 크기를 못 읽는 파일은 경고 없음', async (t) => {
  const { problems } = await build([['a', 'tiny', '/live'], ['b', 'tiny', '/mocked'], ['c', 'big', '/live'], ['d', 'narrow', '/mocked'], ['e', 'png', '/live']],
    { tiny: jpeg(8, 8), big: jpeg(1440, 900, { fill: 'b' }), narrow: jpeg(319, 900), png: Buffer.from('\x89PNG\r\n\x1a\nnot-a-jpeg') }, t);
  const hit = pick(problems, 'capture.too-small');
  assert.deepEqual(hit.map((p) => [p.level, p.subject.id, p.msg]), [
    ['warn', 'j1/a', '캡처: 그림이 하한 320×200 보다 작음 tiny.jpg 8×8: 여정 하나 › a 외 1'],
    ['warn', 'j1/d', '캡처: 그림이 하한 320×200 보다 작음 narrow.jpg 319×900: 여정 하나 › d'],
  ]);
});

test('캡처 경고는 종료 코드를 바꾸지 않고 --strict 에서도 경고다', async (t) => {
  const same = jpeg(8, 8);
  const { dir } = await build([['x', 'one', '/live'], ['y', 'two', '/mocked']], { one: same, two: same }, t);
  const base = spawnSync(process.execPath, [BIN, 'check', '--json'], { cwd: dir, encoding: 'utf8' });
  const strict = spawnSync(process.execPath, [BIN, 'check', '--json', '--strict'], { cwd: dir, encoding: 'utf8' });
  assert.equal(strict.status, base.status);
  const codes = (r) => JSON.parse(r.stdout).problems.filter((p) => p.code.startsWith('capture.')).map((p) => [p.code, p.level]).sort();
  assert.deepEqual(codes(strict), [['capture.duplicate', 'warn'], ['capture.too-small', 'warn'], ['capture.too-small', 'warn']]);
  assert.deepEqual(codes(base), codes(strict));
});
