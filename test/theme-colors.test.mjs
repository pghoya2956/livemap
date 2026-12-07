// 테마 색 정적 검사(2.5.1): 화면 CSS(ui/styles.css, site/map.css 로 복사된다)의 색이 두 테마를 따르는지 본다.
// 색 값은 :root 토큰에만 두고 토큰은 light-dark(밝은, 어두운) 짝이다. 규칙은 토큰(var)이나 토큰을 섞은 color-mix 만 쓴다.
// 예외는 캡처 그림 위 글자와 덮개(.live)뿐이다. 그림 위라 테마와 관계없이 같은 색이다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PKG = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CSS = readFileSync(join(PKG, 'ui', 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const RAW_COLOR = /rgba?\([^)]*\)|hsla?\([^)]*\)|#[0-9A-Fa-f]{3,8}\b/g;
const HAS_RAW = new RegExp(RAW_COLOR.source);
const FIXED_OK = /^\.live\b/;

// 가장 안쪽 블록마다 { selector, decls: [[prop, value]] }. @media 와 @keyframes 안의 규칙도 그 블록으로 나온다
const rules = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({
  selector: sel.trim(),
  decls: body.split(';').map((d) => d.trim()).filter(Boolean).map((d) => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; }),
}));
const root = rules.find((r) => r.selector === ':root');
const tokens = Object.fromEntries(root.decls.filter(([p]) => p.startsWith('--')).map(([p, v]) => [p.slice(2), v]));
const pair = (name) => { const m = /^light-dark\((#[0-9A-Fa-f]{6}),(#[0-9A-Fa-f]{6})\)$/.exec(tokens[name] || ''); return m ? [m[1], m[2]] : null; };

const lum = (h) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

test('테마 색: :root 밖 규칙에 테마를 따르지 않는 rgba, hsl, hex 색이 없다(캡처 덮개 .live 제외)', () => {
  const fixed = [];
  for (const r of rules) {
    if (r === root || r.selector.split(',').every((s) => FIXED_OK.test(s.trim()))) continue;
    for (const [p, v] of r.decls) for (const m of v.match(RAW_COLOR) || []) fixed.push(`${r.selector} { ${p}: ${m} }`);
  }
  assert.deepEqual(fixed, []);
});

test('테마 색: :root 의 색 토큰은 light-dark 짝이거나 다른 토큰에서 나온다', () => {
  const loose = Object.entries(tokens).filter(([, v]) => HAS_RAW.test(v) && !v.startsWith('light-dark(')).map(([k, v]) => `--${k}: ${v}`);
  assert.deepEqual(loose, []);
});

test('테마 색: 글자색 토큰은 두 테마의 패널과 바탕 위에서 대비 4.5:1 이상이다', () => {
  const used = new Set();
  for (const r of rules) for (const [p, v] of r.decls) {
    const m = /^var\(--([\w-]+)\)$/.exec(v);
    if (p === 'color' && m && !m[1].startsWith('on-')) used.add(m[1]);
  }
  const low = [];
  for (const t of used) {
    const fg = pair(t);
    assert.ok(fg, `글자색 토큰 --${t} 이 light-dark(hex, hex) 짝이 아니다`);
    for (const bg of ['panel', 'panel2', 'bg']) [0, 1].forEach((i) => { const c = ratio(fg[i], pair(bg)[i]); if (c < 4.5) low.push(`--${t} on --${bg} ${i ? 'dark' : 'light'} ${c.toFixed(2)}`); });
  }
  assert.deepEqual(low, []);
});

test('테마 색: --dim 은 선 전용이고 글자(color, SVG 글자 fill)에 쓰지 않는다', () => {
  const misuse = [];
  for (const r of rules) for (const [p, v] of r.decls) if (v.includes('var(--dim)') && p !== 'stroke') misuse.push(`${r.selector} { ${p}: ${v} }`);
  assert.deepEqual(misuse, []);
});

test('테마 색: 지도 배지 글자는 배지 바탕 위에서 두 테마 모두 대비 4.5:1 이상이다', () => {
  for (const kind of ['amber', 'violet']) {
    const r = rules.find((x) => x.selector === `.badge.${kind}`);
    const decl = Object.fromEntries(r.decls);
    assert.equal(decl.background, `var(--${kind})`, `.badge.${kind} 바탕은 토큰`);
    assert.equal(decl.color, `var(--on-${kind})`, `.badge.${kind} 글자는 토큰`);
    const fg = pair(`on-${kind}`), bg = pair(kind);
    [0, 1].forEach((i) => assert.ok(ratio(fg[i], bg[i]) >= 4.5, `.badge.${kind} ${i ? 'dark' : 'light'} ${ratio(fg[i], bg[i]).toFixed(2)}`));
  }
});
