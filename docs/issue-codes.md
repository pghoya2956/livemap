# 이슈 코드

`livemap check`가 내는 문제마다 안정 코드, 대상, 근거 줄, 허용 처리가 붙는다. 이 문서가 코드의 뜻과 허용 처리의 정본이다. 코드 이름은 1.x 동안 바꾸거나 지우지 않고 더하기만 한다. 언제 원문을 고치고 언제 판정하는지는 이 코드를 받는 에이전트 절차가 정한다. 엔진은 원문과 판정 파일을 고치지 않는다.

## 출력

`livemap check`의 텍스트 출력은 1.1.1 줄 문구를 그대로 둔다. 새 코드(아래 첫 표) 중 같은 코드가 6건 이상이면 `△ tasks.ambiguous-ref 32건(단계 17): livemap check --json`처럼 한 줄로 묶는다. 괄호 안 수는 서로 다른 대상 수다. 기존 check 줄과 코드 표에 없는 코드는 묶지 않는다.

`livemap check --json`은 stdout에 JSON 하나만 낸다. 빌드 중 어댑터가 찍은 줄과 "프로젝트 어댑터가 참조 어댑터를 가림" 알림은 stderr로 간다. 종료 코드는 텍스트 출력과 같다(오류가 있으면 1).

```json
{
  "schema": 1,
  "engine": "1.2.0",
  "errors": 0,
  "warnings": 1,
  "problems": [
    {
      "level": "warn",
      "code": "tasks.questions-open-done",
      "msg": "작업 문서: 완료 작업에 닫히지 않은 잔여 질문 1",
      "subject": { "kind": "task", "id": "20260101-sample" },
      "anchors": [{ "file": "tasks/20260101-sample/spec/final.md", "line": 12, "excerpt": "| OQ-02 | 남은 질문 |" }],
      "resolutions": ["judge"],
      "judgmentDraft": { "task": "20260101-sample", "questions": { "items": [{ "id": "OQ-02", "state": null, "at": null }] } }
    }
  ]
}
```

- `problems`는 수준(error 먼저), 코드, 첫 근거 줄의 파일, 줄 순으로 정렬한다. 나머지가 같으면 check 순서를 지킨다.
- `msg`는 텍스트 출력의 기호 뒤 문구와 같다.
- `subject`는 `{ kind, id }`이고 대상이 하나로 정해지지 않는 문제(고아 목록 등)는 `null`이다. `kind`는 그래프 노드 종류 이름(`task`, `step`, `journey`, `milestone`은 로드맵 항목, `release`는 마일스톤)이나 `adapter`·`config`다.
- `anchors`는 `{ file, line, excerpt? }` 배열이다. `line`이 `null`이면 파일 단위 근거다. `excerpt`는 120 코드 포인트까지 자른다.
- `resolutions` 값: `source`(원문을 규칙대로 고침), `judge`(판정 파일), `config`(설정), `code`(프로젝트 코드), `engine`(엔진 결함 보고).
- `judgmentDraft`는 판정으로 처리할 수 있는 문제에만 있다(아래 「판정 초안」).

`livemap check --strict`는 `tasks.*`·`judgment.*` 경고를 오류로 센다. 텍스트 줄 기호가 `✗`로 바뀌고 JSON의 `level`이 `error`가 된다. 과거 작업 채우기가 끝났는지 한 번 확인할 때 쓰고, 배포를 막는 CI 잡에는 배선하지 않는다.

## 판정 초안(judgmentDraft)

처리에 `judge`가 있는 작업 문서 문제는 `judgmentDraft`를 싣는다. 판정 파일(`semantic-authoring.md` 「판정 파일」)의 모양에서 원문을 읽어야 정할 값(`at`, `as`, `state`, `planFile`)을 `null`로 둔 초안이다.

| 코드 | 초안 |
|---|---|
| `tasks.unread-definition`(표 첫 칸 결정) | `{ task, lines: [{ at: null, as: null, id }] }` |
| `tasks.unread-definition`(잔여 질문 행) | `{ task, questions: { items: [{ id, state: null, at: null }] } }`. `id`는 칸 원문의 번호 모양 그대로(`OQ-04·OQ-05` 행은 둘, `R-OQ-01`·`OQ-H2b`는 하나) |
| `tasks.unread-checklist`(계획 파일 불분명) | `{ task, planFile: null }` |
| `tasks.questions-unknown`(잔여 질문 절 없음) | `{ task, questions: { none: { at: null } } }` |
| `tasks.questions-open-done`(닫히지 않은 질문) | `{ task, questions: { items: [{ id, state: null, at: null }] } }` |
| `judgment.stale`(근거 조각 사라짐) | 낡은 판정 항목(`at: null`)과 `candidates: [{ file, line, excerpt }]`(같은 파일에서 그 번호를 가진 줄) |

`judgment.invalid`에는 초안이 없다. 파일 모양 문제는 파일 전체를, 근거 조각 문제는 그 항목만 적용하지 않으며 위반마다 한 건이다. 대상은 `{ kind: 'judgment', id: <작업 폴더> }`이고 첫 근거는 판정 파일(줄 `null`), 나머지는 근거 파일이다. `judgment.stale`이 난 판정이 맡던 규칙 문제(같은 줄의 후보, 같은 번호의 `tasks.questions-open-done`)는 다시 내지 않는다.

## 커밋 전 훅(check --staged)

`livemap check --staged`는 스테이징된 파일 중 작업 설정 `dir` 바로 아래 `<8자리 날짜>-` 작업 폴더 안 파일, 장부 파일(작업 설정 `index`), `map/judgments/*.json`만 대상으로 본다. 목록은 `git diff --cached --name-only --relative --no-renames`에서 얻는다.

- 오류로 세는 문제는 코드가 `tasks.`·`judgment.`로 시작하고 대상이 작업·장부·판정 파일이면서, 대상이 스테이징된 작업 폴더·판정 파일이거나 근거 줄이 스테이징된 대상 파일에 있는 것이다. 나머지 문제는 보이지 않는다.
- `tasks.ambiguous-ref`는 대상이 여정 단계이고 고칠 곳이 여정 파일이라 세지 않는다. 코드만 바꾼 커밋과 과거 작업의 남은 문제는 막지 않는다.
- 구조 지도(2.1.0): 선언 폴더(`architecture.dir`) 안 파일, 스킬 사본(`architecture.skillFile`), `map/config.json` 중 하나가 스테이징되면 `architecture.*`도 대상이다. 세는 것은 그 선언·설정·사본에서 고칠 수 있는 문제, 곧 처리에 `source`가 있는 코드뿐이다(2.1.1). Graphify가 정의를 놓친 `architecture.bridge-unmatched`, `architecture.table-unreached`, `architecture.graph-missing`, `architecture.graph-schema`, `architecture.out-too-long`은 선언으로 못 고치므로 `check`의 경고(`--strict`는 오류)로 남고 훅은 막지 않는다. 훅 안에서 Graphify를 돌리지 않는다.
- 대상 파일이 없거나 git 저장소가 아니면 빌드하지 않고 종료 코드 0이다.
- 출력은 문제마다 `✗ <코드> <문구>`, `처리:`, `근거:`(파일:줄과 원문 조각), `판정 초안(judgmentDraft):` 한 줄 JSON이고, 끝 줄이 `map check --staged: 오류 n (…)`와 처리 안내다. 안내는 실제로 센 문제의 종류를 따른다(2.1.2) — 작업 문서 문제를 셌으면 원문과 판정 파일을, 구조 문제를 셌으면 `map/architecture/` 선언과 `map/config.json`을 가리키고, 둘 다 셌으면 둘 다 낸다. 통과는 `map check --staged: 통과 (대상 파일 n)`, 대상 없음은 `map check --staged: 대상 없음`, git 저장소가 아니면 `map check --staged: git 저장소 아님, 건너뜀`이다. `--json`을 함께 주면 `check --json`과 같은 모양으로 낸다.
- 오류가 있으면 종료 코드 1이라 커밋이 멈춘다. 멈춘 출력을 받은 에이전트 세션이 원문을 식별자 줄 규칙대로 고치거나 판정 파일을 써서 스테이징하고 다시 커밋한다. `--no-verify`로 넘기지 않는다.

`livemap init`이 `.githooks/pre-commit`(`npx --no livemap check --staged`)을 만들고 `git config core.hooksPath .githooks`를 둔다. 이미 다른 `core.hooksPath`, 훅 관리자(`.husky`, lefthook 설정, `.pre-commit-config.yaml`), `.git/hooks/pre-commit`, 내용이 다른 `.githooks/pre-commit`이 있으면 덮지 않고 그 설정에 넣을 한 줄을 출력한다. `core.hooksPath`는 git 설정이라 클론마다 한 번 `livemap init`을 돌린다.

## 어댑터가 코드를 붙이는 법

```js
g.issue('warn', '작업 문서', '완료 작업에 닫히지 않은 잔여 질문 1', {
  code: 'tasks.questions-open-done',
  subject: { kind: 'task', id: '20260101-sample' },
  anchors: [{ file: 'tasks/20260101-sample/spec/final.md', line: 12, excerpt: '| OQ-02 | 남은 질문 |' }],
  resolutions: ['judge'],
});
```

- 세 인자 호출(1.1.0 계약)은 그대로 받고 check에서 코드 `adapter.issue`가 된다.
- 넷째 인자는 객체이고 키는 `code`·`subject`·`anchors`·`resolutions`·`judgmentDraft`만 쓴다. 모르는 키가 있으면 `throw`한다. `code`는 `<영역>.<이름>`(소문자·숫자·하이픈) 모양이어야 한다. 아래 표에 있는 코드는 표의 수준과 `level`이 같아야 한다. 형식이 틀리면 `throw`하고 그 어댑터는 failed가 된다.
- `subject`·`anchors`·`resolutions`를 빼면 `null`·`[]`·표의 처리 값이 들어간다. 표에 없는 프로젝트 코드는 처리 기본값이 `[]`다.
- 넷째 인자를 준 문제만 `graph.json`·`data.json` `issues[]`에 `code`·`subject`·`anchors`·`resolutions`(있으면 `judgmentDraft`)가 더해진다.

## 2.6.0 새 코드

어댑터가 읽지 못한 것을 `check`에 올리는 코드 셋과 캡처 파일 검사 코드 둘이다. 다섯 모두 경고이고 승격 접두(`tasks.`, `judgment.`, `architecture.`) 밖이라 `--strict`에서도 경고다. 종료 코드는 바뀌지 않는다.

어댑터 코드 셋: 2.5.1까지 `check`는 어댑터 상태 가운데 `failed`만 오류(`adapter.failed`)로 냈고, partial 반환과 `props.reading` partial, 같은 `(kind, id)`를 다시 add 해 덮어쓴 일은 `check`에 닿지 않았다. `subject`는 `{ kind: 'adapter', id: '<어댑터 이름>' }`이다. 기존 줄 순서를 지키려고 `check` 출력 맨 뒤(어댑터가 `g.issue`로 낸 문제 다음)에 어댑터 실행 순서대로 붙는다. 워크스페이스 단계가 남기는 `repo:<path>` 항목은 `repos.*` 코드가 맡아 세지 않는다. 메시지 권고와 세지 않는 경우는 `adapter-contract.md` 「못 읽은 것 알리기(2.6.0)」.

캡처 코드 둘: 빌드가 장면의 캡처 파일(`<captures.site>/<id>.jpg`)을 읽어 이슈로 남기고 `check`가 `캡처: …` 줄로 낸다. 런타임 의존을 늘리지 않으려고 해시는 `node:crypto`, 크기는 JPEG SOF 머리만 읽고 그림을 디코드하지 않는다. 바이트 대비 픽셀 수로 단색 그림을 잡는 검사는 넣지 않았다. 단색 그림의 바이트는 인코더 설정(허프만 표 최적화, 색 샘플링, 머리 크기)에 따라 달라 문턱이 인코더마다 다르다. 실측에서 Pillow 기본 설정의 단색 그림은 품질 50~100 모두 0.016~0.018 바이트/픽셀이었고, 한 프로젝트의 실제 캡처 27장(720×450)은 0.051~0.148 이었다. 차이는 세 배지만 표본이 한 프로젝트와 한 인코더뿐이고, 빈 상태 화면처럼 정상이지만 글자가 적은 그림이 그 사이에 들어올 수 있어 오탐을 가를 근거가 없다.

| 코드 | 수준 | 대상 | 처리 | 뜻 |
|---|---|---|---|---|
| `adapter.partial` | warn | 어댑터 | code·config | 어댑터가 partial 문자열을 돌려줬다. 문구는 `어댑터 일부만 읽음 <이름>: <메시지>`다. 메시지에 후보 수와 못 읽은 수를 담으라고 권한다(「후보 10 중 3 못 읽음」) |
| `adapter.reading-partial` | warn | 어댑터 | code·source | 어댑터가 실행 중에 노드 `props.reading`에 partial을 적었다. 그 값을 적은 어댑터마다 한 줄이고 필드별 수와 표본 셋을 싣는다. 엔진 연결 단계가 적는 화면 `apis`는 `router.unknown-api`가 맡는다 |
| `adapter.duplicate-add` | warn | 어댑터 | code | 같은 어댑터가 자기가 만든 노드를 출처가 다른 같은 `(kind, id)`로 다시 add 해 겹친 props 를 덮었다. 종류별 수와 표본 셋(`<kind> <id>(<첫 출처> → <다시 넣은 출처>)`)을 싣는다. 다른 어댑터의 덧붙이기, 출처 없는 참조 add, 같은 출처의 반복, 엔진 단계의 보강은 세지 않는다 |
| `capture.duplicate` | warn | 단계 | source | 서로 다른 캡처 파일 둘의 바이트(sha256)가 같고, 두 파일을 쓰는 장면의 첫 화면 라우트(`screens` 첫 항목, 없으면 파일 이름)가 겹치지 않는다. 한 장면의 그림을 다른 장면 이름으로 복사했거나 화면이 바뀌기 전에 찍힌 것이다. 같은 바이트 묶음마다 한 건이고 `subject`는 묶음의 첫 장면, 근거는 캡처 파일들이다. 한 캡처 id 를 여러 장면이 쓰는 것과 같은 첫 화면을 공유하는 장면들의 같은 그림은 세지 않는다. 캡처를 다시 찍는다 |
| `capture.too-small` | warn | 단계 | source | 캡처 JPEG 의 SOF 머리에 적힌 폭이 320 보다 작거나 높이가 200 보다 작다. 빈 뷰포트나 아이콘만 찍힌 그림이다. 파일마다 한 건이고 `subject`는 그 파일을 쓰는 첫 장면이다. 머리를 읽지 못하는 파일(JPEG 가 아님, 잘림)은 세지 않는다 |

## 2.5.1 새 코드

장면 상태와 화면 출처의 대조 코드 하나다. 1.1.1의 `step.screen-not-live`(동작 장면에 실데이터가 아닌 화면)와 `step.screen-live-early`(planned·next 장면에 동작 화면)와 짝을 이룬다. 화면을 실데이터로 잇는 커밋이 여정 파일의 단계 상태를 고치지 않아 목업으로 남은 단계를 잡는다. 장면 경고 줄 문구는 `장면은 mock인데 화면은 모두 동작: <화면 경로, …>`이고 `subject`는 `{ kind: 'step', id: '<여정>/<단계>' }`다. 승격 접두(`tasks.`, `judgment.`, `architecture.`) 밖이라 `--strict`에서도 경고다.

| 코드 | 수준 | 대상 | 처리 | 뜻 |
|---|---|---|---|---|
| `step.screen-live-late` | warn | 단계 | source | 장면은 mock인데 이은 화면이 모두 실데이터(라우터 어댑터 출처 `live`)다. 없는 라우트는 세지 않고(`step.route-missing`이 맡는다), 견본(`mock`, `mixed`)이나 정적(`static`) 화면이 하나라도 있으면 나지 않는다. 화면이 실제로 실데이터로 돌면 여정 파일의 단계 상태를 동작(live)으로 올린다 |

## 2.5.0 새 코드

화면 테마(`map/config.json`의 `theme`) 코드 하나다. `theme` 키가 없는 프로젝트에서는 나오지 않는다. `subject`는 `{ kind: 'config', id: 'theme' }`다. 화면은 틀린 값을 쓰지 않고 `auto`(OS 설정)로 그리므로 경고이고, `--strict`에서도 경고다(승격 접두 `tasks.`, `judgment.`, `architecture.` 밖). 판정 규칙은 README 「화면 테마」.

| 코드 | 수준 | 대상 | 처리 | 뜻 |
|---|---|---|---|---|
| `config.theme-invalid` | warn | 설정 | config | `theme`이 `light`, `dark`, `auto` 가운데 하나가 아니다. 빌드는 `data.json`과 `overview.json`에 `theme`을 싣지 않는다 |

## 2.4.0 새 코드

위쪽 메뉴의 바깥 링크(`map/config.json`의 `nav.links`) 코드 둘이다. `nav` 키가 없는 프로젝트에서는 나오지 않는다. 둘 다 오류라 `--strict` 승격과 무관하고, 1.2.0 새 코드처럼 6건 이상을 한 줄로 묶지 않으며, 커밋 전 훅(`check --staged`)은 세지 않는다. `subject`는 설정 키다(`{ kind: 'config', id: 'nav' }`, `nav.links`, `nav.links.<순번>`, 순번은 0부터). 문구는 순번과 까닭을 말하고 주소 값을 되풀이하지 않는다. 빌드는 통과한 링크만 `data.json`과 `overview.json`의 `navLinks`에 싣고, 통과한 링크가 없으면 그 키를 만들지 않는다. 판정 규칙은 README 「위쪽 메뉴의 바깥 링크」.

| 코드 | 수준 | 대상 | 처리 | 뜻 |
|---|---|---|---|---|
| `nav.link-invalid` | error | 설정 | config | 링크 하나를 받지 않았다. `href`가 `http://`나 `https://`로 시작하는 주소도, `./`나 `../`나 `/`로 시작해 같은 출처에 남는 상대 주소도 아니다(다른 scheme, `//`로 시작하거나 그런 경로로 풀림, 공백이나 제어 문자나 백슬래시, 호스트 앞의 `@`, 상황판 자신을 가리킴, 2048자 초과). 또는 `label`이 비었거나 보이는 글자가 없거나 16칸(전각 2칸, 그 밖 1칸)을 넘거나 제어 문자가 있다. `nav`가 객체가 아니거나 `nav.links`가 배열이 아니거나 항목이 객체가 아닐 때도 이 코드다. 문구는 걸린 글자의 자리와 코드 포인트를 적는다. 그 링크는 그리지 않는다 |
| `nav.links-too-many` | error | 설정 | config | 통과한 링크가 3개를 넘는다. 앞의 셋만 그린다. 거부된 링크는 세지 않는다 |

## 2.2.0 새 코드

여러 저장소 워크스페이스(상위 `map/config.json`의 `workspace` 키)의 코드 여덟이다. `workspace` 키가 없는 프로젝트에서는 나오지 않는다. `subject`는 저장소(`{ kind: 'repo', id: <표식의 path, 상위는 "."> }`)이거나 설정 키(`{ kind: 'config', id: 'workspace.repos' }`)다. 저장소 어긋남 넷은 표식 파일을 관리하는 하네스 스킬의 점검 스크립트와 같은 기준으로 판정하고, 그 스크립트처럼 경고로만 낸다. `repos.` 접두는 `--strict`에서도 오류로 오르지 않는다. 표식 파일을 읽지 못하면 워크스페이스가 서지 않으므로 오류다. 자식 저장소의 문제는 자식 `check`가 맡고 상위 `check`를 막지 않는다. 그래서 자식 빌드 실패는 `adapter.failed`가 아니라 경고이고, 어댑터 목록에는 `repo:<path>`가 `partial`로 남는다. 엔진은 어긋남을 고치지 않는다. 할 일은 문구 끝에 적는다.

| 코드 | 수준 | 대상 | 처리 | 뜻 |
|---|---|---|---|---|
| `repos.listed-only` | warn | 저장소 | source | 목록에만 있음: 표식 목록의 자식 폴더가 없거나 `.git`이 없다. `root.url`이 있는데 상위에 `.git`이 없을 때도 난다(`id`는 `.`). 이 머신에 자식 저장소를 연결하거나 쓰지 않는 저장소면 목록에서 뺀다 |
| `repos.disk-only` | warn | 저장소 | source | 디스크에만 있음: 상위 바로 아래 점으로 시작하지 않는 폴더가 `.git`을 가졌는데 목록에 없다(깊이 1만 본다). 목록에 더하거나 상위 폴더 밖으로 옮긴다 |
| `repos.parent-index` | warn | 저장소 | source | 상위 색인에 있음: 상위 저장소 색인에 자식 경로의 파일이나 gitlink가 있다(`git ls-files -z -- <paths>` 1회). 상위 색인에서 뺀다(`git rm -r --cached`) |
| `repos.remote-mismatch` | warn | 저장소 | source·config | 원격 불일치: 목록 `url`과 실제 `origin`이 다르다(상위 포함). `url`이 빈 항목과 git을 돌리지 못한 경우(실행 파일 없음, 5초 초과)는 건너뛰고, git은 돌았는데 `origin`이 없으면 빈 값이 목록과 달라 낸다. 목록 `url`이나 그 저장소의 `origin`을 맞춘다 |
| `repos.marker-missing` | error | 설정 | config·source | `workspace.repos`가 비었거나 그 경로에 표식 파일이 없다. 상위만 빌드한다 |
| `repos.marker-unreadable` | error | 설정 | config·source | 표식 파일에 형식 밖 줄이 있다(근거 줄에 줄 번호). 받는 줄은 빈 줄·`#` 주석, `root:`·`repos:` 절, 두 칸 `url`·`branch`, `  - path:` 항목과 네 칸 `url`·`branch`·`role`뿐이고 값의 앞뒤 따옴표 한 쌍은 벗긴다. 상위만 빌드한다 |
| `repos.child-build-failed` | warn | 저장소 | config | 자식 `map/config.json`이 깨졌거나 자식 빌드가 던졌다. 그 자식은 합치지 않고 저장소 행 `build`가 `failed`, 어댑터 목록 `repo:<path>`가 `partial`이다. 자식 설정(없으면 `workspace.children.<path>.config`)을 고친다 |
| `repos.child-engine-mismatch` | warn | 저장소 | config | 자식 `map/config.json`의 `engine`이 상위 엔진 major와 다르다. 그 자식은 자동 설정(`tasks`·`wiki`·`git`)으로 대신 읽고 저장소 행 `config`가 `auto`다. 자식 저장소의 엔진을 상위와 같은 major로 맞춘다 |

## 2.1.0 새 코드

구조 지도(Graphify 어댑터·다리·선언 대조)의 코드 열여섯이다. 기본은 경고이고 `livemap check --strict`에서 `architecture.` 접두 코드가 오류로 승격된다(`tasks.`·`judgment.`와 같다). `budget.nav-items-low`는 접두가 `budget.`이라 승격되지 않고 경고로 남는다. 소비 프로젝트의 설정값 차이가 배포를 막을 일이 아니기 때문이다. 1.2.0 새 코드처럼 6건 이상을 한 줄로 묶지 않는다. `subject`는 대상 노드(`module`·`container`·`flow`·`table`)이거나 설정 키(`{ kind: 'config', id: 'architecture.graph' }`·`architecture.lane.<층 id>`·`architecture.external.<스키마>`)다.

| 코드 | 수준 | 대상 | 처리 | 뜻 |
|---|---|---|---|---|
| `architecture.layer-violation` | warn | 모듈 | source·code | 파일 의존(`imports`)이 그 층의 `- 가져올 수 있는 층:` 허용 목록에 없다. 같은 부품 안에서 층이 둘 다 정해진 파일 사이만 판정하고 타입 전용(`typeOnly`) 링크는 뺀다. 동적 import(`deferred`)는 위반으로 세되 문구 끝에 `[동적 import]`를 붙인다(OQ-10 결정 C. 설정 `architecture.deferred: "ignore"`면 타입 전용처럼 뺀다) |
| `architecture.module-unassigned` | warn | 모듈 | source | 파일이 어느 부품 폴더(`- 폴더:`)에도 들지 않았다. 부품 폴더 안이지만 층 폴더 밖인 파일은 층 없음일 뿐 경고가 아니다 |
| `architecture.lane-empty` | warn | 설정 | source | 선언한 층의 폴더에 든 파일이 0건이다 |
| `architecture.container-unanchored` | warn | 컨테이너 | source | 우리 코드 부품의 폴더 선언이 없거나 저장소에 없다. 부품 표가 가리키는 부품 파일이 없을 때도 난다 |
| `architecture.container-undeclared` | warn | 컨테이너 | source | 그림(mermaid)에 있는 부품이 부품 표에 없다 |
| `architecture.external-undeclared` | warn | 컨테이너 | source | 바깥 상대 SQL 스키마(정의 자리 없는 남의 스키마 객체)를 `- 스키마:`로 선언한 바깥 상대 부품이 없다. 화면은 "선언 없음"으로 그린다 |
| `architecture.diagram-unreadable` | error | 설정 | source | `README.md`가 없거나 `flowchart LR`·`TD`로 시작하는 mermaid 그림을 못 읽었다 |
| `architecture.duplicate-id` | error | 컨테이너 | source | 부품·층·흐름 id가 겹친다(층 id는 종류 층 이름 `screen`·`api`·`function`·`table`·`auth`와도 겹칠 수 없다). 부품·층 폴더가 같은 깊이로 겹칠 때도 같은 급이다 |
| `architecture.flow-step-missing` | error | 흐름 | source·code | 흐름의 `- 단계:`가 여정에 없거나 `- 지나는 곳:` 좌표에 맞는 노드가 없다 |
| `architecture.flow-broken` | warn | 흐름 | source·code·judge | 이어진 두 좌표 사이에 엣지가 없거나 추정(`INFERRED`) 엣지뿐이다. 같은 종류 좌표(함수 → 함수)는 직접 엣지만 보고, 종류가 다르면 파일·화면·API 자리 묶음 사이 엣지를 본다. 변수를 넘기는 호출은 Graphify가 `indirect_call`로만 잡으므로 사람이 판정 파일로 채운다 |
| `architecture.graph-schema` | error | 설정 | engine·config | `graph.json` 최상위 키 여섯(`directed`·`multigraph`·`graph`·`nodes`·`links`·`hyperedges`)이나 반드시 있는 노드 필드 여섯(`id`·`label`·`community`·`community_name`·`file_type`·`source_file`)·링크 필드 여덟(`source`·`target`·`relation`·`confidence`·`confidence_score`·`source_file`·`source_location`·`weight`)이 없다. 반쯤 읽은 그래프로 노드를 싣지 않는다 |
| `architecture.bridge-unmatched` | warn | 설정 | code·config | 다리가 짝을 못 찾았다: DB 함수가 닿는(`touches`) 테이블인데 Graphify 에 정의 자리가 없어 livemap 만 아는 테이블이다. 대상은 그 `table` 노드, 문구에 `touches` 수. Graphify 의 SQL 추출이 놓친 자리이거나 migration 밖에서 만든 테이블이다 |
| `architecture.table-unreached` | warn | 설정 | code·config | Graphify 정의 자리가 있는 테이블인데 어떤 DB 함수도 닿지 않는다. 죽은 테이블이거나 내부 전용 테이블이다 |
| `architecture.graph-missing` | warn | 설정 | config | 설정 `architecture.graph`(기본 `graphify-out/graph.json`)의 Graphify 그래프 파일이 없다. `graphify` 어댑터는 `partial`로 보고하고 빌드 종료 코드는 0이다. 다리 단계는 새 다리 없이 기존 사슬만 세고, 화면은 부품과 기존 사슬 두 층까지 그린다. 프로젝트 루트에서 `uvx --from "graphifyy[sql]" graphify update .` 을 돌려 만든다 |
| `architecture.skill-stale` | warn | 설정 | source | 커밋된 스킬 사본(`architecture.skillFile`)이 없거나 frontmatter 다음 본문이 지금 생성물 `map/.out/architecture.md`와 다르다(생성 시각은 비교에서 뺀다). `livemap build` 뒤 사본을 커밋한다. 사본이 스테이징되면 `--staged`가 오류로 센다 |
| `architecture.out-too-long` | warn | 설정 | config | `map/.out/architecture.md`가 상한(`architecture.outLimit`, 기본 8,000바이트)을 넘었다. `sequenceDiagrams`가 `"fit"`이면 상한 안에서 기능별 sequenceDiagram을 줄인 뒤에도 넘은 것이다 |
| `budget.nav-items-low` | warn | 설정 | config | `budget.navItems`가 엔진 내비 수(`src/check.mjs`의 `NAV_ITEMS`)보다 작다. 2.4.0부터는 엔진 내비 수에 그리는 바깥 링크 수(`nav.links` 가운데 통과한 것, 3개까지)를 더한 값이 문턱이다. 예산 검사가 실패하기 전에 까닭을 보인다. `--strict`에서도 경고다 |

## 1.2.0 새 코드

| 코드 | 수준 | 대상 | 처리 | 뜻 |
|---|---|---|---|---|
| `tasks.unread-definition` | warn | 작업 | source·judge | 스펙 final 표 첫 칸의 DEC 번호, 잔여 질문 절에서 첫 칸이 번호 하나가 아닌 행 |
| `tasks.unread-checklist` | warn | 작업 | source·judge | 계획 파일이 없는 작업에 체크박스를 가진 루트 md가 둘 이상 |
| `tasks.stage-unknown` | warn | 작업 | source | 진행·대기 작업에 파이프라인 문서가 없음 |
| `tasks.questions-unknown` | warn | 작업 | source·judge | 스펙 final에 잔여 질문 절이 없음 |
| `tasks.questions-open-done` | warn | 작업 | judge | 완료 작업의 잔여 질문 행이 계획 항목으로 닫히지 않음 |
| `tasks.index-section-unknown` | warn | 장부 | source | 표시어가 없는 절에 작업 링크 행이 있음 |
| `tasks.ambiguous-ref` | warn | 단계 | source | 여정 refs 번호를 정의한 작업이 둘 이상 |
| `judgment.invalid` | error | 판정 파일 | judge | JSON·스키마 위반, 없는 파일·폴더, 조각을 가진 줄이 여럿, 번호 없는 근거 줄 |
| `judgment.stale` | warn | 판정 파일 | judge | 근거 조각을 가진 줄이 원문에 없음 |
| `router.unknown-api` | warn | 화면 | code·config | 리터럴 경로에 맞는 API 노드가 없음 |
| `router.hookapi-redundant` | warn | 설정 | config | hookApi 항목이 리터럴로도 연결됨(지워도 됨), 설정 키 하나에 한 건 |
| `router.hookapi-only` | warn | 설정 | code·config | hookApi로만 연결되는 항목, 설정 키 하나에 한 건 |
| `journey.api-not-observed` | warn | 단계 | source·code | 여정 `apis`에 있으나 어느 화면에서도 관측되지 않음 |

## 1.3.0 새 코드

로드맵 선행의 흐름을 보는 경고 두 건이다. 문장은 `data.json`의 `roadmap[].problems`에 실리고 로드맵 화면 카드의 경고 줄로 보인다. `check`는 둘 다 경고(`△`)로 내므로 CI를 막지 않는다. 판정 규칙은 로드맵 화면 트리(`ui/lib/tree.js`)와 같다. 1.2.0 새 코드처럼 6건 이상을 한 줄로 묶지 않는다.

| 코드 | 수준 | 대상 | 처리 | 뜻 |
|---|---|---|---|---|
| `roadmap.dep-cycle` | warn | 로드맵 항목 | source | 선행이 돌고 돌아 자기에게 되돌아온다. 순환에 든 항목마다 `선행 순환: {id} → {id} → …`(자기에서 시작해 선행 → 후속 방향으로 돌아오는 가장 짧은 경로). 순환 항목을 선행으로 가진 뒤쪽 항목에는 싣지 않는다 |
| `roadmap.milestone-backward` | warn | 로드맵 항목 | source | 마일스톤 절이 있을 때 선행이 항목보다 오른쪽 열(마일스톤 절 순서, 미배정·없는 id는 맨 오른쪽)에 있다. 엣지마다 항목 쪽에 `마일스톤 순서 역행: {선행 id}({마일스톤}) → {항목 id}({마일스톤})`. `{마일스톤}`은 마일스톤 id이고 미배정이면 `마일스톤 없음`이다. 고치는 방법은 둘이다 — 파일에서 마일스톤 절 순서를 바꾸거나, 그 항목의 선행을 고친다 |

## 1.1.1 check 줄의 코드

문구는 1.1.1과 같다. 괄호 안 문구는 줄의 앞부분이다.

| 코드 | 수준 | 대상 | 처리 | 뜻 |
|---|---|---|---|---|
| `adapter.failed` | error | 어댑터 | code·engine | 어댑터가 throw함("어댑터 실패 …") |
| `adapter.issue` | 어댑터가 정함 | 어댑터 | — | 어댑터가 코드 없이 `g.issue` 세 인자로 낸 문제 |
| `floor.below` | error | 설정 | code·config·engine | 노드 수가 `floors` 바닥값 미만("바닥값 미달 …") |
| `journey.duplicate-id` | error | 여정 | source | 여정 id 중복 |
| `journey.no-steps` | error | 여정 | source | 여정에 장면 없음 |
| `journey.actor-unknown` | warn | 여정 | source | 여정·장면 배우가 배우 사전에 없음 |
| `journey.subtype-unknown` | warn | 단계 | source | 단계의 `하는 사람`이 역할 파일 `## 하위 유형` 표에 없음(2.0.0, md 정본) |
| `semantic.empty` | error | 설정 | config·source | 설정 `semantic`이 있는데 여정이 0건(읽기가 조용히 비었을 때 막는다) |
| `step.no-test` | error | 단계 | source | 동작·목업 단계에 지나는 검사가 없음. 대응표 `noTest`에 이유를 적으면 면제(2.0.0) |
| `tests.route-not-in-journey` | warn | 검사 | source | 검사가 지나는데 어느 단계에도 없는 화면(2.0.0) |
| `journey.handoff-missing-step` | error | 단계 | source | 단계의 `**넘김**`이 가리키는 단계 ID가 없음(2.0.0) |
| `journey.handoff-unpaired` | warn | 단계 | source | 받는 역할 파일의 `## 넘겨받는 일`에 그 단계가 없음(2.0.0) |
| `journey.start-unknown` | error | 여정 문서 | source | 파일 머리·하위 유형 표의 `시작 지점`이 단계 ID가 아님(2.0.0) |
| `journey.doc-changed-after-review` | warn | 여정 문서 | source | 역할 파일이 `사용자 확인` 날짜 뒤에 바뀜(2.0.0) |
| `tests.tag-unknown` | warn | 검사 | source | 브라우저 검사의 단계 태그가 여정에 없는 단계를 가리킴 |
| `step.duplicate-id` | error | 여정 | source | 한 여정 안에서 장면 id 중복 |
| `step.intent-empty` | warn | 단계 | source | 장면 intent 비어 있음 |
| `step.route-missing` | error | 단계 | source·code | 장면이 가리키는 라우트 없음 |
| `step.ref-unresolved` | error | 단계 | source | 장면 refs 번호를 정의한 작업 없음(참조 미해결) |
| `step.screen-not-live` | error | 단계 | source·code | 장면은 동작인데 화면이 실데이터가 아님 |
| `step.screen-live-early` | warn | 단계 | source | 장면은 planned·next인데 화면은 동작 |
| `step.no-evidence` | error | 단계 | source·code | 동작 주장에 관측 근거 없음 |
| `step.review-stale` | warn | 단계 | source | 장면 확인일 뒤 화면 변경(확인 필요) |
| `step.warning` | 문구에 따름 | 단계 | source | 위 규칙에 맞지 않는 장면 경고 문구(대체 코드) |
| `step.unknown-status` | error | 단계 | source | 장면 상태 어휘가 아님 |
| `step.planned-has-screen` | warn | 단계 | source | planned 장면에 화면이 있음 |
| `step.capture-missing` | warn | 단계 | source | 장면 캡처 파일 없음 |
| `roadmap.duplicate-id` | error | 로드맵 항목 | source | 로드맵 id 중복 |
| `roadmap.scene-missing` | error | 로드맵 항목 | source | 항목이 가리키는 장면 없음 |
| `roadmap.task-missing` | error | 로드맵 항목 | source | 항목이 가리키는 작업 폴더 없음 |
| `roadmap.dep-missing` | error | 로드맵 항목 | source | 선행 항목 없음 |
| `roadmap.unknown-status` | error | 로드맵 항목 | source | 항목 상태 어휘가 아님 |
| `roadmap.milestone-missing` | error | 로드맵 항목 | source | 항목이 가리키는 마일스톤 없음 |
| `roadmap.problem` | error | 로드맵 항목 | source | 위 규칙에 맞지 않는 로드맵 오류 문구(대체 코드) |
| `roadmap.running-no-task` | warn | 로드맵 항목 | source | 진행인데 작업 폴더가 없음 |
| `roadmap.running-no-milestone` | warn | 로드맵 항목 | source | 진행인데 마일스톤 없음 |
| `roadmap.running-open-deps` | warn | 로드맵 항목 | source | 진행인데 선행 미완 |
| `milestone.no-id` | error | 마일스톤 | source | 마일스톤 id 없음 |
| `milestone.duplicate-id` | error | 마일스톤 | source | 마일스톤 id 중복 |
| `milestone.unknown-status` | error | 마일스톤 | source | 마일스톤 상태 어휘가 아님 |
| `milestone.bad-date` | error | 마일스톤 | source | 완료일·목표일 날짜 형식 |
| `milestone.problem` | error | 마일스톤 | source | 위 규칙에 맞지 않는 마일스톤 오류 문구(대체 코드) |
| `milestone.done-open-items` | warn | 마일스톤 | source | 완료인데 미완료 항목 |
| `milestone.all-items-done` | warn | 마일스톤 | source | 항목이 모두 완료인데 상태가 완료 아님 |
| `milestone.running-items` | warn | 마일스톤 | source | 다음·대기·이후인데 진행 항목이 있음 |
| `milestone.no-items` | warn | 마일스톤 | source | 묶인 항목 없음 |
| `milestone.completed-on-mismatch` | warn | 마일스톤 | source | 완료일과 상태가 맞지 않음 |
| `milestone.warning` | warn | 마일스톤 | source | 위 규칙에 맞지 않는 마일스톤 경고 문구(대체 코드) |
| `milestone.multiple-running` | warn | 마일스톤 | source | 진행 마일스톤이 둘 이상 |
| `orphan.screens` | warn | 화면 | source | 여정에 없는 화면 |
| `orphan.apis` | warn | API | code·source | 어느 화면도 부르지 않는 API |
| `orphan.tests` | warn | 검사 | code | 라우트·API에 붙지 않는 검사 |
| `deploy.behind-unknown` | warn | 배포 | config | 배포 sha가 main 이력에 없어 뒤처짐을 계산하지 못함 |
