# 호스팅과 CSP

## 로컬

`npm run map:serve`(`livemap serve`) → `http://127.0.0.1:4180/map/`. 요청마다 재빌드(5초 캐시)라 병합 전 작업 중 상태가 그대로 보인다. loopback에만 바인드한다. 배포와 같은 CSP를 걸어 인라인 의존을 로컬에서 먼저 잡는다.

## 배포 폴더 만들기: export

`livemap export <dir>`이 화면 파일·서체·프로젝트 캡처·생성물을 브라우저 주소 배치 그대로 한 폴더에 모은다. 먼저 `livemap build`로 생성물을 만든다. 주소→파일 배치는 `serve`와 같은 함수가 정하므로, 로컬에서 본 배치가 그대로 배포된다.

| 브라우저 주소 | export 폴더 안 | 가져오는 곳 |
|---|---|---|
| `/map/`·`/map/map.css`·`/map/map.js` | `index.html`·`map.css`·`map.js` | 패키지 `site/` |
| 서체(`/map/` 아래 fonts 폴더) | fonts 폴더의 `PretendardVariable.woff2`·`LICENSE.txt` | 패키지 `site` 폴더의 fonts |
| `/map/captures/<id>.jpg` | `captures/<id>.jpg` | 프로젝트 `config.captures.site`의 `*.jpg` |
| `/map/data/*.json` | `data/data.json`·`data/overview.json`·`data/graph.json` | `--out`(기본 `map/.out`)의 build 산출 |

- 생성물 셋 중 하나라도 없으면 exit 2. 빈 상황판이 이미지에 실리지 않는다.
- 쓰기 전에 대상 폴더를 비운다. 비우는 대상은 없는 폴더, 빈 폴더, 이전 export 표시 파일(`.livemap-export`)이 있는 폴더뿐이다. 그 밖의 폴더는 지우지 않고 exit 2.
- `livemap serve --static <dir>`이 export 폴더를 재빌드 없이 같은 배치·같은 CSP로 준다. 배포 서버에 넣기 전 확인용이다.

## 정적 서빙 붙이기

원칙은 "이미 있는 정적 서버에 `/map/` 경로 하나". 새 인프라 객체가 없고 제품 배포 주기로 갱신되며 상황판이 자기 뒤처짐을 표시한다. 인증 없는 공개 표면을 만들지 않는다(비공개 저장소의 계획·커밋 메시지가 보인다).

서빙 계약은 export 폴더 하나다.

- `/map/*` → export 폴더. `/map/data/*`에만 `cache-control: no-store`, 나머지는 `no-cache`.
- `/map` → `/map/` 302. SPA 폴백 없이 없는 파일은 404. 경로 탈출(`..`)·숨김 파일 거부.

Node 예(앱 서버에 넣는 형태). 이미지에는 CI가 만든 export 폴더만 넣는다(`COPY map/.out/site/ ./map/site/`).

```js
const mapDir = resolve(fileURLToPath(new URL('../map/site/', import.meta.url)));
async function serveMap(res, sub) {
  let decoded; try { decoded = decodeURIComponent(sub); } catch { fail(404, 'not_found'); }
  if (decoded === '' || decoded === '/') decoded = '/index.html';
  if (decoded.includes('\0') || decoded.split('/').some(p => p.startsWith('.'))) fail(404, 'not_found');
  const target = resolve(mapDir, '.' + decoded);
  const type = staticTypes.get(extname(target));
  if (!target.startsWith(mapDir + sep) || !type) fail(404, 'not_found');
  const info = await stat(target).catch(() => null);
  if (!info || !info.isFile()) fail(404, 'not_found');
  res.writeHead(200, { 'content-type': type, 'cache-control': decoded.startsWith('/data/') ? 'no-store' : 'no-cache' });
  res.end(await readFile(target));
}
// handle(): if (url.pathname === '/map') 302 → '/map/';  if (url.pathname.startsWith('/map/')) serveMap(res, url.pathname.slice(4))
```

`staticTypes`에는 `.html`·`.css`·`.js`·`.json`·`.jpg`·`.woff2`가 있어야 한다. GitHub Pages·Cloudflare Pages는 공개 표면이라 기본으로 권하지 않는다.

## CSP

`default-src 'self'; style-src 'self'; script-src 'self'`가 걸린 서버가 흔하다. 이 정책은 다음을 막는다.

- `<style>`·`<script>` 인라인 블록
- `style="…"` 속성(요소 인라인 스타일도 style-src 위반이다)
- Google Fonts 등 외부 스타일·폰트
- `data:` 이미지

엔진 서빙(`serve`)이 거는 정책은 `default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'`다. 엔진 화면은 이 정책 아래에서 뜨도록 만들고, 로컬 serve와 예산 검사가 같은 정책으로 확인한다. 배포 서버 정책은 이것과 같거나 더 느슨해야 한다(`data/*.json`을 읽으므로 `connect-src 'self'`가 필요하다).

엔진 화면은 그래서 `index.html`(`<div id="root">`와 같은 출처 `map.css`·`map.js`만) + `map.css` + `map.js`다. 1.1.0부터 화면 원본은 엔진 저장소 `ui/`의 React이고, esbuild가 이 세 파일로 번들한다. 파일 이름·위치는 1.0.1과 같다.

- React는 브라우저에서만 렌더한다(`createRoot`). 크기·위치 같은 동적 값은 React `style` prop으로 주는데, React는 이것을 `element.style`(CSSOM)로 넣으므로 `style-src 'self'`가 막지 않는다. 마크업에 `style="…"` 속성으로 남지 않는다.
- 서버 렌더·미리 렌더한 HTML은 쓰지 않는다. 렌더 결과가 마크업의 `style` 속성으로 남아 CSP 위반이 된다.
- `<style>` 요소를 주입하는 CSS-in-JS·컴포넌트 라이브러리, 외부 서체, `data:` 이미지, `eval`을 쓰지 않는다. 그림은 SVG 속성과 `map.css` 클래스, 애니메이션은 `map.css`의 `@keyframes`, 캡처는 같은 출처 `captures/<id>.jpg`다.
- 번들 끝에 React 라이선스 고지가 있다(`legalComments: 'eof'`).

화면을 고칠 때 이 규칙을 지키면 위 정책에서 뜬다.

## 바깥 링크와 보조 화면

`nav.links`(2.4.0, README 「위쪽 메뉴의 바깥 링크」)로 붙인 링크는 문서 이동이라 엔진 정책을 바꿀 것이 없다. 엔진 정책의 지시어는 페이지가 읽어 들이는 자원, 폼 제출(`form-action`), 끼워 넣기(`frame-ancestors`), base 요소(`base-uri`)를 다루고, http(s) 주소로 가는 같은 탭 이동과 새 탭 열기는 막지 않는다. `script-src 'self'`는 `javascript:` 주소의 실행을 막는데 엔진은 그런 주소를 빌드에서 이미 뺀다. 배포 서버가 `sandbox` 지시어를 더 걸면 새 탭에 `allow-popups`가 필요하다.

상대 주소는 상황판 페이지 주소를 기준으로 풀린다(`base-uri 'none'`이라 기준을 바꿀 수 없다).

| 상황판 주소 | `./handbook/` | `../handbook/` | `/handbook/` |
|---|---|---|---|
| `https://app.example.invalid/map/` | `/map/handbook/` | `/handbook/` | `/handbook/` |
| `https://pages.example.invalid/`(export 폴더가 사이트 루트) | `/handbook/` | `/handbook/` | `/handbook/` |
| `https://pages.example.invalid/team/board/`(주소 앞에 프로젝트 경로가 붙는 호스팅) | `/team/board/handbook/` | `/team/handbook/` | `/handbook/`(사이트 밖) |

- 주소 앞에 경로가 붙는 호스팅에서는 `/`로 시작하는 주소가 사이트 밖으로 나간다. `./`나 `../`로 적는다.
- 로컬 `serve`는 상황판 파일만 준다. `serve --static`은 export 폴더에 복사해 둔 파일도 주지만 폴더 주소를 `index.html`로 풀지 않는다. 그래서 둘 다 `/map/` 아래의 폴더 주소(`./handbook/`)는 403 이고 `/map/` 밖은 404 다. 링크 대상은 배포한 곳에서 확인한다.
- 보조 화면을 같은 사이트에 올릴 때는 `livemap export` 뒤에 배포 폴더로 복사한다. export 는 표시 파일(`.livemap-export`)이 있는 대상 폴더를 비우고 다시 쓰므로 먼저 넣어 둔 파일은 지워진다.

## CI

CI·문서는 엔진을 npm 스크립트로 부른다. 워크플로 `run:`에는 `node_modules/.bin`이 PATH에 없고, `npx livemap`은 CI에서 `--yes`를 가정해 로컬 설치가 없으면 레지스트리의 다른 패키지를 받을 수 있다. 직접 부를 때는 `npx --no livemap …`을 쓴다.

```yaml
  map:
    name: 상황판 검사 (정합·화면 예산)
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v5
        with: { fetch-depth: 0 }          # 14일 로그·배포 sha 대비에 이력이 필요하다
      - uses: actions/setup-node@v5
        with: { node-version: 22, cache: npm, cache-dependency-path: package-lock.json }
      - run: npm ci --no-audit --no-fund
      - run: npx playwright install --with-deps chromium
      - run: npm run map:check
      - run: npm run map:budget
      - uses: actions/upload-artifact@v4
        if: always()
        with: { name: map-overview, path: map/.out/overview-1440.png, if-no-files-found: ignore }
```

이미지·사이트 빌드 잡에서는 빌드 직전에 생성물과 export 폴더를 만든다. 이때 매니페스트 태그는 아직 이전 배포를 가리키므로, 지금 커밋이 곧 배포본임을 알려준다.

```yaml
      - run: npm ci --no-audit --no-fund
      - run: npm run map
        env: { MAP_ASSUME_DEPLOYED_SHA: ${{ github.sha }} }
      - run: npm run map:export
```

Dockerfile에는 `COPY map/.out/site/ ./map/site/` 한 줄. 생성기·어댑터·검사는 이미지에 넣지 않는다.

## 배포 뒤 검증

상태 코드 200은 렌더를 증명하지 않는다. 배포한 `/map/`을 Chromium으로 열어 다음을 본다.

| 확인 | 기대 |
|---|---|
| 셸 | 상단 바(`.top`)와 내비 링크가 보인다. 엔진 메뉴 6개와 설정한 바깥 링크다 |
| 스타일 적용 | `body` 계산 배경색이 어두운 테마 `rgb(5, 7, 10)`, 밝은 테마 `rgb(242, 244, 247)`이다(2.5.0부터 기본은 OS 설정을 따르므로 `?theme=dark`를 붙여 열면 앞의 값이다). 투명이면 `map.css`가 막혔거나 경로가 틀렸다 |
| 패널 | `.panel` 8개 |
| 콘솔 | 오류 0, CSP 위반(`securitypolicyviolation`) 0 |
| 서체 | `fonts/PretendardVariable.woff2` 응답 200 |
| 자료 | `data/overview.json` 응답 200, `cache-control: no-store` |

상황판은 보통 인증 게이트 뒤에 있어 검증 스크립트가 로그인 화면에 막힌다. 게이트를 우회하는 설정을 서버에 더하지 말고, 서버 자체에 바로 붙는 경로를 쓴다.

- 게이트 앞단을 거치지 않는 포트포워드(클러스터면 서비스·파드로, 단독 서버면 SSH 터널)로 앱 서버 포트를 로컬에 연다.
- 앱 서버가 Host 헤더로 경로나 CSP를 나누면 공개 도메인 Host가 필요하다. Chromium은 `extraHTTPHeaders`의 Host를 거부하므로, 브라우저는 공개 주소를 열게 두고 `page.route('**/*', …)`로 요청을 로컬 포트로 바꿔 태우거나 Host를 공개 도메인으로 바꿔 주는 loopback 프록시를 둔다.
- 이렇게 확인한 것은 서버와 export 폴더다. 게이트 설정 자체(로그인 뒤 `/map/` 접근)는 사람이 브라우저로 한 번 연다.
