# livemap

Project status board engine. It scans a repository (routes, API handlers, migrations, tests, task docs, git history, deploy manifests) into a graph and serves a one-screen board of journeys, screens, APIs, tests and work in progress. No runtime dependencies, Node 22.

저장소를 스캔해 "어디까지 실제로 동작하나, 지금 무엇을 하나, 무엇이 바뀌었나"를 한 화면에 보여주는 상황판 엔진이다. 프로젝트 코드를 실행하지 않고 파일과 git만 읽는다.

## 설치

```bash
npm i -D -E @pghoya2956/livemap
npm i -D -E @playwright/test@1.63.0   # 화면 예산 검사를 쓸 때만
npx --no livemap init                 # map/ 초안·.gitignore·npm 스크립트·커밋 전 훅
```

`init`이 만드는 것: `map/config.json`, `map/semantic/journeys.json`, `map/README.md`, `map/captures/README.md`, `.gitignore`의 `map/.out/`, npm 스크립트 `map`·`map:check`·`map:serve`·`map:export`·`test:report`(Playwright가 있으면 `map:budget`), 커밋 전 훅 `.githooks/pre-commit`과 `git config core.hooksPath .githooks`(1.2.0, 아래 「커밋 전 훅」). 다시 실행하면 아무것도 바꾸지 않는다.

## 명령

| 명령 | 하는 일 |
|---|---|
| `livemap build [--out map/.out]` | 스캔 → `graph.json`·`data.json`·`overview.json` |
| `livemap check [--json] [--strict]` | 정합 검사. 오류가 있으면 exit 1. `--json`은 stdout에 이슈 JSON만, `--strict`는 `tasks.*`·`judgment.*` 경고도 오류로 센다([docs/issue-codes.md](docs/issue-codes.md)) |
| `livemap check --staged` | 커밋 전 훅용. 스테이징한 것으로 고칠 수 있는 문제만 오류로 센다 — 작업 문서·판정 파일의 `tasks.*`·`judgment.*`와, 구조 선언·설정·스킬 사본을 스테이징했을 때 그 선언에서 고칠 수 있는 `architecture.*` |
| `livemap serve [--port 4180]` | `http://127.0.0.1:4180/map/`, 요청마다 재빌드(5초 캐시) |
| `livemap serve --static <dir>` | export 폴더를 재빌드 없이 같은 배치로 |
| `livemap export <dir>` | 화면·서체·캡처·생성물을 `/map/` 배치 그대로 한 폴더에 |
| `livemap test-report` | 단위 검사를 JUnit과 결과 JSON으로(`config.tests`) |
| `livemap test-report --import <파일> [--sha <커밋>]` | livemap 리포터·Playwright JSON·JUnit 출력을 결과 JSON에 넣는다([docs/test-results.md](docs/test-results.md)) |
| `livemap --version` | 버전 |
| 화면 예산 | `npx --no playwright test --config node_modules/@pghoya2956/livemap/budget/playwright.config.mjs` |

명령은 프로젝트 루트에서 부른다. CI에서는 npm 스크립트나 `npx --no livemap`을 쓴다.

`npx`로 부를 때 엔진 옵션은 `--` 뒤에 둔다. `npx --no livemap --version`은 `--version`을 npx가 가져가 npm 버전을 출력한다. `npx --no livemap -- --version` 또는 `node_modules/.bin/livemap --version`을 쓴다.

## 로컬 엔진 끼워 보기

엔진 저장소에서 고친 판을 쓰는 프로젝트에서 확인할 때는 `npm install --no-save --install-links <엔진 저장소 경로>`를 쓴다. `package.json`·lockfile은 바뀌지 않고, `npm ci`가 끼운 판을 걷어낸다. `--install-links` 없이 폴더를 설치하면 심링크가 되어 화면 예산 설정이 `@playwright/test`를 엔진 저장소 쪽에서 찾다 실패한다.

## 설정

`map/config.json` 하나가 프로젝트별이다. 참조 어댑터는 React Router + Node BFF + SQL migration + Markdown 작업 문서 관례를 읽는다. 스택이 다르면 `map/adapters/<이름>.mjs`에 프로젝트 어댑터를 둔다.

```json
{
  "engine": 2,
  "project": { "name": "ReefDesk", "host": "https://reefdesk.example.invalid" },
  "adapters": ["router", "bff", "migrations", "tests", "wiki", "tasks", "roadmap", "git", "deploy", "testreport"],
  "router": { "app": "web/src/App.tsx", "pagesDir": "web/src/pages", "localDirs": ["web/src/pages"], "mockPattern": "/mock'", "livePattern": "lib/queries" },
  "bff": { "server": "app/server.mjs" },
  "migrations": { "dir": "db/migrations" },
  "tests": { "dir": "tests", "gatePattern": "ALLOW_DESTRUCTIVE", "report": "map/.out/junit.xml" },
  "git": { "branch": "main", "sinceDays": 14, "areas": [["web/", "화면"], ["app/", "서버"]], "runtimePaths": ["web", "app"] },
  "semantic": "map/semantic/journeys.json",
  "captures": { "site": "map/captures" },
  "floors": { "screen": 5, "api": 3 },
  "budget": { "viewport": [1440, 900], "maxPanels": 8, "maxRowsPerPanel": 6, "navItems": 6 }
}
```

화면→API 호출은 1.2.0부터 화면 코드의 `/api/` 문자열 리터럴로 관측하므로 hook 이름 대응표 `router.hookApi`는 폐기 예정이다.
1.x 동안은 설정에 있으면 계속 읽고, `livemap check`가 항목마다 지워도 되는지(`router.hookapi-redundant`) 리터럴로 안 잡히는지(`router.hookapi-only`) 알린다.
2.0.0에서 키를 지운다([docs/migrate.md](docs/migrate.md)).

## 위쪽 메뉴의 바깥 링크

상황판 위쪽 메뉴에 프로젝트의 링크를 3개까지 붙일 수 있다(2.4.0). 문서 사이트, 대시보드, 엔진 밖에서 만든 보조 화면으로 가는 입구다. 엔진 메뉴 여섯 뒤에 구분선을 두고 선다. `nav` 키가 없으면 위쪽 바와 생성물이 달라지지 않는다.

```json
{
  "nav": {
    "links": [
      { "label": "핸드북", "href": "./handbook/" },
      { "label": "문서", "href": "https://docs.example.invalid/" }
    ]
  },
  "budget": { "viewport": [1440, 900], "maxPanels": 8, "maxRowsPerPanel": 6, "navItems": 8 }
}
```

- `href`가 `http://`나 `https://`로 시작하면 새 탭으로 열고 라벨 뒤에 ↗를 붙인다. `./`, `../`, `/`로 시작하는 상대 주소는 같은 탭으로 열고, 상황판 페이지 주소를 기준으로 풀린다.
- 그 밖의 주소는 받지 않는다. 다른 scheme(`javascript:`, `data:`, `mailto:` 등), `//`로 시작하는 주소, 공백이나 제어 문자나 백슬래시가 든 주소, 계정 정보(호스트 앞의 `@`)가 든 주소가 그렇다. `#/more`, `./`, `./index.html`처럼 상황판 문서를 기준으로 자신을 가리키는 주소도 받지 않는다(엔진 화면은 엔진 메뉴가 연다). scheme 을 뺀 호스트(`docs.example.invalid/guide`)도 받지 않으니 바깥 주소는 `https://`부터 적는다.
- `label`은 전각 글자(한글, 한자, 가나)를 2칸, 그 밖을 1칸으로 세어 16칸까지다. 한글이면 8자, 영문이면 16자다. 보이는 글자가 하나는 있어야 하고 제어 문자나 영폭 문자는 둘 수 없다.
- 바깥 링크도 메뉴 항목으로 센다. 링크를 달면 `budget.navItems`를 6 + 링크 수로 올린다. 올리지 않으면 예산 검사가 실패하고, 그전에 `livemap check`가 `budget.nav-items-low`로 먼저 알린다.
- 잘못 적은 링크는 그리지 않고 `livemap check`가 `nav.link-invalid`나 `nav.links-too-many` 오류로 낸다([docs/issue-codes.md](docs/issue-codes.md) 「2.4.0 새 코드」). 항목의 다른 필드는 읽지 않는다.
- 위의 상한은 입력을 거르는 값이다. 링크가 위쪽 바에 실제로 들어가는지는 프로젝트 이름과 알약 수에 따라 달라서 예산 검사가 프로젝트마다 잰다([docs/view-budget.md](docs/view-budget.md) 「바깥 링크」).
- 보조 화면을 같은 사이트에 올리는 순서와 로컬 serve 에서 링크 대상이 열리지 않는 까닭은 [docs/hosting-and-csp.md](docs/hosting-and-csp.md) 「바깥 링크와 보조 화면」.

## 화면 테마

상황판은 어두운 테마와 밝은 테마를 함께 가진다(2.5.0). 어느 쪽으로 그릴지는 다음 순서로 정한다.

1. 주소 인자 `?theme=light`나 `?theme=dark`, `?theme=auto`. 다른 사이트에 iframe 으로 실을 때 그 사이트 테마에 맞춘다(예: `https://board.example.invalid/map/?theme=light`). 해시 앞에 둔다.
2. `map/config.json`의 `"theme": "light" | "dark" | "auto"`.
3. 둘 다 없으면 `auto`다. 브라우저와 OS 설정(`prefers-color-scheme`)을 따른다.

- 2.4.0까지는 늘 어두운 테마였다. 예전처럼 고정하려면 설정에 `"theme": "dark"`를 적는다.
- 모르는 값은 쓰지 않고 `auto`로 그린다. 설정 값이 틀리면 `livemap check`가 `config.theme-invalid` 경고를 낸다([docs/issue-codes.md](docs/issue-codes.md) 「2.5.0 새 코드」).
- 두 테마 모두 개요 글자 대비 4.5:1 이상, 글자 12px 이상이고 예산 검사가 둘 다 잰다([docs/view-budget.md](docs/view-budget.md)). 상태는 색과 모양(채운 원, 반원, 빈 원, 점선 원)으로 함께 구분한다.
- 2.5.1부터 화면 CSS 의 색은 모두 토큰(`light-dark(밝은, 어두운)`)에서 나오고, 개요 밖 화면(구조, 작업 등)의 읽는 글자도 두 테마에서 4.5:1 이상이다. 예외는 캡처 그림 위 글자뿐이다. 검사: `test/theme-colors.test.mjs`.

## 좁은 화면

개요는 1440×900 한 화면용 배치와 좁은 배치를 가진다(2.5.0). 폭이 761~1279px 이거나 높이가 860px 보다 낮으면 좁은 배치로 바뀐다. 다른 사이트의 iframe(예: 1040×732)과 노트북 창(1280×720)이 대상이다.

- 좁은 배치는 개요를 두 보기로 나눠 각각 스크롤 없이 한 화면에 둔다. 「현황」은 진척과 특보, 마일스톤, 기능 현황이다. 「기능 지도와 변경」은 기능 지도, 화면, 기능별 변경, 최근 변경이다. 전광판 아래 탭으로 바꾼다.
- 위쪽 바는 한 줄로 두고 프로젝트 설명 줄과 시계를 감춘다.
- 760px 이하는 2.4.0처럼 한 열로 세로 스크롤한다. 제품 축이 빈 개요(여러 저장소 상위)는 좁은 배치가 없어 2.4.0처럼 스크롤한다.

## 여러 저장소

상위 폴더 하나가 자식 저장소 여럿을 묶는 프로젝트(표식 파일 `.agent/repos.yaml`)에서는 상위 `map/config.json`에 `workspace` 키를 두면 상위 상황판 하나가 상위와 자식들의 작업·결정·최근 변경을 저장소 표시를 붙여 합치고, 저장소마다 빌드 상태·어긋남·상황판 링크를 더보기 「저장소」 탭에 보인다(2.2.0). 제품 화면·API·DB·여정은 합치지 않고 각 자식 상황판으로 링크한다. 자식 저장소는 읽기만 한다. 표식 파일이 있는 폴더에서 `livemap init`을 돌리면 워크스페이스 설정 틀을 쓴다. 설정·접두 규칙·저장소 절·`repos.*` 이슈는 [docs/workspace.md](docs/workspace.md).

## 커밋 전 훅

`livemap init`은 git 저장소 루트에서 `.githooks/pre-commit`(`npx --no livemap check --staged`)을 만들고 `git config core.hooksPath .githooks`를 둔다. 작업 폴더 문서나 `map/judgments/` 판정 파일을 스테이징한 커밋에서, 그 파일에 걸린 `tasks.*`·`judgment.*` 문제가 있으면 종료 코드 1로 커밋을 멈춘다. 출력에는 문제 코드, 근거 줄, 판정 초안이 나온다. 에이전트 세션이 원문을 규칙대로 고치거나 판정 파일을 써서 스테이징하고 다시 커밋한다. `--no-verify`로 넘기지 않는다.

- 대상 파일이 없는 커밋(코드만 바꾼 커밋)은 빌드하지 않고 통과한다.
- `core.hooksPath`는 git 설정이라 클론마다 `livemap init`을 한 번 돌린다.
- 이미 다른 `core.hooksPath`나 훅 관리자(husky·lefthook·pre-commit), `.git/hooks/pre-commit`이 있으면 덮지 않고 그 설정에 넣을 한 줄을 출력한다.
- 규칙과 판정 파일은 [docs/semantic-authoring.md](docs/semantic-authoring.md) 「작업 문서」.

## 문서

| 문서 | 내용 |
|---|---|
| [docs/adapter-contract.md](docs/adapter-contract.md) | 어댑터 시그니처·노드·엣지·프로젝트 어댑터 |
| [docs/semantic-authoring.md](docs/semantic-authoring.md) | 여정 파일·작업 문서·판정 파일 작성 |
| [docs/semantic-schema.md](docs/semantic-schema.md) | 시맨틱 레이어 모델, 읽기 상태, 생성물 필드 |
| [docs/issue-codes.md](docs/issue-codes.md) | check 이슈 코드·JSON 출력·커밋 전 훅 |
| [docs/test-results.md](docs/test-results.md) | 검사 결과 JSON·최신 판정·리포터·CI 배선 |
| [docs/hosting-and-csp.md](docs/hosting-and-csp.md) | export·정적 서빙·CSP·CI |
| [docs/view-budget.md](docs/view-budget.md) | 화면 예산 규칙 |
| [docs/workspace.md](docs/workspace.md) | 여러 저장소 워크스페이스: 설정·자식 설정 세 갈래·접두 규칙·저장소 절·저장소 어긋남 |
| [docs/migrate.md](docs/migrate.md) | major 이행 |

## 버전

semver. 프로젝트는 정확한 버전으로 고정한다(`-E`). `config.json` 키, 여정 형식, 어댑터 계약, 명령·종료 코드, 생성물 파일 이름, export 배치, 예산 설정 경로를 바꾸면 major다. 변경 기록은 [CHANGELOG.md](CHANGELOG.md).

## 라이선스

MIT. `site/fonts/`의 Pretendard Variable은 SIL Open Font License 1.1이다.
