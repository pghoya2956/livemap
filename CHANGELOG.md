# Changelog

버전마다 `## [X.Y.Z] - YYYY-MM-DD` 절을 둔다. 릴리스 워크플로가 태그 버전의 절이 있는지 확인한다.

## [2.5.0] - 2026-12-07

개요가 노트북 창(1280×720)과 다른 사이트의 iframe(1040×732)에서도 스크롤 없이 한 화면에 들어가고, 밝은 테마를 더한다. 화면 글자는 모두 12px 이상이 된다. 1440×900 배치는 2.4.0과 같다. 설명은 README 「화면 테마」, 「좁은 화면」, `docs/view-budget.md` 「좁은 배치와 테마」.

### 더함

- **밝은 테마**: 색 토큰마다 `light-dark(밝은 값, 어두운 값)`을 두고 `html`의 `data-theme`(light, dark, auto)이 `color-scheme`을 정한다. 하드코딩한 색(CSS 70여 곳과 SVG 속성)을 토큰으로 바꿨다. 어두운 값은 2.4.0과 같다. 밝은 값은 흰 패널과 바탕 위 글자 대비 4.5:1 이상으로 골랐다. 캡처 그림 위 글자와 배지는 테마와 관계없이 같은 색이다.
- **테마 고르기**: 주소 인자 `?theme=`가 앞서고, 다음이 설정 `theme`, 둘 다 없으면 `auto`(OS 설정)다. 화면은 자료를 받기 전에 주소 인자로 먼저 테마를 달아 깜박임을 줄인다(`ui/lib/theme.js`). 검사: `test/theme.test.mjs` 「화면 테마」.
- **설정 `theme`과 생성물 `theme`**: `map/config.json`의 `theme`이 light, dark, auto 가운데 하나면 `data.json`과 `overview.json` 최상위에 `theme`을 싣는다. 없거나 틀리면 키가 없다. 판정은 `src/lib/theme.mjs`. 검사: 「설정 theme」, 「산출」.
- **이슈 코드 `config.theme-invalid`**: warn, 처리 `config`, 대상 `{ kind: 'config', id: 'theme' }`. `--strict`에서도 경고다. 뜻은 `docs/issue-codes.md` 「2.5.0 새 코드」. 검사: 「check」.
- **좁은 배치**: 폭 761~1279px 이거나 높이 860px 미만이면 개요가 두 보기(「현황」 = 진척과 특보, 마일스톤, 기능 현황 / 「기능 지도와 변경」 = 기능 지도, 화면, 기능별 변경, 최근 변경)로 나뉘고 각 보기가 스크롤 없이 한 화면이다. 전광판 아래 탭(`.ovtabs`)으로 바꾼다. 위쪽 바는 한 줄로 두고 설명 줄과 시계를 감춘다. 패널마다 자리 감싸개 `.slot[data-slot]`(display: contents)을 두어 CSS 격자 칸 이름으로 배치를 바꾼다. 1440 배치에서는 감싸개가 상자를 만들지 않는다.
- **예산 검사**: Playwright `projects` 여섯(뷰포트 셋 × 테마 둘)으로 돈다. 새 절 셋: 첫 화면 네 패널(진척, 마일스톤, 특보, 기능 현황), 글자 12px 이상, 글자 대비 4.5:1 이상. 좁은 배치에서는 스크롤 0, 글자, 숨은 스크롤을 두 보기 모두 잰다. 바탕 검사는 테마마다 `--bg`를 본다. 화면 이동, 바깥 링크, 로드맵, 캡처, 구조 절은 기준 프로젝트(예산 뷰포트, 어두운 테마)에서만 돈다. 기준 프로젝트 스크린샷 이름은 `overview-1440.png` 그대로이고 나머지는 `overview-<폭>x<높이>-<테마>.png`다.
- **클릭 대상 표**: 「개요 보기 탭(좁은 배치)」 행(optional). 클릭 경로 크롤은 1440×900 이라 탭이 숨어 건너뛴다.

### 고침

- 12px 보다 작던 글자(10~11.5px, 110곳)를 12px 로 올렸다. 하위 화면도 같다.

### 값이 바뀌는 것

- 설정 변경 없이 돈다. `engine`은 그대로 `2`다. `theme` 키가 없으면 세 생성물과 `check` 출력이 2.4.0과 같다.
- **기본 테마가 OS 설정을 따른다.** 2.4.0까지는 늘 어두웠다. OS가 밝은 모드인 사람에게는 밝은 테마로 보인다. 예전처럼 고정하려면 설정에 `"theme": "dark"`를 적거나 주소에 `?theme=dark`를 붙인다.
- 예산 검사가 여섯 배로 돈다. 프로젝트가 `budget.viewport`를 바꿨으면 그 값이 기준 프로젝트다. 2.4.0까지는 설정 값과 관계없이 1440×900 으로 쟀다.
- 글자가 커져 목록 패널에 들어가는 행 수가 1440×900 에서 줄 수 있다(행 수는 패널 높이로 정한다).
- 좁은 뷰포트(761~1279px)에서 개요가 세로 스크롤 대신 탭 두 보기가 된다. 제품 축이 빈 개요는 2.4.0과 같다.
- 브라우저 하한: CSS `light-dark()`(Chrome 123, Safari 17.5, Firefox 120 이상). 그보다 낡은 브라우저에서는 색 토큰이 풀리지 않는다.

## [2.4.0] - 2026-11-26

상황판 위쪽 메뉴에 프로젝트가 설정으로 링크를 3개까지 붙인다. 문서 사이트, 대시보드, 엔진 밖에서 만든 보조 화면으로 가는 입구다. `nav` 키가 없는 프로젝트의 `graph.json`, `data.json`, `overview.json`과 개요, 위쪽 바는 2.3.1과 같다. 설명은 README 「위쪽 메뉴의 바깥 링크」, `docs/view-budget.md` 「바깥 링크」, `docs/hosting-and-csp.md` 「바깥 링크와 보조 화면」.

### 더함

- **설정 `nav.links`**: 항목은 `label`과 `href` 둘이다. `href`가 `http://`나 `https://`로 시작하면 새 탭(`rel="noopener noreferrer"`, 라벨 뒤 ↗), `./`나 `../`나 `/`로 시작하는 상대 주소면 같은 탭이다. 다른 scheme, `//`로 시작하는 주소, 공백이나 제어 문자나 백슬래시가 든 주소, 계정 정보(호스트 앞의 `@`)가 든 주소, 상황판 문서 기준으로 자신을 가리키는 주소는 받지 않는다. `label`은 전각 2칸, 그 밖 1칸으로 세어 16칸까지이고 보이는 글자가 있어야 한다. 통과한 링크 가운데 앞의 셋을 그린다. 검사: `test/nav-links.test.mjs` 「바깥 링크 주소 판정」 셋, 「바깥 링크 라벨」 둘, 「바깥 링크 목록」 넷.
- **생성물 `navLinks`**: 통과한 링크가 1개 이상이면 `data.json`과 `overview.json` 최상위에 `{ label, href }`(바깥 주소는 `external: true`) 목록을 싣는다. 판정은 `src/lib/nav-links.mjs` 한 곳에서 하고 화면과 크롤러는 `external`만 읽는다. 설정의 `nav` 원본과 거부된 링크는 싣지 않는다. 형식은 `ui/index.d.ts`의 `NavLink`. 검사: 「바깥 링크 산출」 둘.
- **이슈 코드 둘**: `nav.link-invalid`(거부된 링크와 꼴이 틀린 `nav`), `nav.links-too-many`(통과한 링크 3개 초과). 둘 다 error, 처리 `config`, 대상은 설정 키(`nav`, `nav.links`, `nav.links.<순번>`)다. 꼴이 틀린 값에도 빌드는 던지지 않는다. 커밋 전 훅은 세지 않는다. 뜻은 `docs/issue-codes.md` 「2.4.0 새 코드」. 검사: 「바깥 링크 검사」 둘, 「바깥 링크와 커밋 전 훅」.
- **`budget.nav-items-low` 문턱**: 엔진 내비 수에 그리는 바깥 링크 수를 더한다. 링크가 있으면 문구가 「엔진 내비 수 6 + 바깥 링크 n」의 합을 말하고, 없으면 2.3.1과 글자까지 같다. 검사: `test/nav-budget.test.mjs` 「바깥 링크(2.4.0)」.
- **화면**: `TopBar`가 `navLinks`를 받아 엔진 메뉴 뒤에 구분선과 `a.ext`로 그린다. 링크가 있을 때만 `header.top`에 `has-ext`가 붙는다. 그 아래에서 메뉴는 줄지 않고 한 줄을 지키며 모자란 폭은 프로젝트 이름이 말줄임으로 받는다(이름 칸은 로고 폭 아래로 줄지 않는다). 1279px 이하에서는 메뉴 항목이 통째로 다음 줄로 넘어간다. 760px 이하에서도 링크가 있는 화면은 가로 스크롤 대신 줄을 바꿔 가려지는 링크가 없게 한다(링크 없는 화면은 그 폭에서 지금처럼 가로 스크롤이다).
- **예산 검사 바깥 링크 절**(`-g 바깥`): `overview.json`에 `navLinks`가 있을 때만 잰다. 화면의 바깥 링크 주소가 자료와 같고, 메뉴 글자가 꺾이지 않고 한 줄이며, 프로젝트 이름이 잘리지 않고, 메뉴와 알약 사이에 간격 말고 40px 이상이 남아야 한다. 화면의 시각을 자료를 만든 때로 고정해 신선도 알약이 가장 좁을 때(「LIVE」)로 재므로 묵은 정적 export 를 재도 판정이 같다. 40px 는 그 알약이 배포 뒤 33px 까지 넓어지는 것을 덮는 여유다.
- **검사 배선**: 클릭 대상 표의 「상단 바 내비」 네 행 선택자를 `.nav a:not(.ext)`로 좁히고 「상단 바 바깥 링크」 네 행을 더했다. 크롤러 기대 키 `linksFrom`이 화면의 `a.ext` 전부를 자료와 순서대로 대조한다(주소, 새 탭과 `rel`, 글자, `aria-current` 없음). 자료와 화면에 모두 없으면 건너뛰고 한쪽에만 있으면 실패다. 스모크에 단계 다섯(링크 셋을 단 mini 사본, 예산, 클릭 경로, 20시간 묵은 정적 자료의 예산 절, 긴 이름과 알약을 합성한 좁은 위쪽 바에서 메뉴 한 줄). 검사: `test/route-crawl.test.mjs` 「바깥 링크 linksFrom 판정」, 「바깥 링크 표 행」, 「바깥 링크 행 판정」.

### 고침

- 문서와 화면 문구에 남아 있던 옛 내비 수를 바로잡았다. README 설정 예의 `"engine": 1`과 `"navItems": 5`(그대로 쓰면 엔진이 멈춘다), `docs/view-budget.md` 규칙 표의 「≤ 5」, `docs/hosting-and-csp.md` 「배포 뒤 검증」의 「내비 링크 5개」, 더보기 「이 상황판」 탭의 「상단 내비 5개」, `ui/index.d.ts`와 예산 검사의 머리 주석.
- `scripts/leak-scan.sh`의 작업 트리와 팩 검사가 바이너리(서체)를 건너뛴다(`-I`). 바이너리는 누출 검사 대상이 아니고, 대안식이 큰 바이너리를 훑는 비용을 없앤다.

### 값이 바뀌는 것

- 설정 변경 없이 돈다. `engine`은 그대로 `2`다. `nav` 키가 없거나 `links`가 비면 세 생성물과 `check` 출력이 2.3.1과 같다. 링크가 전부 거부되면 생성물은 같고 `check`에 오류가 더해진다.
- 엔진이 최상위 `nav` 키를 읽기 시작한다. 그 키를 다른 뜻으로 쓰던 설정은 `nav.link-invalid`가 나므로 키 이름을 바꾼다.
- 새 경로는 `data.json`과 `overview.json`의 `navLinks` 하나이고 통과한 링크가 있을 때만 생긴다.
- `nav.links`를 잘못 적으면 `livemap check`가 exit 1이다(`nav.link-invalid`, `nav.links-too-many`). 워크스페이스 상위에서는 자식이 잘못 적은 링크가 저장소 탭의 그 자식 오류 수에 더해지고 상위 `check`는 그대로다.
- 링크를 달면 `budget.navItems`를 6 + 링크 수로 올려야 예산 검사가 통과한다. `.nav a` 수가 6으로 고정되지 않으므로, 엔진 메뉴만 고르던 프로젝트 쪽 선택자는 `.nav a:not(.ext)`로 바꾼다.
- 링크를 단 프로젝트는 예산 검사에 바깥 링크 절이 하나 더 돈다. 링크가 없는 프로젝트에서는 skip이다.
- 더보기 「이 상황판」 탭의 안내 문구 한 줄이 모든 프로젝트에서 바뀐다(「상단 내비 5개」가 「상단 내비는 엔진 메뉴 6개에 프로젝트가 붙인 바깥 링크 3개까지」로).
- 삭제와 이름 변경은 없다.

## [2.3.1] - 2026-10-02

커밋 제목 정리가 구두점·조사가 붙은 식별자 낱말을 지우고, 2.3.0 되돌림(저장소 6개에서 분포 막대 5개)을 스모크 단계로 고정한다. 설정 변경은 없다.

### 고침

- **커밋 제목 정리 `subjectPlain`이 개요 식별자 규칙(`dropIdents`)을 쓴다.** 2.3.0까지는 낱말을 `^16진수$`·경로 접두·확장자 끝으로만 걸러 「26a3f40,」·「1dc3636.」·「icons.tsx를」·「(943626062616)으로」처럼 구두점·조사가 붙은 식별자가 최근 변경 제목에 남았다. 이제 공백 낱말마다 `OVERVIEW_IDENT`에 걸리면 통째로 지운다. 검사: `test/text.test.mjs` 「subjectPlain: 구두점·조사가 붙은 식별자 낱말도 지운다」.

### 더함

- 스모크(`scripts/smoke.sh`) 단계 「빈 제품 축: 저장소 7개 합성본 분포 막대」. 워크스페이스 export의 `overview.json`에 저장소 7개 합성 자료를 넣어 정적으로 띄우고 1440×900에서 진행 작업 분포 막대 수가 저장소 표 행 수와 같고(「외 n」도 같은 값) 세로 넘침이 없는지 본다.

### 값이 바뀌는 것

- 커밋 제목에 구두점·조사가 붙은 식별자가 있던 프로젝트는 `overview.json`·`data.json`의 변경 제목(`subject`)에서 그 낱말이 빠진다. 그 밖의 산출은 2.3.0과 같다.

## [2.3.0] - 2026-10-02

제품 축(여정·단계·화면·API·DB 함수)이 하나도 없는 프로젝트에서 개요가 빈 제품 패널 대신 저장소·작업 패널을 그린다. 여러 저장소 워크스페이스의 상위 폴더와 여정을 아직 쓰지 않은 단일 저장소가 대상이다. 제품 축이 있는 프로젝트의 `overview.json`·`data.json`·`graph.json`과 개요 화면은 2.2.0과 같다. 설명은 `docs/workspace.md` 「개요 수치의 뜻」과 `docs/view-budget.md` 「개요 조각」.

### 더함

- **개요 `productEmpty`를 모든 빌드에서 계산한다.** 여정·단계·화면·API·DB 함수가 모두 0이면 `overview.json`에 `productEmpty: true`를 싣고, 아니면 키를 싣지 않는다. 2.2.0은 워크스페이스 상위에서만 계산했고 여정 수를 보지 않았다. 전광판은 이 값으로 제품 축 항목을 빼고, 개요는 자리 배치를 가른다. 검사: `test/overview-slice.test.mjs` 「빈 축 SC-4 productEmpty」.
- **개요 `work` 조각**: `productEmpty`일 때만 싣는다. `work.tasks`는 진행 작업 전부(날짜 내림차순, 같으면 최근 커밋 수, 그다음 자료 순), `work.ledger`는 장부 진행 행 최대 20(작업·소유자·메모·작업 이름), `work.decisions`는 제안 먼저 확정 다음 최대 20이다. 장부 메모는 완료 기준 칸이 120자를 넘으면 끝 120자 안의 첫 문장 끝 다음부터 남기고 앞에 「…」을 붙인다. 장부 행의 작업은 첫 칸의 작업 링크를 먼저, 없으면 완료 기준 칸의 링크에서 찾는다. 워크스페이스면 행마다 저장소 이름(`repo`, 상위는 프로젝트 이름)을 단다. 형식은 `ui/index.d.ts`의 `OverviewWork`. 검사: 「빈 축 SC-4」.
- **워크스페이스 최근 변경 행의 저장소 이름**: `overview.json`의 `changes[].repo`와 최근 변경 행 메타 「n분 전 · <저장소>」. 워크스페이스가 아니면 키가 없다. 검사: 「빈 축 SC-4 워크스페이스」.
- **개요 자유 글자 정리 `dropIdents`와 `OVERVIEW_IDENT`**(`src/derive.mjs`): 개요에 새로 들어오는 작업 제목·장부 칸·결정 제목을 마크다운 링크를 글자로 바꾼 뒤 공백 낱말마다 개요 식별자 정규식에 대 보고, 걸린 낱말을 통째로 지운다. 「26a3f40,」·「icons.tsx를」처럼 구두점·조사가 붙은 식별자도 지운다. 커밋 제목 정리(`subjectPlain`)는 바꾸지 않았다. 검사: 「빈 축 SC-5」(엔진 정규식이 예산 검사의 `IDENT`와 같은 패턴인지도 본다).
- **저장소·작업 패널 여섯**(`ui/components/workPanels.jsx`): 저장소 표, 진행 작업 분포, 진행 중인 작업(워크스페이스면 저장소 칩 제자리 필터), 저장소별 변경, 장부, 결정. 제품 축이 비면 개요 자리 여섯을 이 패널로 바꾸고, 로드맵이나 마일스톤이 있으면 첫 자리를 마일스톤·로드맵 패널로 두고 진행 작업 분포를 뺀다. 자리 배치는 순수 함수 `overviewSlots`(`ui/lib/repos.js`)가 정하고, 격자에는 수식 클래스 `grid work`가 붙어 그 아래에서만 트랙 비율이 바뀐다. 단일 저장소는 저장소 표가 프로젝트 한 행과 안내 「여정 파일에 적으면 기능 패널로 돌아갑니다」, 진행 작업 분포가 단계 막대, 저장소별 변경이 14일 사람 커밋 날짜 추이다. 검사: `test/ui-pure.test.mjs` 「빈 축 SC-3」.
- **검사 배선**: 예산 검사 「제품 축이 비면 저장소 패널」(`productEmpty`가 없으면 skip), 클릭 대상 표 다섯 행(저장소 표 행·진행 중인 작업 칩·진행 중인 작업 행·장부 행·결정 행)과 「패널 머리 외 n」의 새 주소 셋(`#/more/repos`·`#/tasks`·`#/more/decisions`), 크롤러 기대 키 `filtersRowsByRepo`(건수가 1 이상인 첫 저장소 칩을 누르고 보이는 행이 모두 그 저장소인지 본다)와 `when` 사실 `productEmpty`. 검사: `test/route-crawl.test.mjs` 「빈 축 SC-6」.
- 스모크(`scripts/smoke.sh`)에 빈 단일 저장소 픽스처(`test/fixtures/empty-product/`) 단계 다섯(설치, 예산, 클릭 경로, 패널 순서와 여정 안내, 로드맵을 더한 복사본의 패널 순서).

### 값이 바뀌는 것

- 설정 변경 없이 돈다. `engine`은 그대로 `2`다. 새 필드(`work`, `changes[].repo`)는 제품 축이 비었거나 워크스페이스일 때만 생긴다.
- 워크스페이스 상위에 제품 축이 있으면 `productEmpty: false`를 더 이상 싣지 않는다(참일 때만 싣는다). 화면은 참 여부만 읽는다. 형식도 `productEmpty?: true`로 좁혔다.
- 여정은 있고 단계가 0인 워크스페이스 상위는 2.2.0에서 `productEmpty: true`였지만 이제 거짓이다. 전광판의 제품 축 항목이 다시 보이고 개요는 2.2.0 배치다.
- 여정을 아직 쓰지 않은 단일 저장소 프로젝트(화면·API·DB 함수도 0)는 전광판에서 제품 축 항목이 빠지고 개요가 저장소·작업 패널로 바뀐다. 여정 파일에 적으면 기능 패널로 돌아간다.
- 제품 축이 빈 개요에는 기능 지도가 없어 기능 지도 빈 상태의 저장소 탭 링크(`a.mapempty-repos`)가 사라진다. 저장소 표 행이 같은 `#/more/repos`로 간다.
- 삭제와 이름 변경은 없다.

## [2.2.0] - 2026-10-01

상위 폴더 하나가 자식 저장소 여럿을 묶는 프로젝트에서, 상위 상황판 하나가 상위와 자식들의 작업·결정·최근 변경과 저장소 상태를 저장소 표시를 붙여 한 그래프로 합친다. 제품 화면·API·DB·여정은 합치지 않고 각 자식 상황판으로 링크한다. 자식 저장소는 읽기만 한다. 설정에 `workspace` 키가 없는 프로젝트의 산출은 2.1.2와 같다. 설명은 `docs/workspace.md`.

### 더함

- **설정 키 `workspace`.** 상위 `map/config.json`의 `workspace.repos`가 표식 파일(`.agent/repos.yaml`)을 가리키고, `workspace.children.<path>`에 자식 상황판 주소(`board`)와 자식 설정이 없을 때의 대체 설정(`config`)을 적는다. 표식 파일이 있어도 키가 없으면 한 루트 빌드다. 검사: `test/workspace.test.mjs` 「workspace 키가 없으면」.
- **표식 읽개와 저장소 어긋남 판정**(`src/lib/repos-marker.mjs`): 표식 파일을 관리하는 하네스 스킬의 점검 스크립트와 같은 고정 문법을 JS로 읽고(런타임 의존성 0 유지), R1 목록에만 있음·R2 디스크에만 있음·R3 상위 색인에 있음·R4 원격 불일치를 같은 기준으로 판정한다. git은 호출마다 5초 제한이고, git을 못 돌린 경우와 git이 실패한 경우를 갈라 R4를 건너뛰거나 낸다. 상위가 연결된 워크트리면 판정을 건너뛴다. 검사: `test/workspace.test.mjs` 「표식 읽개」·「어긋남 판정」.
- **워크스페이스 단계**(`src/workspace.mjs`): 어댑터 루프 뒤·연결 단계 앞에서 자식마다 자기 루트와 자기 설정으로 한 루트 빌드를 하고, `task`·`decision`·`commit`·`ledger` 넷만 `<path>:` 접두를 붙여 합친다. 번호 정의의 `definers`·`definedAt[].task`에도 같은 접두를 붙이고, 두 끝이 모두 온 `defines` 엣지만 옮긴다. 자식 이슈·배지·`deploy`·제품 축 노드는 합치지 않는다. 자식 설정은 자식 `map/config.json` → 자동 설정 위에 대체 설정 병합(`git`·`tasks`·`wiki`는 안쪽 키 단위) → 자동 설정 순으로 고르고, 자식 엔진 major가 다르면 자동 설정으로 대신 돈다. 검사: SC-2·SC-3, 「자식 설정 세 갈래」.
- **저장소 절**: `data.json`의 `repos`(상위가 첫 행, 빌드 상태·설정 출처·엔진 설치판과 사용판·상황판 주소·14일 커밋·작업 상태별 수·자식 오류·경고 수·어긋남)와 `overview.json`의 `repos`(이름·역할·빌드·커밋·진행 작업·동작 단계·어긋남만)·`productEmpty`·`signals.reposDrift`. 워크스페이스일 때만 작업·결정·커밋·장부 뷰 행에 `repo`(상위 `.`)가 붙는다. 어댑터 목록에는 자식마다 `repo:<path>`(ok 또는 partial)가 생긴다. 검사: SC-1, `test/overview-slice.test.mjs` 「워크스페이스 개요」·「워크스페이스 뷰 행」.
- **이슈 코드 여덟**: `repos.listed-only`·`repos.disk-only`·`repos.parent-index`·`repos.remote-mismatch`·`repos.child-build-failed`·`repos.child-engine-mismatch`(경고)와 `repos.marker-missing`·`repos.marker-unreadable`(오류). 처리 값은 계약 값만 쓰고 할 일은 문구에 적는다. `repos.`는 `--strict`에서도 오류로 오르지 않는다. 검사: SC-5, 「repos.* 여덟 코드」.
- **화면**: 더보기 「저장소」 탭(`#/more/repos`, 행 `data-repo`), 작업 화면의 저장소 필터 칩(`data-repo-filter`)과 행 태그, 변화 탭 커밋 태그, 개요 전광판의 저장소 항목, 특보 「저장소 어긋남 n」, 여정이 없는 상위의 기능 지도 빈 상태 문구와 저장소 탭 링크. 내비는 여섯 그대로이고, 워크스페이스가 아니면 새 표면이 하나도 보이지 않는다. 자식 경로(계획·판정 파일)는 `<repo>/`를 붙여 보인다. 검사: `test/ui-pure.test.mjs` 「저장소 화면 순수 함수」, 스모크 `워크스페이스:` 단계.
- **`livemap init` 워크스페이스 틀**: 현재 폴더에 `.agent/repos.yaml`이 있으면 `templates/config.workspace.json`(키 `workspace`·`tasks`·`wiki`·`git`·`budget`, `floors` 없음)을 쓰고 여정·구조 틀은 만들지 않는다. 검사: 「init: 표식 파일이 있는 폴더는」.
- 스모크(`scripts/smoke.sh`)에 워크스페이스 픽스처 단계 다섯(설치, 요약 줄, 예산, 클릭 경로, 저장소 탭 상황판 링크).

### 고침

- **클릭 대상 표의 작업 라우트가 작업 이름을 인코딩하지 않았다.** `#/tasks/<task>` 행의 개체가 `tasks[].name` 그대로라, 화면 링크(`encodeURIComponent`)와 이름에 `:`·`/`가 든 작업에서 주소가 갈려 크롤러가 따라간 링크마다 자료에 없는 개체로 판정하고 크롤 전체가 실패했다. 이제 `tasks[].name (encodeURIComponent)`로 편다. 지금까지는 작업 이름에 그런 글자가 없어 드러나지 않았다.
- **여정이 0건인 프로젝트에서 예산 검사가 반드시 실패했다.** 「기능 지도 선택 → a.open → 단계 상세」가 `.jrow`를 바로 눌러 30초 뒤 시간 초과로 떨어졌다. 이제 `.jrow`가 0개면 skip한다. 여정이 있는 프로젝트의 검사는 그대로다.
- **클릭 경로 크롤러가 여정·로드맵이 없는 자료를 실패로 셌다.** 표의 `when`을 개요 행에서만 보던 것을 라우트 행에도 적용해, 조건이 거짓인 패턴은 개체를 펴서 방문하지 않고 개체가 없어도 실패로 세지 않는다. 여정에 기대는 개요 행·라우트에 `journeys >= 1`, 로드맵에 기대는 행에 `roadmapItems >= 1`, 화면 상세 라우트에 `screens >= 1`을 달았고, 여정이 0건이면 클릭 예산과 키보드 경로 1·2단계를 건너뛴다. 여정·로드맵이 있는 프로젝트의 판정은 그대로다(`docs/view-budget.md` 「여정 0건과 워크스페이스」).

### 값이 바뀌는 것

- 설정 변경 없이 돈다. `engine`은 그대로 `2`다. 새 필드(`repos`, 뷰 행 `repo`, 개요 `repos`·`productEmpty`·`signals.reposDrift`)와 새 이슈 코드(`repos.*`)는 `workspace` 키가 있을 때만 생긴다.
- `buildGraph(root, { semantic, workspace = true, config })`: `workspace: false`면 워크스페이스 단계를 건너뛰고, `config`를 주면 설정 파일 대신 그 객체를 쓴다. `check --staged`와 `affected`는 `workspace: false`로 빌드해 자식을 빌드하지 않는다(SC-11).
- 워크스페이스 상위에서는 전광판 「14일 변경」, 활동 막대, 진행 작업·장부 목록, 「확정 결정」이 저장소 전체 합이 된다. 상위에 여정·화면·API·DB 함수가 없으면 전광판의 제품 축 항목(0/0)을 빼고 저장소 항목으로 대신한다.
- `Chip` 컴포넌트가 나머지 속성(`data-*` 등)을 칩 요소에 그대로 붙인다.
- 삭제와 이름 변경은 없다.

## [2.1.2] - 2026-09-21

### 고침

- **커밋 전 훅의 끝 줄이 구조 문제를 막고도 작업 문서 얘기만 했다.** `check --staged`는 2.1.0부터 갈래 둘을 막는데(작업 문서·판정 파일의 `tasks.*`·`judgment.*`, 선언이 스테이징됐을 때 그 선언에서 고칠 수 있는 `architecture.*`), 끝 줄은 늘 "스테이징된 작업 문서·판정 파일의 tasks.*·judgment.* 문제"라고 말하고 `map/judgments/<작업 폴더>.json`에 판정을 적으라고 안내했다. 층 위반으로 커밋이 막힌 사람에게 그 자리에 없는 처리를 가리킨 것이다. 이제 끝 줄은 실제로 센 문제의 종류를 따라, 구조 문제면 `map/architecture/`의 선언과 `map/config.json`을, 작업 문서 문제면 원문과 판정 파일을, 둘 다면 둘 다 가리킨다. 같은 어긋남을 `livemap init`이 쓰는 훅 주석, `--help`, `README.md`, `docs/issue-codes.md`에서도 고쳤다. 검사: `test/staged-hook.test.mjs` SC-13d.

## [2.1.1] - 2026-09-21

### 고침

- **`check --staged`가 선언으로 못 고치는 `architecture.*`까지 오류로 세어 커밋을 막았다.** 2.1.0은 선언 폴더·스킬 사본·`map/config.json`이 스테이징되면 `architecture.` 문제를 종류와 무관하게 전부 오류로 올렸다. Graphify가 SQL 정의 자리를 놓쳐 나는 `architecture.bridge-unmatched`는 선언으로 고칠 수 없는데도 커밋을 막았다(실제 migration에 `CREATE TABLE`이 있는 테이블 7건이 막힌 사례). 이제 훅은 처리(`resolutions`)에 `source`가 있는 코드, 곧 스테이징된 선언·설정·사본에서 고칠 수 있는 문제만 오류로 센다. `bridge-unmatched`·`table-unreached`·`graph-missing`·`graph-schema`·`out-too-long`은 `check`의 경고(`--strict`는 오류)로 그대로 남고 훅은 막지 않는다. `layer-violation`·`module-unassigned`·`skill-stale` 같은 선언 문제는 전과 같이 막는다. 검사: `test/staged-hook.test.mjs` SC-13b·SC-13c.

## [2.1.0] - 2026-09-20

저장소가 무엇으로 되어 있는지를 사람이 선언하고, 엔진이 실제 코드와 대조해 어긋난 자리를 짚는다. 「구조」 화면과 에이전트용 한 장이 함께 나온다.

### 추가

- **Graphify 참조 어댑터**(`src/adapters/graphify.mjs`): [Graphify](https://pypi.org/project/graphifyy/)가 낸 `graphify-out/graph.json`을 읽어 파일·심볼·SQL 객체를 노드로, import·호출·읽기·상속을 엣지로 들인다. 설정 `architecture.graph`가 경로를 정하고 기본값은 `graphify-out/graph.json`이다. Graphify의 relation 열둘을 엔진 엣지 여섯(`imports`·`contains`·`calls`·`reads`·`inherits`)에 대응시키고, 모르는 relation은 무시한다. `imports` 엣지에는 기여 링크 중 가장 앞선 `source_location` 줄을 실어 어긋남 좌표의 근거로 쓴다. SQL 객체는 라벨 단위로 합친 논리 노드 하나로 둔다 — 합치지 않으면 같은 테이블이 노드 열둘로 흩어져 배치가 빌드마다 바뀐다.
- **다리 단계**(`src/bridge.mjs`): 화면 연결 단계(`linkScreenApis`) 뒤에 돌면서 엔진이 이미 아는 화면·API·DB 함수·테이블을 Graphify 파일 노드에 잇는다. 어댑터 자리가 아니라 그 뒤인 까닭은, 어댑터 자리에서는 화면→API 엣지가 아직 없고 어댑터 안에서 다시 맞추면 같은 매칭이 두 곳에 생겨 답이 갈리기 때문이다. 매칭률은 엣지 기준과 객체 기준을 따로 싣는다.
- **구조 선언과 대조**(`map/architecture/*.md`, `src/architecture.mjs`): 부품·바깥 상대·층·허용 목록·기능 흐름을 마크다운과 Mermaid `flowchart`로 적으면 엔진이 실제 그래프와 맞춰 본다. 선언에 없는 부품, 층 허용 목록을 어기는 import, 좌표가 끊긴 기능 흐름을 각각 이슈로 낸다. 설정 `architecture.dir`가 폴더를 가리킨다.
- **「구조」 화면**(`#/architecture`): 시스템 그림, 층 요약과 층 배치, 묶음 개요, 기능 길, 영향 패널. 초점은 `시스템 → 부품 → 층 → 묶음 → 파일 → 함수` 여섯 단계이고 상태를 전부 주소에 싣는다. 층 배치는 규칙을 어긴 import를 주황 점선으로 긋고 영향 패널이 파일과 줄을 짚는다. 배치는 결정적이라 같은 자료면 같은 그림이 나온다.
- **에이전트용 산출물**: `map/.out/architecture.md`(부품·시스템 그림·규칙·기능·기능별 호출 흐름·어긋남·어디를 고치나 여덟 절, 상한 8,000바이트)와 `map/.out/architecture.json`(함수 수준 심볼과 심볼 사이 엣지). 설정 `architecture.skillFile`을 주면 같은 본문 앞에 frontmatter를 붙인 사본을 그 경로에 쓴다. 사본은 커밋하는 것이고, 본문이 생성물과 갈라지면 `architecture.skill-stale`이 말한다.
- **이슈 코드 열일곱**: `architecture.` 열여섯(`layer-violation`·`module-unassigned`·`lane-empty`·`container-unanchored`·`container-undeclared`·`external-undeclared`·`diagram-unreadable`·`duplicate-id`·`flow-step-missing`·`flow-broken`·`bridge-unmatched`·`table-unreached`·`graph-missing`·`graph-schema`·`skill-stale`·`out-too-long`)과 `budget.nav-items-low`. `architecture.`는 `--strict`에서 오류로 올라간다.
- **`check --staged` 대상 확장**: 선언 폴더와 스킬 사본과 `map/config.json`이 스테이징될 때만 구조 규칙을 본다. 코드 파일이 스테이징됐다는 이유로 훅 안에서 Graphify를 돌리지 않는다.
- 노드 종류 다섯(`container`·`module`·`symbol`·`flow`·`auth`)과 엣지 종류 여섯(`imports`·`renders`·`defined_in`·`depends`·`reads`·`inherits`).

### 값이 바뀌는 것

- **`budget.navItems`를 6으로 올려야 한다.** 「구조」가 내비에 들어가 엔진 내비 항목이 여섯이 됐다. 고치지 않으면 예산 검사가 실패하고, 그전에 `check`가 `budget.nav-items-low`로 먼저 말한다.
- **`adapters` 배열을 설정에 적어 둔 프로젝트는 거기에 `graphify`를 더해야 켜진다.** 배열이 없는 프로젝트는 기본 목록에 들어 있어 그대로 켜진다.
- **Graphify를 설치해야 파일·묶음 수준이 선다.** `uvx graphifyy[sql]`로 부르며 `[sql]` 추가분이 없으면 SQL 함수 노드가 0이 된다. 설치하지 않으면 `architecture.graph-missing` 경고와 함께 부품과 기존 사슬 두 층까지만 그린다 — 실패가 아니라 줄어든 그림이다.
- **구조 지도를 끄는 수단은 `architecture.dir`를 비우는 것이다.** `adapters` 배열에서 `graphify`를 빼는 것으로는 안 꺼진다. 다리와 선언 대조가 어댑터가 아니라 후속 단계이기 때문이다.
- 로그인은 새 노드 종류 `auth`로 선다. 화면·API 어느 쪽으로도 세지 않으므로 화면 수와 API 수는 그대로다.
- `data.json`에 `architecture` 절이 생기고 `summary`에 `containers`·`modules`·`communities`·`flows`·`boundaryViolations` 다섯이 붙는다. 개요 조각에는 `boundaryViolations` 하나만 간다. 기존 필드는 바꾸지 않고 더하기만 했다. **요약 숫자를 값으로 고정해 둔 검사가 있으면 새 필드가 늘어난 것을 반영해야 한다.**
- 삭제와 이름 변경은 없다.

## [2.0.2] - 2026-09-19

### 고침(문서·저장소 도구)

- 클릭 대상 크롤러(`scripts/route-crawl.mjs`)가 이동 뒤 그 해시의 화면이 서고 「불러오는 중…」이 사라진 다음 잰다. 그전에는 DOM이 200ms 잠잠하면 바로 쟀는데, 개요에서 하위 화면으로 가면 화면이 `data.json`을 받는 동안 `[data-screen]`이 없어서 그 사이에 재면 화면 없음·개체 없음으로 틀렸다. 재빌드 `serve`는 자료 요청이 마지막 빌드 5초 뒤면 빌드를 먼저 해서 응답이 수 초(실측 4.8초) 늦고, 그래서 `--only roadmap`이 특정 행에서, 전체 크롤이 간헐적으로 실패했다. 회귀 검사(`test/route-crawl.test.mjs`)가 `data.json` 응답을 늦춰 이 조건을 고정한다. `docs/view-budget.md`에서 「`--only roadmap`은 원인 미확정으로 실패한다」는 문장을 지웠다. 팩에 든 코드는 바뀌지 않는다.

## [2.0.1] - 2026-09-19

### 고친 것

- 레이아웃 라우트로 얹힌 셸이 부르는 API가 자식 화면에 잡힌다. 그전에는 `<Route>`가 자식을 감싸면 그 셸 컴포넌트를 아예 분류하지 않아서, 셸에만 있는 호출(로그아웃 같은 것)이 어느 화면에도 붙지 않고 「어느 화면도 부르지 않는 API」 경고로 남았다. 셸은 자식 화면마다 함께 그려지므로 그 호출은 그 화면에서 실제로 일어난다. 실측으로 소비 프로젝트의 경고가 3에서 2로 줄었다. 합치는 것은 API 리터럴과 hook뿐이고, 자료 출처(`source`·`mockVia`·`files`)는 그 화면이 제 자료를 어디서 받는지를 말하는 값이라 합치지 않는다. 레이아웃 셸은 `pagesDir` 밖에 있는 경우가 많아 `localDirs`까지 찾는다(이름이 겹치면 `pagesDir` 쪽이 이긴다).
- 하위 명령에 붙인 `--help`·`-h`가 도움말을 내고 명령을 실행하지 않는다. 그전에는 `--help`를 첫 인자일 때만 도움말로 읽어서 `livemap init --help`가 도움말 대신 `init`을 실행했다. 빈 폴더에서 물으면 `map/` 뼈대와 `.gitignore` 줄을 만들고 종료 코드 0으로 끝났다. 값을 뒤에 받는 플래그의 값 자리(`--root --help` 등)는 그대로 값으로 읽는다.

### 추가

- 팩 내용 계약 검사(`test/pack-contents.test.mjs`): 소비 프로젝트가 쓰는 것(실행기·엔진·화면·예산 설정·템플릿·문서·공개 리포터 경로)이 팩에 있고 저장소 개발 도구(`scripts/`)가 새어 들어가지 않는지 본다. 문서가 소비자용이라고 적은 것과 실제 팩이 어긋나던 자리를 검사로 막는다.

### 값이 바뀌는 것

- 레이아웃 라우트를 쓰는 프로젝트에서 셸이 부르는 API가 이제 자식 화면의 `calls` 엣지로 잡힌다. 그만큼 「어느 화면도 부르지 않는 API」 경고가 줄고, 화면의 `apis` 읽기 상태가 `partial`에서 `rule`로 바뀔 수 있다. 실측으로 소비 프로젝트의 `check` 경고가 3에서 2로 줄었다. **경고 수를 값으로 고정해 둔 검사가 있으면 그 기대값을 낮춰야 한다.** 필드 모양은 그대로다.

### 고침(문서)

- 1.3.0 절의 클릭 대상 크롤러 항목은 소비 프로젝트용 변경이 아니다. 크롤러(`scripts/route-crawl.mjs`)는 npm 팩에 들어가지 않는 엔진 저장소 개발 도구이고 `scripts/smoke.sh`·`scripts/leak-scan.sh`와 같은 부류다. 팩에 들어가는 것은 `package.json`의 `files`가 정한 일곱(`bin/`·`src/`·`site/`·`budget/`·`templates/`·`docs/`·`CHANGELOG.md`)뿐이다. 소비 프로젝트가 돌리는 화면 검사는 팩에 든 `budget/`이다.

## [2.0.0] - 2026-09-19

여정 정본을 역할별 마크다운 디렉터리에서 읽고, 정본 자체의 어긋남과 정본↔검사 양방향을 검사한다.

### 깨지는 변경

- 설정 `semantic`이 디렉터리를 가리키면 역할별 md를 읽는다. `.json` 한 파일도 그대로 읽으므로 1.x 프로젝트는 설정을 바꾸지 않으면 동작이 같다.
- 화면 주소·캡처·참조는 정본에 두지 않고 프로젝트 대응표(설정 `journeyScreens`, 기본 `map/journey-screens.json`)에서 읽는다.
- md 정본을 읽는 프로젝트에서 `step.no-test`가 오류다. 검사가 없는 단계는 대응표 `noTest`에 이유를 적어 면제한다.

### 추가

- `src/lib/journeys-md.mjs`: README 표에서 배우 사전·상태 어휘, 역할 파일에서 여정·단계·상태·사용자 확인·하위 유형 시작 지점·넘겨받는 일·단계 넘김을 읽는다.
- 정본 검사 코드 다섯: `journey.subtype-unknown`·`journey.handoff-missing-step`·`journey.handoff-unpaired`·`journey.start-unknown`·`journey.doc-changed-after-review`.
- 양방향 코드 둘: `step.no-test`(정본 → 검사), `tests.route-not-in-journey`(검사 → 정본).
- `build`·`check`에 `--semantic <경로>`. 다른 판의 정본으로 산출을 재현할 때 쓴다.

### 고침

- 화면 없이 API로만 도는 단계(알림 발송 등)는 선언한 API가 모두 코드에 있으면 관측으로 본다. 전에는 화면이 없으면 무조건 등급 D라 정본의 `동작` 주장이 오류가 됐다.
- 검사 어댑터가 단계 태그를 풀 때 여정 정본을 같은 읽개로 읽는다. `JSON.parse`만 하던 탓에 md 정본에서 태그 연결이 조용히 사라져 검사→화면 엣지가 줄던 자리다.

## [1.4.0] - 2026-09-19

작업 문서·검사 파일을 읽는 규칙을 넓히고 바뀐 화면의 검사를 고르는 명령을 더한다. 더하기만 하고 지우는 것은 없다.

### 추가

- `livemap affected [--base <ref>]`: 바뀐 파일 → 그 파일을 쓰는 화면 → 그 화면을 지나는 브라우저 검사와 실행 명령. 화면 밖 코드가 섞이면 전체 실행, 문서 경로만 바뀌면 고를 검사 없음.
- 검사 어댑터가 Playwright 단계 태그 `@<여정>/<단계>`를 읽어 검사를 그 단계의 화면에 잇는다. 여정에 없는 태그는 `tests.tag-unknown` 경고이고, 템플릿 태그는 읽기 상태 `partial`이다.
- `src/lib/md-props.mjs`: 제목 2단 절마다 `- 키: 값`·목표 문장·표를 읽는 파서. 로드맵 어댑터가 이것을 쓴다.
- `src/lib/literals.mjs`에 `extractPathLiterals`(임의 접두어).

### 고침

- 검사→화면 연결을 이동 호출(`page.goto`와 닫힘 안에서 goto를 부르는 헬퍼) 기준으로 좁혔다. 글자 어디에나 있는 주소를 세던 규칙은 "이 화면에는 닿지 않는다"는 음성 단언의 주소까지 덮은 것으로 잡았다.
- md 속성 파서가 NBSP·엔 스페이스·전각 공백을 일반 공백으로 맞춘다. 편집기가 `- 사용자 확인:` 뒤에 넣는 문자 때문에 키·값을 놓치던 자리다.

## [1.3.0] - 2026-09-19

로드맵 화면이 항목 목록에서 선행 관계가 보이는 기술 트리로 바뀐다. 열은 자료가 정한다 — 로드맵 파일에 `## 마일스톤:` 절이 있으면 열이 마일스톤이고, 없으면 열이 선행 깊이다. 개요에서 기능을 고르면 화면 캡처 패널이 그 기능의 캡처만 돌린다. 고르기 전 첫 화면은 1.2.0과 같다. 1.2.0 생성물의 필드는 지우거나 이름을 바꾸지 않았고 새 설정 키도 없다. 값이 바뀌는 것은 `overview.json`의 `captures` 항목 수 하나다.

### 추가

로드맵 기술 트리

- 로드맵 화면에 트리 패널이 선다. 노드가 로드맵 항목, 선이 선행, 열 머리가 그 열의 상태별 인원이다. 노드를 누르면 그 항목의 조상·자손 사이 선만 밝아지고 나머지는 흐려진다. 고른 항목의 카드는 트리 아래 상세 슬롯에 선다.
- 열 모드가 둘이다. 마일스톤이 한 건이라도 있으면 열 하나가 마일스톤 하나이고 열 순서는 로드맵 파일의 절 순서다(화면이 재정렬하지 않는다). 마일스톤이 없으면 열 하나가 선행 깊이 한 단계다.
- 어느 마일스톤에도 안 묶인 항목과 없는 마일스톤 id를 가리키는 항목은 맨 오른쪽 "마일스톤 없음" 열에 모인다. 0건이면 그 열을 만들지 않는다.
- 선행이 끝나지 않은 항목에 잠김 표시가 붙고 무엇이 막는지 이름으로 보인다. 카드에도 층 칩과 잠김 칩이 붙어 좁은 화면에서 트리가 감춰져도 정보가 남는다.
- 키보드로 트리를 돈다. Tab으로 첫 노드에 닿고 화살표 왼쪽·오른쪽이 첫 선행·첫 후속, 위·아래가 같은 열 이웃이다. 모션 줄임에서 애니메이션이 없다.
- 폭 720px 미만에서는 트리를 감추고 카드 목록만 보인다. 노드 폭이 150px 바닥에 닿으면 트리 상자에 가로 스크롤이 생긴다.

기능별 캡처 연결

- 개요에서 기능 지도·기능 추세·기능 표 어디를 눌러도 화면 캡처 패널이 그 기능의 캡처만 돌린다. 캡처가 없는 기능을 고르면 빈 상태를 보인다. 범위가 바뀌면 장 번호와 멈춤이 되돌아간다.
- `CapturePanelProps`에 `selected`·`userPicked`·`previewCount` 셋을 더했다. 셋 다 선택이라 기존 호출은 그대로 돈다.

엔진

- 로드맵 항목의 `problems`에 문장 둘을 더한다 — 선행 순환과 마일스톤 순서 역행이다. 둘 다 경고이고 화면은 멈추지 않는다. 코드는 `docs/issue-codes.md`에 있다.
- 예산 검사에 로드맵 화면 절과 캡처 패널 절이 생겼다. 로드맵 절은 개요의 개수 임계값을 물려받지 않고 성질만 잰다.
- 클릭 대상 크롤러가 개요 밖 화면의 대화형 요소도 표와 대조한다. 그전에는 개요에서만 셌다.

### 값이 바뀌는 것

- `overview.json`의 `captures`가 늘어난다. 1.2.0은 기능마다 한 장씩 전체 5장이 상한이었는데, 1.3.0은 기능마다 최대 다섯 장이고 전체 상한이 없다. 여정 9개·단계 35개 규모의 실제 프로젝트에서 5개가 15개가 되고 파일이 666바이트 늘었다. 배열 항목이 느는 것이고 항목의 필드 모양은 그대로다.
- 고르기 전 개요 첫 화면에 보이는 썸네일은 그대로 5장이다. 미리보기가 1.2.0과 같은 알고리즘(기능마다 첫 장)으로 앞 다섯을 고르기 때문이다.

### 알려진 한계

- 열 머리 고정이 가로 스크롤이 없을 때만 걸린다. 가로로 스크롤하는 상자 안에서는 `position: sticky`가 페이지가 아니라 그 상자를 기준으로 붙기 때문이다. 열이 많아 가로 스크롤이 켜지는 자료는 열마다 인원이 적어 머리가 화면 밖으로 나갈 일이 드물다.
- 마일스톤 모드에서 열을 건너뛰는 선행은 가운데 열 노드 뒤를 지난다. 그 모드는 더미 꺾임점을 만들지 않는다.

## [1.2.0] - 2026-09-18

엔진이 못 읽은 곳을 0으로 세지 않고 "?"와 근거 줄이 달린 이슈로 드러내고, 에이전트나 사람이 적은 판정 파일을 원문과 대조해 값으로 받는다. 검사 결과는 러너가 낸 파일별 결과 JSON으로, 화면→API 호출은 화면 코드의 경로 리터럴로 관측한다. 엔진은 계속 LLM·네트워크를 부르지 않는다. README 「버전」이 major로 정한 항목(config 키, 여정 형식, 어댑터 계약, 명령·종료 코드, 생성물 파일 이름, export 배치, 예산 설정 경로)은 더하기만 했다. 새 설정 키는 없다. 1.1.1 생성물의 필드는 지우거나 이름을 바꾸지 않았고, 규칙이 바로잡히며 값이 바뀌는 필드는 아래 「값이 바뀌는 것」에 모았다.

### 추가

check와 이슈 계약

- `livemap check --json`: stdout에 `{ schema, engine, errors, warnings, problems[] }` JSON만 낸다. 문제마다 안정 코드, 대상(`subject`), 근거 줄(`anchors`, 원문 조각 120 코드 포인트까지), 허용 처리(`resolutions`: source·judge·config·code·engine), 판정 초안(`judgmentDraft`)이 붙는다. 텍스트 출력의 1.1.1 줄 문구·순서는 그대로다.
- 새 코드 13개(`tasks.*` 7, `judgment.*` 2, `router.*` 3, `journey.api-not-observed`)와 1.1.1 check 줄에 붙인 코드. 코드 표의 정본은 새 문서 `docs/issue-codes.md`다. 같은 새 코드가 6건 이상이면 텍스트 출력에서 한 줄로 묶는다.
- `livemap check --strict`: `tasks.*`·`judgment.*` 경고를 오류로 센다(옵트인, 배포 게이트에는 두지 않는다).
- `livemap check --staged`와 `livemap init`의 커밋 전 훅: `.githooks/pre-commit`(`npx --no livemap check --staged`)과 `git config core.hooksPath .githooks`. 스테이징한 작업 폴더 문서·장부·판정 파일에 걸린 `tasks.*`·`judgment.*` 문제가 있으면 종료 코드 1로 커밋을 멈추고 근거 줄과 판정 초안을 출력한다. 대상 파일이 없거나 git 저장소가 아니면 0이다. 기존 `core.hooksPath`나 훅 관리자(husky·lefthook·pre-commit), `.git/hooks/pre-commit`이 있으면 덮지 않고 넣을 한 줄을 출력한다.
- 어댑터 계약 `g.issue(level, label, message, detail?)`: 넷째 인자로 코드·대상·근거 줄·처리·판정 초안을 붙인다. 세 인자 호출은 1.1.0 그대로다.

작업 문서 읽기

- md 블록 읽개(`src/lib/md-blocks.mjs`): 제목·목록 항목·표 행을 줄 번호와 함께 나누고 코드 펜스 안 줄은 건너뛴다.
- 식별자 줄 문법: 굵은 결정 줄(`- **DEC-7**`), 임의 접두어 계획 항목(`[A-Z]{1,4}[0-9]?-[0-9]+`), 번호 없는 체크박스, 취소선 정의. 규칙이 못 읽는 줄(표로 적은 결정, 첫 칸이 번호 하나가 아닌 잔여 질문 행, 계획 파일이 불분명한 체크박스)은 `tasks.unread-*` 이슈와 `partial`로 드러낸다.
- 파일 대체 규칙: 계획 파일이 없으면 체크박스를 가진 루트 md 하나(단일 `spec.md` 등), `spec/final.md`가 없으면 작업 폴더 루트 `final.md`.
- 잔여 질문: 제목에 "잔여"·"질문"이 든 절의 표만 세고, 체크한 계획 항목 설명이 같은 번호로 시작하면 닫힌 질문으로 본다. 새 필드 `openQuestions`·`openQuestionIds`, 개요 `counts.openQuestions`.
- 장부 상태: 절 제목 표시어(완료·complete·done, 진행·in progress, 대기·paused, 폐기·cancel 등)로 분류한다. spec-kit 장부 절(`In Progress`·`Paused`·`Completed`)을 읽는다.
- 번호 참조: 같은 번호를 정의한 작업을 결정 노드 `definers`·`definedAt`에 모으고, 여럿이면 `tasks.ambiguous-ref`. 여정 `refs`에 `<작업 폴더>#<번호>` 한정 참조를 받는다.
- 판정 파일 `map/judgments/<작업 폴더>.json`: `planFile`, `lines[]`(definition·ignore), `questions.none`·`questions.items[]`. 근거는 줄 번호 대신 원문 한 줄 안의 20자 이상 조각으로 대조해, 한 줄이면 적용(`judged`), 0줄이면 `judgment.stale`, 여러 줄이면 `judgment.invalid`다. 판정은 체크 여부·장부 상태·단계를 바꾸지 못한다. `data.json` `judgments[]`.

읽기 상태

- 노드 `props.reading`·`props.readingNotes`: `observed`·`rule`·`judged`·`partial`·`stale`·`unknown`·`none`. 작업 `plan`·`openQuestions`·`stage`, 검사 `count`·`lastRun`, 화면 `apis`, 배포 `behind`에 붙는다. `data.json` `readings`(값별·필드별 건수), `overview.json` `counts.reading`(개요 수치의 상태만, 경로 없음).
- 화면: 값 뒤 "?"와 이유 분류(개요), 이유 문장·근거 줄·판정 파일(작업 상세, 더보기 > 이 상황판의 읽기 상태·판정 카드). 작업 화면에서 결정 열을 뺐다. 검사 탭은 낡은 결과의 이유 문장을 보인다(`data.json` `tests[].readingNotes`).

검사 결과

- Node 사용자 리포터 `src/reporters/node-results.mjs`(패키지 공개 경로)와 결과 JSON(`tests.report` 폴더의 `test-results.json`, 필드 이름은 CTRF). `livemap test-report`가 JUnit과 이 리포터를 함께 붙여 돌린다.
- `livemap test-report --import <파일> [--sha <커밋>]`: livemap 리포터 출력, Playwright JSON 리포터 출력, JUnit XML을 결과 JSON에 넣는다. 가릴 수 없으면 종료 코드 2.
- 최신 판정: 결과 커밋이 HEAD의 조상이고, 그 뒤 커밋과 실행 때 변경이 설정의 문서 경로(`tasks.dir`, 위키 인덱스 폴더, `semantic`, `roadmap.file`, `captures.site`, `deploy.manifest`, `map/judgments`) 밖을 건드리지 않으면 최신이다.
- 검사 노드 `lastRun`의 `failed`·`skipped`·`pending`·`flaky`·`runner`·`sha`·`at`·`tags`, `runCount`, `data.json` `testRuns[]`, `testreport:last`의 `signal`·`runs`. 결과 파일 경로와 검사 파일 경로를 글자 그대로 맞춘다.
- 문서 `docs/test-results.md`(형식, 최신 판정, 리포터·import 명령, CI 배선 예).

화면→API 관측

- router가 페이지의 import 닫힘에서 `/api/` 문자열 리터럴을 모아 화면 노드 `apiLiterals[]`에 적고, 모든 어댑터 뒤 연결 단계(`src/link.mjs`)가 API 노드에 대응해 `calls` 엣지와 `matched`를 채운다. 확장 닫힘은 리터럴 추출에만 쓰고 화면 `files`·`source`와 변경 연결은 1.1.1 그대로다.
- 맞는 API가 없으면 `router.unknown-api`, 여정 `apis`에만 있고 화면에서 관측되지 않은 API는 `journey.api-not-observed`. 고아 API는 관측한 화면 호출만 센다.
- `router.hookApi`가 있으면 1.1.1처럼 읽고(합집합) 항목마다 `router.hookapi-redundant`·`router.hookapi-only`를 알린다. 화면 노드 `hookApiKeys`.

기타

- 배포 노드 `behindManifestOnly`(뺀 매니페스트 전용 커밋 수).
- 문서: `docs/adapter-contract.md`(넷째 인자, 읽기 상태, 리터럴과 연결 단계), `docs/semantic-authoring.md`(작업 문서 규칙, 판정 파일, 한정 참조), `docs/semantic-schema.md`(읽기 상태, 새 필드), `docs/issue-codes.md`, `docs/test-results.md`, `docs/migrate.md` 2.0.0 예고.

### 고친 것(1.1.1 결함)

- 설정에 `semantic` 키가 없으면 `build`·`check`가 `path` TypeError로 멈췄다. 이제 여정 입력 없음으로 본다.
- `livemap test-report`를 `node --test` 안에서(검사·CI 래퍼) 부르면 자식 러너가 `NODE_TEST_CONTEXT`를 물려받아 검사 파일을 하나도 돌리지 않고 종료 코드 0을 냈다. 이제 그 변수를 빼고 러너를 띄운다.
- Node 22 JUnit 리포터가 최상위 `<testcase>`를 `<testsuite>` 밖에 써서 1.1.1 testreport가 통과한 실행을 검사 0건으로 읽었다(결과가 늘 최신 아님). 최상위·중첩 `<testcase>`를 모두 센다.
- 배포 뒤처짐(`behind`)이 배포 봇이 매니페스트만 바꾼 커밋까지 세어, 배포 직후에도 1로 보였다. 매니페스트 경로만 바꾼 커밋을 빼고 센다.
- router의 로컬 import 닫힘이 작은따옴표 import만 따라가, 큰따옴표로 import한 페이지의 데이터 출처(live·mock)와 변경 연결이 빠졌다.

### 값이 바뀌는 것

같은 입력을 1.1.1과 1.2.0으로 build·check한 값이다. "실사용 프로젝트 사본"은 화면 29·API 55·작업 24개인 제품 저장소, "스펙 작업 코퍼스"는 작업 폴더 36개뿐인 문서 저장소다. 두 사본 모두 판정 파일이 없고, 원문은 고치지 않았다.

| 값 | 대상 | 1.1.1 | 1.2.0 | 까닭 |
|---|---|---|---|---|
| 조용히 잘못 읽은 작업 문서 줄(후보인데 세지도 알리지도 않은 줄) | 실사용 프로젝트 사본 | 67줄(작업 8/24) | 0 | 굵은 결정·임의 접두어 체크박스·단일 `spec.md`를 규칙으로 읽고, 못 읽는 줄은 이슈로 알림 |
| | 스펙 작업 코퍼스 | 177줄(작업 16/36) | 0 | 같은 까닭과 루트 `final.md` 대체, 잔여 질문 표의 번호 하나가 아닌 행 |
| 개요 열린 질문 | 실사용 프로젝트 사본 | 29(`counts.oq`) | 1?(`counts.openQuestions`, 읽기 상태 partial) | 답한 `## 열린 질문` 표를 세지 않고 잔여 질문 절만 셈. 남은 1은 완료 작업의 닫히지 않은 질문(판정 파일로 0) |
| | 스펙 작업 코퍼스 | 92 | 28?(partial) | 같은 까닭. 체크한 계획 항목 설명이 번호로 시작하면 닫힘 |
| 계획 항목 완료/전체(작업 합) | 실사용 프로젝트 사본 | 149/181 | 189/221 | 계획 파일 없는 작업의 체크박스 40줄(단일 `spec.md` 세 작업 포함)과 임의 접두어 항목을 셈. 네 작업의 0/0이 4/4·6/6·5/5·6/6 |
| | 스펙 작업 코퍼스 | 768/897 | 771/901 | 번호 없는 체크박스와 루트 `final.md` 작업 |
| 결정 수 `dec`(작업 합, 화면에서는 뺌) | 실사용 프로젝트 사본 | 149 | 176 | 굵은 결정 줄 |
| | 스펙 작업 코퍼스 | 206 | 360 | 굵은 결정 줄, 루트 `final.md` |
| 작업 상태 분포 | 실사용 프로젝트 사본 | 완료 20·진행 2·폐기 1·기록 1 | 완료 21·진행 2·폐기 1 | `완료 실행 이력` 절을 표시어로 완료로 읽음 |
| | 스펙 작업 코퍼스 | 기록 36 | 완료 28·진행 7·폐기 1 | spec-kit 장부 절 `In Progress`·`Completed`와 `폐기` 절을 읽음 |
| 화면→API 쌍(`calls` 엣지) | 실사용 프로젝트 사본, hookApi 설정 그대로 | 215 | 257 | 1.1.1 쌍 215개 모두 유지, 리터럴로 42쌍 추가(2단계 hook이 부르는 세션 확인, 같은 경로의 메서드 노드, 대응표에 없던 견적 화면 호출) |
| | 같은 사본, hookApi를 지운 설정 | 0 | 257 | 대응표 없이 리터럴로 관측 |
| 고아 API | 실사용 프로젝트 사본 | 2 | 1 | 관측한 화면 호출로 셈 |
| 배포 뒤처짐(`signals.deployBehindAll`) | 실사용 프로젝트 사본, 매니페스트 전용 커밋 직후 두 시점 | 1 | 0 | 매니페스트만 바꾼 커밋을 뺌(`behindManifestOnly` 1) |
| 검사 신호·등급 A | 엔진 결과 픽스처, 통과한 실행 뒤 build | stale·A 0 | ok·A 1 | JUnit 최상위 testcase 합산과 결과 JSON |
| | 같은 픽스처, 통과 뒤 작업 문서만 바꾼 커밋 | stale·A 0 | ok·A 1 | 최신 판정이 커밋 일치에서 "결과 커밋 뒤 문서 경로 밖 변경 없음"으로 바뀜 |
| | 같은 픽스처, 통과 뒤 코드를 바꾼 커밋 | stale·A 0 | stale·A 0 | 그대로 |
| 검사 개수 읽기 상태 | 실사용 프로젝트 사본 | 없음 | `counts.reading.tests` partial | 제목이 템플릿 문자열인 검사 호출 1파일 |
| check 경고 수(오류 수·종료 코드는 그대로 0) | 실사용 프로젝트 사본 | 2 | 87 | `router.hookapi-redundant` 54(묶음 줄 한 줄), `tasks.ambiguous-ref` 29, 완료 작업 열린 질문 1, 번호 참조 대상 없음 1, 고아 줄 2(API 1·검사 1) |
| | 스펙 작업 코퍼스 | build 실패(`semantic` 키 없음) | 17(오류 0) | `tasks.questions-open-done` 9, `tasks.unread-definition` 6, `tasks.questions-unknown` 1, `tasks.stage-unknown` 1 |
| build 요약 경고(`signals.warnings`) | 실사용 프로젝트 사본 | 0 | 1 | 여정 refs의 잔여 질문 번호가 정의로 풀리지 않음(아래 알려진 한계) |

등급 A의 뜻이 바뀐다. 1.1.1은 JUnit 결과의 커밋이 main HEAD와 같을 때만 A였다. 1.2.0은 결과 커밋이 HEAD의 조상이고 그 뒤 설정의 문서 경로 밖을 바꾼 커밋과 실행 때 변경이 없으면 A다. 그래서 작업 문서·판정 파일·여정만 바꾼 커밋 뒤에도 A가 남고, 코드·CI·설정 파일을 바꾼 커밋 뒤에는 다시 검사를 돌려야 A다. 오래된 결과를 지금 HEAD로 `--import`하면 최신으로 보이므로 러너 바로 뒤에 가져온다.

### 업그레이드하면 check가 실패할 수 있는 항목

새 경고는 종료 코드를 바꾸지 않는다. 다음 경우에만 1.1.1에서 통과하던 `check`가 1이 될 수 있다.

- 판정 파일을 둔 프로젝트: `map/judgments/*.json`의 JSON·필드 형식 위반, 없는 작업 폴더·`planFile`·근거 파일, 20자 미만이거나 여러 줄에 걸린 근거 조각, 번호가 없는 근거 줄은 `judgment.invalid`(error)다. 판정 파일이 없는 프로젝트는 해당 없다.
- 프로젝트 어댑터가 `g.issue`에 넷째 인자를 넘기던 경우: 1.1.1은 무시했지만 1.2.0은 형식을 검사해, 모르는 키·틀린 코드 모양·코드 표와 다른 수준이면 `throw`하고 그 어댑터가 failed(오류)가 된다.
- 여정 `refs`의 한정 참조(`<폴더>#<번호>`): 그 폴더가 번호를 정의하지 않았으면 "참조 미해결" 오류다. 1.1.1에는 이 모양이 없어 새로 쓴 참조에만 해당한다.
- `check --strict`를 CI에 배선하면 `tasks.*`·`judgment.*` 경고가 오류가 된다(옵트인).
- `livemap init`을 다시 돌려 커밋 전 훅을 설치하면 `check` 자체는 그대로지만, 스테이징한 작업 문서에 걸린 `tasks.*`·`judgment.*` 문제가 있는 커밋이 멈춘다.

### 알려진 한계

- 검사 어댑터(`tests`)가 검사 파일의 로컬 import를 따라갈 때 작은따옴표 import만 읽는다(router는 두 따옴표 모두 읽음).
- 화면 import 닫힘 밖 모듈의 경로 리터럴(예: 공용 요청 클라이언트의 세션 확인)은 어느 화면에도 붙지 않고 수도 남기지 않는다.
- 닫힘이 파일 단위라 공유 컴포넌트가 가진 호출은 그 컴포넌트를 쓰는 모든 화면에 붙는다. 변수로 조립한 경로는 잡히지 않고 그 API는 고아 경고로 드러난다.
- 라우트 페이지가 아닌 틀(레이아웃) 컴포넌트의 호출은 화면 호출로 세지 않아, 그 API가 고아로 남을 수 있다.
- `execution/`에 헤더만 있는 실행 기록 파일이 있어도 작업 단계가 "실행"이다(1.1.1 단계 규칙 그대로). 계획 단계에서 실행 기록 틀을 만드는 워크플로는 실행 전에도 "실행"으로 보인다.
- 잔여 질문 번호(`OQ-28`)는 정의로 보지 않아 여정 `refs`의 대상으로 풀리지 않고 "번호 참조 대상 없음" 경고가 된다.
- 템플릿 문자열 검사 제목 판정은 한 줄 단위라, `test(` 다음 줄에서 제목이 시작하는 호출은 `partial`로 잡지 못한다.
- 설정 루트가 git 저장소의 하위 폴더이면 배포 `behind`는 그 폴더를 건드린 커밋만 세고 `behindManifestOnly`에 폴더 밖 커밋이 섞인다.

## [1.1.1] - 2026-09-17

작업 어댑터가 계획 항목·결정·열린 질문을 파일 하나에서만 센다. 생성물의 키와 형식은 그대로고 값만 바뀐다.

- 계획 항목(`pnDone`·`pnOpen`)은 계획 문서(`task_plan.md`, 없으면 `plan.md`)에서만 센다. 1.1.0은 `spec/final.md`의 계획 초안 체크박스를 더해, 실행 중 체크하지 않는 그 목록만큼 분모가 부풀었다(실제 프로젝트 하나에서 작업 48/61이 48/108로 보임). 로드맵 카드·작업 화면·개요 합계가 같이 바로잡힌다. 계획 문서가 없고 스펙에만 체크박스가 있는 작업은 계획 항목이 0이 된다.
- 결정(`dec`)·열린 질문(`oq`)은 `spec/final.md`에서만 센다. 계획 문서에 옮겨 적은 줄은 세지 않는다.
- 같은 계획 항목 번호가 스펙과 계획 문서에 모두 있으면 계획 문서의 줄을 정의로 삼는다. 기능 단계 `refs`의 `PN-nn`이 계획 문서의 완료 여부를 따른다(1.1.0은 체크되지 않는 스펙 줄을 읽어 늘 미완이었다).

## [1.1.0] - 2026-09-17

상황판 화면을 React 다크 모니터형으로 다시 만들고, 로드맵 항목을 묶는 마일스톤과 날짜·결정 대기 자료를 더했다. README 「버전」이 major로 정한 항목(config 키, 여정 형식, 어댑터 계약, 명령·종료 코드, 생성물 파일 이름, export 배치, 예산 설정 경로)은 바꾸거나 지우지 않고, 로드맵 형식·어댑터 계약·생성물은 추가만 했다.

화면

- 화면 원본을 `ui/`(React)로 옮기고 `scripts/build-ui.mjs`(esbuild)가 `site/index.html`·`map.css`·`map.js`로 번들한다. 파일 이름·위치와 export 배치는 같다. 번들은 커밋하고 CI·릴리스가 다시 빌드해 차이가 없는지 본다. React는 번들 안에 있고 런타임 의존성은 계속 0이다. 번들 끝에 React MIT 고지를 남긴다. `map.js`는 약 33KB에서 약 250KB(gzip 약 77KB)가 된다.
- 개요: 상단 바(내비 5·배포·경고·신선도 알약·제품 호스트), 전광판, 8패널(마일스톤, 진척, 최근 변경, 기능 지도, 기능별 변경, 특보, 화면 캡처, 기능 현황). 다크 한 벌이고 글자 대비 4.5:1 이상, 상태는 모양으로도 구분한다. 목록은 들어가는 행만 그리고 나머지는 "외 n →" 링크다.
- 해시 라우터와 하위 화면(기능 목록·스토리보드·단계 상세, 로드맵, 작업, 더보기 6탭)을 React로 옮겼다. 정보와 배치는 1.0.1과 같고, 로드맵은 마일스톤별로 접고, 작업은 진행·대기가 기본 필터다. 경로(`#/overview`·`#/journeys/…`·`#/roadmap/…`·`#/tasks/…`·`#/more/…`)는 같고 `#/roadmap/<id>`가 마일스톤 id도 받는다.
- 화면 어휘: 여정 → 기능, 장면 → 단계, `planned` → 계획, `next` → 구상. 파일 키·값과 프로젝트 문구는 그대로다.
- 하위 화면의 여정·로드맵 파일 경로 문구를 고정 문자열 대신 설정 값(`data.json.sources`)으로 보인다.
- 기능이 13개 이상이면 완성 기능을 기능 지도에서 접는다(지도 12개 이하 유지, 기능 화면에는 전부).
- 전광판 정지 버튼, 모션 줄임, 기능 지도 키보드 선택, 1279px 이하 두 줄 상단 바.
- 마지막 방문 뒤 커밋 표시가 시각을 문자열로 비교해 `Z`와 `+09:00`이 섞이면 틀리던 것을 `Date.parse` 비교로 고쳤다.

로드맵과 마일스톤

- 로드맵 파일에 `## 마일스톤: <제목>` 절(`id`·`상태`·`완료일`·`목표일`·`결정 대기`)과 항목 키 `마일스톤`을 더했다. 항목 순서·자동 id는 항목 절만 세어 1.0.1과 같다. 마일스톤 절은 1.1.0 이상에서만 쓴다. 1.0.x는 이 절을 로드맵 항목으로 읽으므로 엔진을 먼저 올린다(`docs/semantic-authoring.md`).
- 로드맵 어댑터가 로드맵 파일 git 이력에서 항목 완료일(`completedAt`)과 결정 대기 시작일(`waitingSince`)을 계산한다. 이름 바꾸기를 따라가고, 미커밋 변경·git 없음은 null, 얕은 클론은 null과 partial이다.
- 결정 대기 `<주체>: <질문>`을 주체와 질문으로 나눈다(콜론 뒤 공백 필요).
- 로드맵 항목 막힘(`blockedBy`), 마일스톤 진척·막힘, 현재 마일스톤을 파생한다.

생성물(필드·노드 추가만)

- `overview.json`: 첫 화면 자료 전부(`roadmapItems`, `milestones`, `currentMilestone`, `activity`, `changes`, `links`, `captures`, `journeys[]`의 `goal`·`counts`·`roadmapItem`·`milestone`·`commits`·`week`·`series`, 단계 `hits`, `counts`·`signals` 추가 키). 커밋 제목은 사람 커밋만, 관례 접두어·내부 ID·식별자를 지워 싣고 `[bot]` 작성자 커밋은 자동 수로 따로 센다. 크기는 기능·커밋 수에 따라 커진다(엔진 픽스처 3,697B, 실제 프로젝트 하나에서 25,637B).
- `data.json`: `roadmap[]`의 `milestone`·`completedAt`·`waitingSince`·`waitingWho`·`waitingWhat`·`blockedBy`, `milestones[]`, `issues[]`, `sources`, `tasks[].roadmapItems`. 기존 경로·값과 `commits` 순서는 그대로다.
- `graph.json`: 노드 종류 `release`(마일스톤, 1.x 임시 이름), `release → milestone` `contains` 엣지, 로드맵 항목 노드 속성, 최상위 `issues[]`.
- `overviewSlice(d, opts)`가 선택 인자 `opts.sinceDays`(기본 14)를 받는다.
- 1.0.1이 만들던 필드 중 새 화면이 쓰지 않는 것(`line`, `running`, `waiting`, `tasks`, `openQuestions`, `areas`, `recent`, `roadmap[]`)도 남긴다. 정리는 2.0.0 후보다.

어댑터 계약

- `g.issue(level, label, message)`: 프로젝트 어댑터가 `'error'`·`'warn'`을 낸다. 실행 중 어댑터 이름과 함께 `issues[]`에 남고, `check`가 `✗`·`△` 줄로 출력하며(error는 종료 코드 1), 더보기 > 이 상황판에 목록으로 나온다.

check

- 마일스톤 규칙 오류 5종·경고 7종(마일스톤 절이 있을 때만, 진행 항목에 마일스톤 키 없음 포함), 진행 항목의 선행 미완 경고, 배우 사전에 없는 배우 경고, `g.issue` 줄. 새 경고는 종료 코드를 바꾸지 않는다.

예산 검사와 CI

- 예산 검사 선택자를 새 화면에 맞췄다(`body` 배경, `#root` 식별자, 기능 지도 → 기능 화면 → 단계 → 상세 3번 클릭, 내비 링크 모두 보임). 숨은 스크롤 0, 모션 줄임 애니메이션 0, 상태 모양 검사를 더했다. 임계값·설정 키·경로·스크린샷 경로는 같고, 스크린샷은 모션 줄임에서 서체를 기다린 뒤 찍는다.
- 스모크가 하위 화면 전 경로 콘솔 오류, 설정 경로를 바꾼 픽스처의 화면 문구, 클릭 경로 크롤(`scripts/route-crawl.mjs`: 개요 클릭 대상과 라우트 패턴별 모든 개체를 `serve`·`serve --static` 두 방식으로 방문)을 본다.

문서

- `docs/view-budget.md`(첫 화면 질문, 새 규칙, 패널 바꾸는 절차), `docs/hosting-and-csp.md`(React 클라이언트 렌더와 CSSOM, 배포 뒤 검증, 게이트 뒤 확인 방법), `docs/semantic-authoring.md`(화면 어휘, 배우 사전, 로드맵·마일스톤 작성), `docs/semantic-schema.md`, `docs/adapter-contract.md`, `docs/migrate.md`(전환 전후 측정).

## [1.0.1] - 2026-09-17

- 문서: `npx`로 옵션을 넘길 때 `--`가 필요하다는 안내, 로컬 엔진을 `--install-links`로 끼워 보는 방법을 README에 더했다.
- 이 판부터 태그 push로 GitHub Actions 신뢰 배포(provenance 포함)로 공개한다.

## [1.0.0] - 2026-09-17

첫 공개 판. 한 프로젝트 저장소 안에 있던 상황판 엔진을 패키지로 옮겼다.

- 명령 `livemap build | check | serve | export | init | test-report | --version`. npm bin 심링크로 불러도 실행된다.
- 기본 루트는 명령을 부른 폴더(`process.cwd()`), 설정은 `map/config.json`, 캡처는 `captures.site`(기본 `map/captures`).
- `config.json`의 `engine`(major)이 엔진과 다르면 exit 2. 키가 없으면 1로 본다.
- `export <dir>`: 화면·서체·캡처·생성물을 `/map/` 주소 배치 그대로 한 폴더에 모은다. `serve --static <dir>`이 같은 배치를 준다.
- 서체(Pretendard Variable, SIL OFL)를 `site/fonts/`에 번들하고 CSS는 상대 경로로 부른다.
- 화면 예산 검사 설정 `budget/playwright.config.mjs`는 프로젝트 루트 기준으로 산출물을 쓴다. `@playwright/test`는 선택적 peer다.
- 프로젝트 어댑터가 같은 이름의 참조 어댑터를 가리면 한 줄로 알린다.
