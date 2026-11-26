// 위쪽 메뉴의 바깥 링크(2.4.0): 설정 nav.links 판정, 산출의 navLinks, 검사 코드 둘, 커밋 전 훅 제외.
// 판정 함수는 src/lib/nav-links.mjs 하나이고 빌드(derive)와 검사(check)가 같이 쓴다. 화면과 크롤러는 산출의 external 만 읽는다.
// 통과한 링크가 0개인 설정(키 없음, nav: {}, 빈 배열, 전부 거부)은 산출 세 파일이 서로 같아야 한다(generatedAt 제외).
// 눈에 보이지 않는 글자는 원문에 그대로 두지 않고 코드 포인트로 만든다(아래 상수).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../src/cli.mjs';
import { checkProblems, stagedProblems } from '../src/check.mjs';
import { ISSUE_CODES, NEW_CODES } from '../src/lib/issues.mjs';
import { judgeHref, judgeLabel, labelCells, navLinks, NAV_LINKS_MAX, NAV_LABEL_CELLS, NAV_HREF_MAX } from '../src/lib/nav-links.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const BIN = join(resolve(HERE, '..'), 'bin', 'livemap.mjs');
const MINI = join(HERE, 'fixtures', 'mini');
const made = [];
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }); });
const tmp = () => { const d = mkdtempSync(join(tmpdir(), 'livemap 바깥 링크 검사-')); made.push(d); return d; };
// mini 사본의 설정을 고쳐 쓴다. edit 은 설정 객체를 받아 고친다
function miniWith(edit) {
  const dir = tmp();
  cpSync(MINI, dir, { recursive: true });
  const file = join(dir, 'map/config.json');
  const cfg = JSON.parse(readFileSync(file, 'utf8'));
  edit(cfg);
  writeFileSync(file, JSON.stringify(cfg, null, 2) + '\n');
  return dir;
}
const OUT = ['graph.json', 'data.json', 'overview.json'];
// 세 산출을 generatedAt 만 지운 글자 그대로 읽는다
async function outputs(dir) {
  const out = join(dir, 'out');
  const say = console.log; console.log = () => {};
  try { await build(dir, out); } finally { console.log = say; }
  return Object.fromEntries(OUT.map((f) => [f, readFileSync(join(out, f), 'utf8').replace(/"generatedAt":"[^"]*"/g, '"generatedAt":""')]));
}

// 눈에 안 보이거나 헷갈리는 글자
const ch = (...cps) => String.fromCodePoint(...cps);
const NUL = ch(0x0), NEL = ch(0x85), NBSP = ch(0xa0), ZWSP = ch(0x200b), ZWJ = ch(0x200d), LSEP = ch(0x2028), RLO = ch(0x202e), IDEO_SPACE = ch(0x3000), LONE = ch(0xd800);
const HANGUL_FILLER = ch(0x3164), CHOSEONG_FILLER = ch(0x115f), JUNGSEONG_FILLER = ch(0x1160), HALF_FILLER = ch(0xffa0), BRAILLE_BLANK = ch(0x2800), CGJ = ch(0x34f), ACUTE = ch(0x301);

const EXTERNAL = ['https://docs.example.invalid/', 'http://docs.example.invalid/x?y=1#z', 'HTTPS://DOCS.EXAMPLE.INVALID/', 'https://docs.example.invalid', 'http://localhost:3000/', 'https://127.0.0.1:8443/x', 'https://[::1]/', 'https://docs.example.invalid/#/more', 'https://한글.example.invalid/길/', 'https://docs.example.invalid/@user', 'https://docs.example.invalid/a?b=c@d'];
const RELATIVE = ['./handbook/', '../handbook/', '/handbook/', './handbook/index.html', './x/?q=1', './x/#frag', './x/?q=1#frag', '../../../../x/', '../', '/', './안내/', './a%20b/', './a:b/c', `./${'x'.repeat(NAV_HREF_MAX - 2)}`];
const REJECTED = [
  // scheme 이 http, https 가 아니다
  'javascript:alert(1)', 'JavaScript:alert(1)', 'javascript://%0aalert(1)', 'data:text/html,x', 'vbscript:x', 'file:///etc/passwd', 'blob:https://x/y', 'mailto:a@b.example', 'tel:1', 'ftp://x/y', 'about:blank',
  // scheme 으로 읽히는 꼴
  'a:b/c', 'localhost:3000/x', 'docs.example.invalid:8080/guide',
  // http(s) 인데 // 와 호스트가 없다. 브라우저는 상황판 주소에 따라 상대로도 절대로도 읽는다
  'https:foo', 'http:foo', 'https:/foo', 'https:///foo', 'https://', 'https://?x', 'https://#x',
  // 파서가 못 읽는다
  'https://:80/', 'https://docs.example.invalid:99999/',
  // 계정 정보: 값이 있든 비었든 호스트 앞의 @ 는 받지 않는다
  'https://a@b.example.invalid/', 'https://user:pass@host.example.invalid/', 'https://:pw@host.example.invalid/', 'https://docs.example.invalid@other.example.invalid/', 'https://@docs.example.invalid/', 'https://:@docs.example.invalid/',
  // 공백, 제어 문자, 형식 문자: 브라우저가 지우고 읽어 뜻이 바뀐다. 그 글자 하나만 문제인 값도 둔다
  ' javascript:alert(1)', 'java\tscript:alert(1)', 'java\nscript:alert(1)', `${NUL}javascript:alert(1)`, './a b/', './a\tb/', 'https://docs.example.invalid/a b',
  `./x${NBSP}y/`, `./x${IDEO_SPACE}/`, `./x${NEL}/`, `./x${LSEP}/`, `./x/${ZWSP}`, `./x/${RLO}y`, `./x${LONE}`,
  // 백슬래시는 어디에 있든 거부한다. 브라우저가 / 로 읽어 호스트가 바뀐다
  '/\\other.example.invalid', '\\/other.example.invalid', '\\\\other.example.invalid', '/\\/other.example.invalid', '\\x', './\\x', './x\\y', '/x\\..\\..\\y', 'https:\\\\foo', 'https://docs.example.invalid\\@other.example.invalid/',
  // 다른 호스트로 풀리거나 // 로 시작하는 경로로 풀린다
  '//other.example.invalid', '//other.example.invalid/x', '///other.example.invalid', '/.//other.example.invalid/', '/x/..//other.example.invalid', '../..//other.example.invalid/', '/%2e//other.example.invalid/',
  // ./ ../ / 로 시작하지 않는 상대 주소(scheme 을 빼먹은 호스트일 수 있다)
  'handbook/', 'handbook', 'docs.example.invalid/guide', 'www.example.invalid', '..', '.', '%6aavascript:alert(1)',
  // 상황판 자신(상황판 문서 기준)
  '#/more', '#', '?x=1', './', './#/more', './?x#/more', './index.html', './index.html#/journeys', './x/../', './x/../#/more',
  // 꼴
  '', `./${'x'.repeat(NAV_HREF_MAX - 1)}`,
];

test('바깥 링크 주소 판정: http(s) 절대 주소는 새 탭, ./ ../ / 로 시작하는 상대 주소는 같은 탭', () => {
  for (const h of EXTERNAL) assert.deepEqual(judgeHref(h), { ok: true, external: true }, h);
  for (const h of RELATIVE) assert.deepEqual(judgeHref(h), { ok: true, external: false }, h);
});

test('바깥 링크 주소 판정: 다른 scheme, 슬래시가 모자란 http(s), 계정 정보, 공백과 제어 문자와 백슬래시, 다른 호스트로 풀리는 상대 주소, 상황판 자신은 거부', () => {
  for (const h of REJECTED) { const r = judgeHref(h); assert.equal(r.ok, false, JSON.stringify(h)); assert.equal(typeof r.why, 'string'); assert.ok(r.why.length > 0, JSON.stringify(h)); }
  for (const h of [0, 1, NaN, true, false, null, undefined, {}, { href: './x/' }, [], ['./x/']]) assert.equal(judgeHref(h).ok, false, JSON.stringify(h));
  // 걸린 글자는 값 대신 자리와 코드 포인트로 알린다
  assert.match(judgeHref(`./x/${ZWSP}`).why, /5번째 글자 U\+200B/);
  assert.match(judgeHref('./a\\b').why, /4번째 글자 U\+005C/);
});

test('바깥 링크 주소 판정: 통과한 값은 http 와 https 어느 상황판 주소에서 풀어도 뜻이 같다', () => {
  // 통과 후보와 거부 후보를 모두 판정에 넣고, 통과한 것 전부에 성질을 단언한다.
  // https:foo 나 /\host 같은 값이 통과하게 되면 여기서 성질이 깨진다
  const bases = ['https://board.example.invalid/map/', 'http://127.0.0.1:4180/map/', 'https://pages.example.invalid/group/project/', 'https://pages.example.invalid/'];
  let passed = 0;
  for (const h of [...EXTERNAL, ...RELATIVE, ...REJECTED]) {
    const r = judgeHref(h);
    if (!r.ok) continue;
    passed += 1;
    for (const b of bases) {
      const u = new URL(h, b);
      assert.ok(['http:', 'https:'].includes(u.protocol), `${h} @ ${b}`);
      // 바깥 주소는 기준 주소와 무관하게 같은 주소다. 상대 주소는 상황판과 같은 출처에 남고 // 로 시작하는 경로가 되지 않는다
      if (r.external) assert.equal(u.href, new URL(h).href, `${h} @ ${b}`);
      else { assert.equal(u.origin, new URL(b).origin, `${h} @ ${b}`); assert.equal(u.pathname.startsWith('//'), false, `${h} @ ${b}`); }
    }
  }
  assert.equal(passed, EXTERNAL.length + RELATIVE.length);
});

test('바깥 링크 라벨: NFC 로 맞추고 앞뒤 공백을 뗀다. 빈 값, 보이는 글자가 없는 값, 제어 문자, 16칸 초과는 거부(전각 2칸, 그 밖 1칸)', () => {
  assert.equal(NAV_LABEL_CELLS, 16);
  assert.equal(labelCells('가나다라마바사아'), 16);
  assert.equal(labelCells('Documentation'), 13);
  assert.equal(labelCells('운영 대시보드'), 13);
  assert.equal(labelCells('文書ガイド'), 10);
  // 1칸과 2칸의 경계: 화살표와 악센트 글자는 1칸, CJK 부수(U+2E80)부터와 풀어 쓴 한글 자모는 2칸
  assert.deepEqual([ch(0x2192), 'é', ch(0x2e7f), ch(0x2e80), ch(0x1112), ch(0x1100), ch(0x11ff), ch(0x1200), ch(0x1f600)].map(labelCells), [1, 1, 1, 2, 2, 2, 2, 1, 2]);
  assert.deepEqual([5, null, undefined, {}].map(labelCells), [0, 0, 0, 0]);
  assert.deepEqual(judgeLabel('  핸드북 '), { ok: true, label: '핸드북' });
  assert.deepEqual(judgeLabel('가나다라마바사아'), { ok: true, label: '가나다라마바사아' });
  assert.deepEqual(judgeLabel('Design handbook!'), { ok: true, label: 'Design handbook!' });
  // 조합형(NFD) 한글은 정규화한 뒤 센다. 파일 이름에서 복사한 글자가 이 꼴이다
  const nfd = '운영대시보드'.normalize('NFD');
  assert.ok([...nfd].length > 8);
  assert.deepEqual(judgeLabel(nfd), { ok: true, label: '운영대시보드' });
  const bad = [
    '', '   ', '가나다라마바사아자', 'Seventeen letters', '줄\n바꿈', '탭\t문자', `방향${RLO}뒤집기`, `영${ZWSP}폭`, `줄${LSEP}구분`, `짝${LONE}없음`, ZWSP,
    // 보이는 글자가 없는 라벨: 한글 채움 문자, 결합 부호만, 점자 빈칸
    HANGUL_FILLER, CHOSEONG_FILLER, JUNGSEONG_FILLER.repeat(8), HALF_FILLER, BRAILLE_BLANK, CGJ.repeat(16), ACUTE, `${HANGUL_FILLER} ${BRAILLE_BLANK}`,
    12345678, null, undefined, { text: '핸드북' }, ['핸드북'], true,
  ];
  for (const b of bad) { const r = judgeLabel(b); assert.equal(r.ok, false, JSON.stringify(b)); assert.ok(r.why.length > 0); }
  // 걸린 글자는 자리와 코드 포인트로 알린다(메신저에서 복사하면 영폭 문자가 딸려 온다)
  assert.match(judgeLabel(`a${ZWJ}b`).why, /2번째 글자 U\+200D/);
});

test('바깥 링크 라벨: 긴 값은 정규화하거나 펼치기 전에 길이로 거른다', () => {
  // 결합 부호가 길게 이어진 글은 NFC 정규화가 제곱으로 느려진다(40만 자에 10초). 길이를 먼저 보면 바로 끝난다
  const heavy = `a${(ACUTE + ch(0x323)).repeat(200_000)}`;
  const t0 = performance.now();
  const r = judgeLabel(heavy);
  const ms = performance.now() - t0;
  assert.equal(r.ok, false);
  assert.ok(ms < 500, `긴 라벨 판정 ${Math.round(ms)}ms`);
  assert.equal(r.why.includes(ACUTE), false);
  assert.equal(judgeLabel('가'.repeat(257)).ok, false);
  // 문구에 라벨 값이 실리지 않는다
  const p = navLinks({ nav: { links: [{ label: '비밀라벨'.repeat(20), href: './x/' }, { label: '비밀라벨비밀라벨비', href: './x/' }] } }).problems;
  assert.equal(p.length, 2);
  for (const x of p) assert.equal(x.msg.includes('비밀라벨'), false, x.msg);
});

test('바깥 링크 목록: 통과한 것만 설정 순서대로, label 과 href 와 external 만 새 객체로 싣는다', () => {
  const cfg = { nav: { links: [{ label: ' 핸드북 ', href: './handbook/', token: 'x', newTab: true }, { label: '문서', href: 'HTTPS://Docs.Example.invalid/Guide?q=1#top' }] } };
  const r = navLinks(cfg);
  // 주소는 적은 그대로 싣는다(정규화하지 않는다)
  assert.deepEqual(r.links, [{ label: '핸드북', href: './handbook/' }, { label: '문서', href: 'HTTPS://Docs.Example.invalid/Guide?q=1#top', external: true }]);
  assert.deepEqual(r.problems, []);
  assert.notEqual(r.links[0], cfg.nav.links[0]);
  // 새 탭 여부는 주소가 정한다. 설정에 external 을 적어도 읽지 않는다
  assert.deepEqual(navLinks({ nav: { links: [{ label: '핸드북', href: './handbook/', external: true }, { label: '문서', href: 'https://docs.example.invalid/', external: false }] } }).links,
    [{ label: '핸드북', href: './handbook/' }, { label: '문서', href: 'https://docs.example.invalid/', external: true }]);
});

test('바깥 링크 목록: 링크가 없는 설정은 문제도 링크도 없다', () => {
  for (const cfg of [{}, { nav: null }, { nav: {} }, { nav: { links: null } }, { nav: { links: [] } }, null, undefined]) assert.deepEqual(navLinks(cfg), { links: [], problems: [] }, JSON.stringify(cfg));
});

test('바깥 링크 목록: 꼴이 틀린 설정은 던지지 않고 nav.link-invalid 로 낸다', () => {
  const one = (cfg) => { const r = navLinks(cfg); assert.deepEqual(r.links, [], JSON.stringify(cfg)); return r.problems.map((p) => [p.code, p.id]); };
  for (const nav of [[], 'x', 0, '', false, true, 7]) assert.deepEqual(one({ nav }), [['nav.link-invalid', 'nav']], JSON.stringify(nav));
  for (const links of ['x', 0, '', false, true, { label: '핸드북', href: './handbook/' }]) assert.deepEqual(one({ nav: { links } }), [['nav.link-invalid', 'nav.links']], JSON.stringify(links));
  assert.deepEqual(one({ nav: { links: [null, 1, 'x', []] } }), [0, 1, 2, 3].map((i) => ['nav.link-invalid', `nav.links.${i}`]));
  assert.deepEqual(one({ nav: { links: [{ label: 12345678, href: './x/' }, { label: '핸드북' }, { href: './x/' }, { label: { text: '핸드북' }, href: './x/' }] } }), [0, 1, 2, 3].map((i) => ['nav.link-invalid', `nav.links.${i}`]));
  // 문구는 순번과 까닭을 말하고 주소 값을 되풀이하지 않는다(계정 정보가 든 주소가 검사 출력에 남지 않게)
  const r = navLinks({ nav: { links: [{ label: '문서', href: 'https://user:secret@docs.example.invalid/' }] } });
  assert.equal(r.problems.length, 1);
  assert.match(r.problems[0].msg, /^nav\.link-invalid: nav\.links\[0\] 항목의 href 에 계정 정보/);
  assert.equal(r.problems[0].msg.includes('secret'), false);
});

test('바깥 링크 목록: 통과한 링크가 3개를 넘으면 nav.links-too-many 한 줄이고 앞의 셋만 그린다. 거부는 빼고 센다', () => {
  assert.equal(NAV_LINKS_MAX, 3);
  const ok = (n) => ({ label: `문서 ${n}`, href: `./d${n}/` });
  const bad = { label: '나쁨', href: 'javascript:alert(1)' };
  const four = navLinks({ nav: { links: [ok(1), ok(2), ok(3), ok(4)] } });
  assert.deepEqual(four.links.map((l) => l.href), ['./d1/', './d2/', './d3/']);
  assert.deepEqual(four.problems.map((p) => [p.code, p.id]), [['nav.links-too-many', 'nav.links']]);
  assert.match(four.problems[0].msg, /통과한 링크 4개 가운데 앞의 3개만/);
  // 넷 중 하나가 거부면 통과가 셋이라 상한 문제는 없다
  const mixed = navLinks({ nav: { links: [bad, ok(1), ok(2), ok(3)] } });
  assert.deepEqual(mixed.links.map((l) => l.href), ['./d1/', './d2/', './d3/']);
  assert.deepEqual(mixed.problems.map((p) => [p.code, p.id]), [['nav.link-invalid', 'nav.links.0']]);
  // 거부 둘과 통과 넷: 상한 문구는 설정에 적은 수(6)가 아니라 통과한 수(4)를 말한다
  const six = navLinks({ nav: { links: [ok(1), bad, ok(2), ok(3), bad, ok(4)] } });
  assert.deepEqual(six.links.map((l) => l.href), ['./d1/', './d2/', './d3/']);
  assert.deepEqual(six.problems.map((p) => [p.code, p.id]), [['nav.link-invalid', 'nav.links.1'], ['nav.link-invalid', 'nav.links.4'], ['nav.links-too-many', 'nav.links']]);
  assert.match(six.problems[2].msg, /통과한 링크 4개 가운데 앞의 3개만/);
  const exact = navLinks({ nav: { links: [ok(1), ok(2), ok(3)] } });
  assert.deepEqual([exact.links.length, exact.problems.length], [3, 0]);
});

test('바깥 링크 산출: 통과한 링크가 0개인 네 설정은 세 산출이 서로 같고 navLinks 키가 없다', async () => {
  const base = await outputs(miniWith(() => {}));
  const variants = {
    'nav: {}': (c) => { c.nav = {}; },
    'links: []': (c) => { c.nav = { links: [] }; },
    '전부 거부': (c) => { c.nav = { links: [{ label: '나쁨', href: 'javascript:alert(1)' }, { label: '', href: './x/' }, null] }; },
  };
  for (const [name, edit] of Object.entries(variants)) {
    const got = await outputs(miniWith(edit));
    for (const f of OUT) assert.equal(got[f], base[f], `${name}: ${f}`);
  }
  assert.equal('navLinks' in JSON.parse(base['data.json']), false);
  assert.equal('navLinks' in JSON.parse(base['overview.json']), false);
  assert.equal('nav' in JSON.parse(base['data.json']), false);
});

test('바깥 링크 산출: 통과한 링크만 data.json 과 overview.json 의 navLinks 에 같은 값으로 실리고 graph.json 은 그대로다', async () => {
  const base = await outputs(miniWith(() => {}));
  const got = await outputs(miniWith((c) => {
    c.nav = { links: [{ label: '핸드북', href: './handbook/' }, { label: '나쁨', href: '//other.example.invalid' }, { label: '계정', href: 'https://user:secret@acct.example.invalid/' }, { label: '문서', href: 'https://docs.example.invalid/', note: '여분-필드' }] };
  }));
  const want = [{ label: '핸드북', href: './handbook/' }, { label: '문서', href: 'https://docs.example.invalid/', external: true }];
  assert.deepEqual(JSON.parse(got['data.json']).navLinks, want);
  assert.deepEqual(JSON.parse(got['overview.json']).navLinks, want);
  assert.equal(got['graph.json'], base['graph.json']);
  // 새 키 말고는 링크 없는 산출과 같다. 설정의 nav 원본, 거부된 링크, 여분 필드는 어느 산출에도 없다
  for (const f of ['data.json', 'overview.json']) {
    const { navLinks: _, ...rest } = JSON.parse(got[f]);
    assert.deepEqual(rest, JSON.parse(base[f]), f);
  }
  for (const f of OUT) for (const leak of ['other.example.invalid', 'secret', 'acct.example.invalid', '여분-필드']) assert.equal(got[f].includes(leak), false, `${f}: ${leak}`);
});

test('바깥 링크 검사: 코드 둘은 error, 처리는 config, 대상은 설정 키다. 6건 묶음 대상이 아니다', () => {
  for (const code of ['nav.link-invalid', 'nav.links-too-many']) {
    assert.deepEqual([ISSUE_CODES[code]?.level, ISSUE_CODES[code]?.resolutions, ISSUE_CODES[code]?.target], ['error', ['config'], '설정'], code);
    assert.equal(NEW_CODES.has(code), false, code);
  }
  const d = { adapters: [], semantic: { journeys: [] }, summary: { routes: 0, apis: 0, dbFunctions: 0 }, tests: [], tasks: [], decisions: [], roadmap: [], milestones: [], orphans: { screens: [], apis: [], tests: [] }, deploy: null, issues: [] };
  const ok = (n) => ({ label: `문서 ${n}`, href: `./d${n}/` });
  const ps = checkProblems(d, { nav: { links: [ok(1), { label: '나쁨', href: 'https:foo' }, ok(2), ok(3), ok(4)] } }).filter((p) => p.code.startsWith('nav.'));
  assert.deepEqual(ps.map((p) => [p.level, p.code, p.subject, p.resolutions]), [
    ['error', 'nav.link-invalid', { kind: 'config', id: 'nav.links.1' }, ['config']],
    ['error', 'nav.links-too-many', { kind: 'config', id: 'nav.links' }, ['config']],
  ]);
  assert.deepEqual(checkProblems(d, {}).filter((p) => p.code.startsWith('nav.')), []);
  assert.deepEqual(checkProblems(d, { nav: { links: [ok(1), ok(2), ok(3)] }, budget: { navItems: 9 } }).filter((p) => p.code.startsWith('nav.') || p.code.startsWith('budget.')), []);
});

test('바깥 링크 검사 명령: 잘못된 링크는 check 오류 한 줄이 더해지고 --json 에 대상과 처리가 실린다. 화면 자료에는 통과한 것만 남는다', () => {
  const run = (dir, args) => spawnSync(process.execPath, [BIN, ...args], { cwd: dir, encoding: 'utf8' });
  const errors = (dir) => JSON.parse(run(dir, ['check', '--json']).stdout).errors;
  const plain = miniWith(() => {});
  const dir = miniWith((c) => { c.nav = { links: [{ label: '핸드북', href: './handbook/' }, { label: '나쁨', href: '/\\other.example.invalid' }] }; c.budget.navItems = 7; });
  // mini 는 링크 없이도 오류가 있다. 잘못된 링크 하나가 오류 수를 하나 올린다
  assert.equal(errors(dir), errors(plain) + 1);
  const text = run(dir, ['check']);
  assert.equal((text.stdout.match(/^✗ nav\.link-invalid: nav\.links\[1\] 항목의 href 에 공백, 제어 문자, 보이지 않는 형식 문자, 백슬래시 가운데 하나가 있음\(2번째 글자 U\+005C\)/gm) || []).length, 1, text.stdout);
  assert.equal(text.stdout.includes('other.example.invalid'), false);
  const j = JSON.parse(run(dir, ['check', '--json']).stdout);
  assert.deepEqual(j.problems.filter((p) => p.code.startsWith('nav.')).map((p) => [p.level, p.code, p.subject, p.resolutions]), [['error', 'nav.link-invalid', { kind: 'config', id: 'nav.links.1' }, ['config']]]);
  assert.equal(j.problems.some((p) => p.code === 'budget.nav-items-low'), false);
  assert.equal(run(dir, ['build']).status, 0);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'map/.out/overview.json'), 'utf8')).navLinks, [{ label: '핸드북', href: './handbook/' }]);
});

test('바깥 링크와 커밋 전 훅: 설정 파일이 스테이징돼도 nav.* 는 세지 않는다', () => {
  const d = { adapters: [], semantic: { journeys: [] }, summary: { routes: 0, apis: 0, dbFunctions: 0 }, tests: [], tasks: [], decisions: [], roadmap: [], milestones: [], orphans: { screens: [], apis: [], tests: [] }, deploy: null, issues: [] };
  const cfg = { tasks: { dir: 'tasks', index: 'tasks/index.md' }, architecture: { dir: 'map/architecture' }, nav: { links: [{ label: '나쁨', href: 'javascript:alert(1)' }, ...[1, 2, 3, 4].map((n) => ({ label: `문서 ${n}`, href: `./d${n}/` }))] }, budget: { navItems: 6 } };
  const problems = checkProblems(d, cfg);
  assert.deepEqual(problems.map((p) => p.code).sort(), ['budget.nav-items-low', 'nav.link-invalid', 'nav.links-too-many']);
  assert.deepEqual(stagedProblems(problems, ['map/config.json'], cfg), []);
});
