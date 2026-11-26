// 위쪽 메뉴의 바깥 링크(2.4.0): map/config.json 의 nav.links 를 판정해 그릴 링크와 문제 목록을 돌려준다.
// 빌드(derive)와 검사(check)가 이 함수 하나를 쓴다. 화면과 크롤러는 산출의 external 만 읽고 주소를 다시 판정하지 않는다.
// 설정은 프로젝트가 쓰는 값이지만 산출(overview.json)은 상황판을 보는 누구나 받는다. 그래서 상황판 출처에서 스크립트가 돌 수 있는 주소,
// 상대 주소로 적었는데 다른 호스트로 풀리는 주소, 계정 정보가 든 주소는 빌드에서 뺀다.
// JSON 으로 읽은 값이면 꼴이 틀려도 던지지 않는다(던지면 빌드가 통째로 멈춘다). 긴 값은 정규화하거나 펼치기 전에 길이로 거른다.

/** 그리는 링크 수 상한. 넘으면 nav.links-too-many 이고 앞의 셋만 그린다 */
export const NAV_LINKS_MAX = 3;
/** 라벨 폭 상한(칸). 전각 글자는 2칸, 그 밖은 1칸: 한글 8자, 영문 16자 */
export const NAV_LABEL_CELLS = 16;
export const NAV_HREF_MAX = 2048;
// 라벨 원문의 길이 상한(UTF-16 단위). 16칸 라벨은 조합형 한글이나 결합 부호를 써도 이보다 훨씬 짧다.
// 정규화(NFC)는 결합 부호가 길게 이어진 글에서 제곱으로 느려지므로 그 전에 거른다
const NAV_LABEL_RAW_MAX = 256;

// 상대 주소를 풀어 보는 가짜 기준 주소. 실제 상황판 주소는 빌드가 모른다. 호스트와 폴더 이름은 설정에 우연히 적힐 수 없는 값으로 둔다
const BASE = new URL('https://livemap-base.invalid/livemap-base-dir/livemap-board/');
// WHATWG scheme 문법. 아래 UNSAFE 가 탭, 줄바꿈, 앞뒤 공백을 먼저 거르므로 브라우저 파서의 scheme 판정과 같다
const SCHEME = /^[A-Za-z][A-Za-z0-9+.-]*:/;
// 제어 문자, 모든 공백, 형식 문자(영폭, 방향 제어), 짝 없는 서로게이트, 백슬래시.
// 브라우저는 주소 안의 탭과 줄바꿈을 지우고(java<탭>script: 가 javascript: 가 된다) 백슬래시를 / 로 읽는다(/\host 가 //host 가 된다)
const UNSAFE = /[\p{Cc}\p{Z}\p{Cf}\p{Cs}\\]/u;
const no = (why) => ({ ok: false, why });
// 걸린 글자의 자리와 코드 포인트. 값 자체는 문구에 싣지 않으므로 어느 글자인지는 이것으로 찾는다(영폭 문자처럼 눈에 안 보이는 글자가 흔하다)
const where = (s, re) => {
  const m = re.exec(s);
  if (!m) return '';
  return `(${[...s.slice(0, m.index)].length + 1}번째 글자 U+${m[0].codePointAt(0).toString(16).toUpperCase().padStart(4, '0')})`;
};

/** 주소 하나를 판정한다: { ok: true, external } 또는 { ok: false, why }. external 이 참이면 새 탭으로 여는 http(s) 절대 주소다 */
export function judgeHref(href) {
  if (typeof href !== 'string') return no('href 가 문자열이 아님');
  if (href === '') return no('href 가 비어 있음');
  if (href.length > NAV_HREF_MAX) return no(`href 가 ${NAV_HREF_MAX}자를 넘음`);
  if (UNSAFE.test(href)) return no(`href 에 공백, 제어 문자, 보이지 않는 형식 문자, 백슬래시 가운데 하나가 있음${where(href, UNSAFE)}`);
  if (SCHEME.test(href)) {
    // https:foo 나 https:/foo 는 상황판 주소가 https 냐 http 냐에 따라 브라우저가 상대로도 절대로도 읽는다. 글자 그대로 :// 와 호스트가 있어야 한다
    if (!/^https?:\/\/[^/?#]/i.test(href)) return no('href 가 http:// 나 https:// 로 시작하는 주소가 아님');
    // 계정 정보는 값이 비어 있어도(https://@host/) 받지 않는다. 호스트 앞의 @ 를 글자로 본다
    if (/^https?:\/\/[^/?#]*@/i.test(href)) return no('href 에 계정 정보(호스트 앞의 @)가 있음');
    let u;
    try { u = new URL(href); } catch { return no('href 가 주소로 읽히지 않음'); }
    if (!u.hostname) return no('href 에 호스트가 없음');
    return { ok: true, external: true };
  }
  if (/^[#?]/.test(href)) return no('href 가 상황판 자신을 가리킴');
  if (href.startsWith('//')) return no('href 가 // 로 시작해 다른 호스트로 풀림');
  // scheme 을 빼먹은 호스트(docs.example.com/guide)가 상대 경로로 조용히 통과하지 않게 시작 글자를 정한다
  if (!/^(\.\.?)?\//.test(href)) return no('상대 주소인 href 가 ./ 나 ../ 나 / 로 시작하지 않음(바깥 주소는 https:// 부터 적는다)');
  let u;
  try { u = new URL(href, BASE); } catch { return no('href 가 주소로 읽히지 않음'); }
  if (u.origin !== BASE.origin) return no('href 가 다른 호스트로 풀림');
  // 점 조각을 거쳐 //host 꼴 경로가 되는 값(/.//host/). 브라우저는 같은 출처로 풀지만 받는 서버가 다르게 읽을 수 있어 받지 않는다
  if (u.pathname.startsWith('//')) return no('href 가 // 로 시작하는 경로로 풀림');
  // 상황판 문서 기준으로 자신을 가리키는 꼴(./, ./index.html, ./x/../). 실제 주소를 모르므로 /map/ 처럼 사이트 기준으로 적은 자신은 가리지 못한다
  if (u.pathname === BASE.pathname || u.pathname === `${BASE.pathname}index.html`) return no('href 가 상황판 자신을 가리킴');
  return { ok: true, external: false };
}

// 전각으로 그려지는 글자: 한글 자모, CJK 부수부터 위(가나, 한글 음절, 한자, 전각 기호, 이모지)
const wide = (cp) => (cp >= 0x1100 && cp <= 0x11ff) || cp >= 0x2e80;
/** 라벨 폭(칸): 전각 글자 2, 그 밖 1. 화면 폭에 비례하는 어림이다(메뉴 글자 12.5px 에서 한글 약 12px, 영문 7~9px). 문자열이 아니면 0 */
export const labelCells = (label) => (typeof label === 'string' ? [...label].reduce((n, ch) => n + (wide(ch.codePointAt(0)) ? 2 : 1), 0) : 0);
// 라벨에 둘 수 없는 글자: 제어 문자, 형식 문자, 줄 구분 문자, 짝 없는 서로게이트
const LABEL_UNSAFE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/u;
// 눈에 보이지 않는 글자: 기본 무시 글자(한글 채움 문자 포함), 결합 부호, 공백, 점자 빈칸. 이것만으로 된 라벨은 글자 없는 메뉴 항목이 된다
const INVISIBLE = new RegExp(`[\\p{Default_Ignorable_Code_Point}\\p{M}\\p{Z}${String.fromCodePoint(0x2800)}]`, 'gu');

/** 라벨 하나를 판정한다: { ok: true, label } 또는 { ok: false, why }. label 은 NFC 로 맞추고 앞뒤 공백을 뗀 값이다 */
export function judgeLabel(raw) {
  if (typeof raw !== 'string') return no('label 이 문자열이 아님');
  if (raw.length > NAV_LABEL_RAW_MAX) return no(`label 이 ${NAV_LABEL_CELLS}칸을 넘음(원문 ${raw.length}자)`);
  const label = raw.normalize('NFC').trim();
  if (label === '') return no('label 이 비어 있음');
  if (LABEL_UNSAFE.test(label)) return no(`label 에 제어 문자, 줄바꿈, 보이지 않는 형식 문자 가운데 하나가 있음${where(label, LABEL_UNSAFE)}`);
  if (label.replace(INVISIBLE, '') === '') return no('label 에 보이는 글자가 없음');
  const cells = labelCells(label);
  if (cells > NAV_LABEL_CELLS) return no(`label 이 ${cells}칸으로 ${NAV_LABEL_CELLS}칸을 넘음(전각 글자 2칸, 그 밖 1칸)`);
  return { ok: true, label };
}

const isObj = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const invalid = (id, what, fix = 'nav.links') => ({ code: 'nav.link-invalid', id, msg: `nav.link-invalid: ${what}. 그리지 않는다. map/config.json 의 ${fix} 를 고친다` });

/**
 * 설정의 nav.links 를 판정한다. links 는 그릴 링크(설정 순서, 거부를 뺀 뒤 앞의 NAV_LINKS_MAX 개)이고
 * 항목은 { label, href } 에 바깥 주소일 때만 external: true 를 붙인 새 객체다. 설정의 다른 필드(external 포함)는 읽지 않는다.
 * problems 는 { code, id, msg } 목록이고 id 는 설정 키(nav, nav.links, nav.links.<순번>, 순번은 0부터)다.
 * 문구에 주소와 라벨 값을 되풀이하지 않는다(검사 출력에 계정 정보가 남지 않게). 걸린 글자가 있으면 그 자리와 코드 포인트만 적는다.
 */
export function navLinks(cfg) {
  const nav = cfg?.nav;
  if (nav == null) return { links: [], problems: [] };
  if (!isObj(nav)) return { links: [], problems: [invalid('nav', 'nav 가 객체가 아님', 'nav')] };
  if (nav.links == null) return { links: [], problems: [] };
  if (!Array.isArray(nav.links)) return { links: [], problems: [invalid('nav.links', 'nav.links 가 배열이 아님')] };
  const passed = [], problems = [];
  nav.links.forEach((item, i) => {
    const bad = (what) => { problems.push(invalid(`nav.links.${i}`, `nav.links[${i}] ${what}`)); };
    if (!isObj(item)) return bad('항목이 객체가 아님');
    const label = judgeLabel(item.label);
    if (!label.ok) return bad(`항목의 ${label.why}`);
    const href = judgeHref(item.href);
    if (!href.ok) return bad(`항목의 ${href.why}`);
    passed.push({ label: label.label, href: item.href, ...(href.external ? { external: true } : {}) });
  });
  if (passed.length > NAV_LINKS_MAX) {
    problems.push({ code: 'nav.links-too-many', id: 'nav.links', msg: `nav.links-too-many: 통과한 링크 ${passed.length}개 가운데 앞의 ${NAV_LINKS_MAX}개만 그림. map/config.json 의 nav.links 를 ${NAV_LINKS_MAX}개 이하로 줄인다` });
  }
  return { links: passed.slice(0, NAV_LINKS_MAX), problems };
}
