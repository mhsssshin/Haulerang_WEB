# Improvements & Backlog

로롱(AI)이 게임 검수·트렌드 분석 중 발견한 버그, 품질 저하 요소, 타 게임 벤치마크 아이디어를 적립하는 파일입니다. Claude Code로 개발하거나 스토어를 갱신할 때 참고용으로 읽고, 항목을 처리하면 `✅ 반영 완료`로 옮겨 날짜와 커밋을 남깁니다.

- 형식: `- **[P1]** 한 줄 제목 — 증상·근거 → 원하는 결과. (발견 YYYY-MM-DD)`
- `P1` 심사 반려·이탈로 이어지는 것 / `P2` 체감 품질 / `P3` 있으면 좋은 것
- 확실한 근거가 있는 사실만 적고, 직접 확인하지 않은 추정은 "확인 필요"로 표시합니다. 같은 내용은 중복으로 적지 않습니다.

## 🐛 버그 / 품질 저하 (Bugs & Quality Issues)

- **[P1] 업로드 전 오너 확인 3건** — 에이전트가 할 수 없는 것만 남음: ① 실기기(Android Chrome·iOS Safari) 15분 점검(`docs/QA_CHECKLIST.md` §D), ② Poki "Koala Bros Bash"(부메랑+과일) 유사성 육안 확인(`store_assets/listing.md` 이름 재확인 로그), ③ T17 2차 튜닝에서 에이전트가 정한 기획 기본값 검토(`docs/BALANCE.md` §7a: Fetch 광고 보상 200%(PRD D2), 귀환 당김 2배·질량 무관, PERFECT 코인 ×1.2, 연쇄 ×(1+0.08n) 상한 2.0, 유물 질량 0.15 등 — 각각 데이터 한 줄이라 되돌리면 `npm run balance`가 영향을 보여 줌). → 세 가지 확인 후 업로드. (발견 2026-12-15)

## ✨ 재미·트렌드 아이디어 (Fun & Benchmark Ideas)

_아직 등록된 항목이 없습니다._

## 🎨 스토어 에셋 / QA 개선 (Store & QA Polish)

_아직 등록된 항목이 없습니다._

## 🏆 Supabase 공용 선택형 리더보드 연동 (`game_slug: 'haulerang'`)

> **Claude Code 작업 지시**: 아래 스펙대로 이 게임에 **선택형 온라인 리더보드**를 구현한다. `public.leaderboards`는 로댕동 게임 여러 개가 함께 쓰는 공용 테이블이므로 `game_slug`는 항상 `'haulerang'`만 사용한다. 새 테이블·새 Supabase 프로젝트·비밀 키(`service_role`, `sb_secret_…`)는 만들거나 넣지 않는다.

### 연결 정보

| 항목 | 값 |
| --- | --- |
| Project URL | `https://waevdbksckdgdnazmtkl.supabase.co` |
| REST Endpoint | `https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards` |
| Publishable Key | `sb_publishable_B2SaieIHhmnwywknUGgorA_pkfm-Fwh` |

- 모든 요청 헤더: `apikey: sb_publishable_B2SaieIHhmnwywknUGgorA_pkfm-Fwh`, `Authorization: Bearer sb_publishable_B2SaieIHhmnwywknUGgorA_pkfm-Fwh` (클라이언트 공개용 publishable 키).
- 조회(GET): `?select=nickname,score,wave,created_at&game_slug=eq.haulerang&order=score.desc,created_at.asc&limit=20` (쿼리 값은 `URLSearchParams`로 인코딩).
- 등록(POST): `Content-Type: application/json`, `Prefer: return=minimal`, 본문 `{"game_slug":"haulerang","mode":"default","nickname":"...","score":1234,"wave":0}` → 성공 시 HTTP 201. `id`·`created_at`은 보내지 않는다(DB 자동 생성).
- 예시:

```js
const BASE = 'https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards';
const KEY = 'sb_publishable_B2SaieIHhmnwywknUGgorA_pkfm-Fwh';
const HEAD = { apikey: KEY, Authorization: `Bearer ${KEY}` };

// Top 20
const q = new URLSearchParams({
  select: 'nickname,score,wave,created_at',
  game_slug: 'eq.haulerang',
  order: 'score.desc,created_at.asc',
  limit: '20',
});
const res = await fetch(`${BASE}?${q}`, { headers: HEAD }); // 200 → [{ nickname, score, wave, created_at }, ...]

// 등록
await fetch(BASE, {
  method: 'POST',
  headers: { ...HEAD, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
  body: JSON.stringify({ game_slug: 'haulerang', mode: 'default', nickname, score, wave: 0 }),
}); // 201 → 성공
```

### 테이블 스키마 (`public.leaderboards`)

| 컬럼 | 타입 | 기본값 | 이 게임에서 |
| --- | --- | --- | --- |
| `id` | `int8` PK (auto-increment) | — | 자동 |
| `created_at` | `timestamptz` | `now()` | 자동 |
| `game_slug` | `text` | — | **`'haulerang'` 고정** |
| `mode` | `text` | `'default'` | `'default'` 고정 |
| `nickname` | `text` | — | 1~20자 (trim 후) |
| `score` | `int8` | `0` | 런 점수 = `Summary.runBank` |
| `wave` | `int4` | `0` | 웨이브 없음 → `0` |

### RLS 권한

- `SELECT`: `public` 허용 (누구나 조회)
- `INSERT`: `public` 허용 (누구나 등록)
- `UPDATE` / `DELETE`: 정책 없음 → **불가**. 등록한 행은 수정·삭제할 수 없으므로 런당 1회만 INSERT하고 클라이언트에서 입력을 검증한다.

### 크레이지게임즈 심사 규정 (필수)

1. **선택형 등록** — 런 종료(RUN_SUMMARY) 때만 등록 폼을 보여 주고, 원하는 유저만 닉네임(1~20자)을 입력해 등록하거나 **건너뛰기(Skip)** 할 수 있다. 닉네임을 입력해 제출하기 전에는 아무것도 전송하지 않는다. 마지막에 쓴 닉네임은 `localStorage`(예: `haulerang.lb.nick`)에 기억해 다음에 미리 채워 준다. 이메일·소셜 등 외부 로그인 UI는 넣지 않는다.
2. **순위표 조회** — 타이틀(READY) 화면과 RUN_SUMMARY 결과 화면에서 Top 랭킹(`score` 내림차순)을 볼 수 있는 UI를 둔다. 데스크톱 1280×720, 모바일 세로(390×844)·가로(844×390)에서 레이아웃 겹침·넘침이 없어야 한다.
3. **오프라인/오류 폴백** — CrazyGames `window.CrazyGames.SDK.game.isOfflineMode`가 `true`이거나(`init()` 이후 확정되는 불리언), 네트워크 단절(`navigator.onLine === false`), 요청 실패(비 2xx·타임아웃) 시 게임이 멈추거나 콘솔 에러를 내지 않고 **로컬 최고 기록만** 표시한다. 리더보드 요청 때문에 게임 루프·결과 화면이 기다리면 안 된다.
4. **고지 문구** — 등록 폼 아래에 "닉네임과 점수만 선택적으로 저장됩니다." 같은 짧은 안내를 EN/KO로 넣는다.

### 데이터 매핑

- `game_slug`: `'haulerang'` / `mode`: `'default'` / `wave`: `0`
- `score`: RUN_SUMMARY의 `Summary.runBank` — 그 런에서 은행에 넣은 코인 합계(정수, `Math.max(0, Math.round(...))`).
- 로컬 최고 기록: `save.stats.bestRunBank`(이미 저장 중) — 오프라인 폴백과 "내 최고" 표시에 그대로 사용.
- 등록 기회: RUN_SUMMARY에 들어온 런당 딱 1회. 같은 `summary`(런)에서 결과 화면이 다시 그려지거나 `throwAgain()`/`openWorkshop()` 후 돌아와도 두 번 등록할 수 없게 막는다(등록·건너뛰기한 `Summary` 객체 참조 또는 런 ID를 기억). READY에서 `openWorkshop()`으로 끝낸 런은 RUN_SUMMARY가 없으므로 등록을 묻지 않는다.
- 검증: 닉네임은 `trim()` 후 1~20자(제어문자 제거, 20자 초과는 자르거나 거절), 빈 값이면 등록 버튼 비활성. 점수는 0 이상의 안전한 정수. 클라이언트 점수라 위조 가능하지만 서버 검증이 없으므로 별도 우회 시도 없이 주석으로 남긴다.

### 구현 가이드 (이 저장소 기준)

- **네트워크 모듈**: `src/leaderboard.ts`에 상수(`BASE`, `KEY`, `GAME_SLUG`), `fetchTop(limit = 20)`, `submitScore({ nickname, score })`, 오프라인 판정을 둔다. 모든 `fetch`는 `AbortController`로 3~4초 타임아웃을 걸고 `try/catch`로 감싸 실패 시 throw하지 않고 `{ ok: false }` 같은 값만 돌려준다(콘솔은 `console.warn` 한 줄까지만).
- **오프라인 판정**: `src/sdk/sdkTypes.ts`의 `SdkLike.game`에 `isOfflineMode?: boolean`을 추가하고(값은 `SDK.init()` 후에만 유효), `CrazyGamesAdapter`에 `get offline()`을 노출한다. `offline || navigator.onLine === false || sdkEnv === 'stub'/'local'/'disabled'`이면 요청 자체를 하지 않고 로컬 기록만 보여 준다. `?nosdk=1` 테스트에서도 외부 요청이 나가지 않게 한다.
- **순위표 UI**: `src/ui/Leaderboard.ts` DOM 컴포넌트를 `Panels.ts`·`Workshop.ts`와 같은 스타일로 추가.
  - READY: 기존 플로팅 버튼(주문·공방·부메랑 상점) 옆에 "🏆 랭킹" 버튼 → 패널에 Top 20(순위·닉네임·점수), 내 로컬 최고(`save.stats.bestRunBank`), 닫기. 로딩 중 문구 / 실패 시 "지금은 불러올 수 없어요 · 내 최고 기록: N" 폴백.
  - RUN_SUMMARY: 버튼 줄 근처에 등록 폼(닉네임 입력 `maxlength=20`, 저장된 닉네임 미리 채움, [등록] [건너뛰기], 고지 문구). 등록 성공 시 "등록 완료!" 표시 후 폼 닫기, 실패 시 "온라인 등록에 실패했어요. 기록은 기기에 남아 있어요." 후 건너뛰기와 똑같이 게임 진행에 지장 없이. 건너뛰기·등록 후 같은 런에서 폼이 다시 뜨지 않는다.
- **문자열**: `src/game/data/locales.ts`의 `en`·`ko`에 키 추가(하드코딩 금지, AGENTS §3). 예: `lb.title`, `lb.rank`, `lb.nick`, `lb.submit`, `lb.skip`, `lb.notice`, `lb.loading`, `lb.offline`, `lb.sent`, `lb.fail`, `lb.myBest`, `lb.empty`.
- **레이아웃**: 데스크톱 1280×720과 모바일 세로·가로 스크린샷 확인, 기존 `hr-*` 모달의 최대 높이·스크롤을 재사용해 겹침을 막는다.
- **릴리스 체크 주의**: `scripts/zip_release.mjs`의 `pathProblems()`는 SDK URL과 w3.org 외의 모든 `https?://` 문자열을 오류로 잡는다. Supabase URL을 허용 목록에 추가해야 `npm run release`가 통과한다(예: `SDK_URL` 옆에 `const LEADERBOARD_URL = 'https://waevdbksckdgdnazmtkl.supabase.co/rest/v1/leaderboards'`를 두고 둘 다 허용). 번들에 URL 문자열이 쪼개지거나 중복 표기되지 않게 확인한다.
- **테스트**: `npm test`에 단위 테스트 추가 — 닉네임 검증(1·20·21자, 공백만, 제어문자), 점수 정수화, 오프라인·타임아웃·비 2xx에서 throw 없음, 같은 런 중복 등록 방지. e2e에서 `?nosdk=1`일 때 외부 요청 0건인지, Skip으로 진행되는지, 실패 시 콘솔 에러 없이 폴백 문구가 뜨는지 확인. 기존 `npm test`·`test:e2e`·`typecheck` 전부 통과 유지.
- **금지**: UPDATE/DELETE 요청, 다른 `game_slug` 사용, 테이블·RLS 변경, 로그인 UI, 등록 강제(스킵 불가), 게임 진행을 막는 동기 대기, 시작 시 자동 등록.

## ✅ 반영 완료 (Done)

- **[P2] 부메랑 상점 유물 칩 글자가 옆 칩 위로 넘쳐 겹침 (E28)** — 5칸 유물 칩이 `white-space: nowrap`이라 'Golden Weathervane'이 칩 밖으로 나와 이웃 칩 글자와 겹쳤고, e2e E28(800×450·1920×1080·800×450 mobile)이 실패했습니다. 칩 안쪽 글상자에 `min-width: 0`과 말줄임을 주고, 넓은 상점(컨테이너 950px 이상)에서는 이름이 두 줄로 감싸 보이게 했으며, 칩에 마우스를 올리면 전체 이름·효과가 툴팁으로 나옵니다. 검증: `npm test` 111/111, `ONLY='^E28$'` PASS(세 해상도 모두 `over:[]`·`painted:true`), 1280×720·800×450·844×390·390×844 스크린샷 확인. (2026-12-18)

- **[P1] 상승·하강기류, 첫 안내, 부메랑 15종·상점, 유물의 힘, 상한 확장 (오너 요청 2026-12-18)** — ① 기류: 돌풍·상승 고리·협곡 기둥이 부메랑을 화면 크게 밀어 올리고 끌어내림, 화살표 기둥·흔들림·바람 소리. ② 들어오면 Pip 옆 말풍선 "꾹 눌러 당겼다가 놓으세요!"와 시범 손가락(세션 첫 투척까지). ③ 부메랑 3종 → 15종, 종류마다 다른 비행 효과. ④ 공방에서 분리된 부메랑 상점(그림·효과·구매·장착, 살 수 있으면 빨간 점). ⑤ 유물마다 영구 효과 + 회수 연출. ⑥ 업그레이드 상한 각 +4레벨, 전부 만렙 약 2.8시간 → 5.8시간, 밸런스 19/19. ⑦ 이슬 수확 날의 과일 ×1.2가 실제로 적용되지 않던 버그 수정.

- **[P1] 로딩 화면·모달 UI·초반 안내·폰트 (오너 요청 2026-12-17)** — ① 로딩: 스크립트가 오기 전부터 보이는 화면(제목·Pip·부메랑), 바는 CSS transform이라 로딩 중에도 멈추지 않음, SDK 태그 `async`(ADR 0003). ② 모달 6종: 제목 띠·아이콘·요약 타일·목표 진행 바, 강화마다 쉬운 설명, 놓친 이유 + 해결 팁, 일시정지에 조작법, 살 수 있는 강화가 있으면 공방 버튼에 빨간 점. ③ 초반 5투척: 누르기→놓기→잡기 단계 표시, 누르는 손, 파워 게이지(PRD에 있었으나 미구현), 장갑에 좁혀지는 고리, "잡아야 내 것" 말풍선. ④ 폰트: Fredoka + Jua(OFL) 서브셋 내장. 첫 시작 2.7–2.9초(한도 3초, 저속망·한국어). 검증: `npm test` 99/99, e2e 47/47, `store:check` OK. (2026-12-17, `98d2633` `197ca0a`)

- **[P1] 인게임 캐릭터·배경·소품 일러스트 스타일 전면 교체 (`docs/art_reference_cover.png` 수준)** — `sim`·데이터 밸런스는 그대로, 렌더만 교체(바이옴 하늘색 조정). ① Pip: 레퍼런스 키아트에서 딴 머리·장갑·스카프·꼬리 + 새로 그린 몸통·표정(웃음·깜빡임·실망)의 다층 컷아웃으로 대기·와인드업·투척·캐치·실망 포즈. ② 바이옴별 하늘·구름·원경/중경/지면 띠, 나무·풍차·등대·절벽·협곡·구름섬, 부메랑 3종·수집물을 같은 톤으로 교체(`scripts/art/` → `src/assets/*.webp`, ADR 0002). ③ 커버 3종 일러스트 키아트(제목만)·프리뷰 영상 2편 재녹화(16.8 / 16.7초, 무음)·단일 HTML 재빌드(1.75 MB). 성능: 전체 아트를 첫 청크에 넣으니 콜드 로드가 8.3초 → 절반 크기 세트를 먼저 싣고 고화질은 비행 사이에 교체해 2.5초(한도 3초), 렌더 평균 1.4–1.5 ms. 검증: `npm test` 97/97, e2e 46/46, `store:check` OK. (2026-12-17, `e5060f9` `ca95149`)

- **[P1] 인게임 비주얼·UI 아케이드 퀄리티 업그레이드** — `sim`·데이터·밸런스는 그대로, 렌더·UI만 교체. ① 월드: 태양 글로우·햇살, 입체 구름, 능선 림라이트, 잔디·흙 질감, 나무·풍차·등대·바위 음영, 제트 기류 바람 줄기(`src/render/paint.ts`·`scenery.ts` 신설). ② Pip 털 음영·고글 반사·가죽 글러브·꼬리 고리, 부메랑 3종 우드/메탈/깃털 질감·광택·스우시 궤적, 수집물 그라데이션·광택(공중 아이템도 짐 스택과 같은 아이콘). ③ 크림/우드 카드, 골드/그린 베벨 버튼, 모달이 열리면 캔버스 HUD를 그리지 않고 배경을 어둡게 처리해 코인·자물쇠 숫자 겹침 해결. 성능: 첫 구현에서 큰 그라데이션이 매 프레임 그려져 E24 7건이 실패 → 하늘을 바이옴별로 한 번만 굽도록 바꿔 해결(헤드리스 1920×1080 과수원 22fps → 37fps). 바이옴을 넘을 때 배경 첫 사용으로 47–63ms 멈칫하던 것은 READY 화면에서 미리 준비해 비행 중 최대 13ms로 해결(READY 1.5초 이상 기준). e2e 도우미 `throwAnd`는 느린 프레임에 기대던 대기를 CAUGHT 종료까지 기다리게 수정(판정 조건 변경 없음). 검증: `npm test` 96/96, e2e 46/46, 8해상도 스크린샷 갱신, bench step 1.88µs·Predict 204µs, 소크 p95 3.3–3.8ms, 단일 HTML 146.3KB(zip 49.3KB). 커버 3종(부메랑이 보이도록 짐 4개 → 2개)·프리뷰 영상 2편(16.8/16.7초·무음·7.2/5.8MB) 새 아트로 갱신, `store:check` 통과. (2026-12-15, `05fea1d`)

- **[P1] 밸런스 19/19 (T17 2차 튜닝)** — 1차 11/19에서 남은 구조 문제 4건을 기본값으로 결정하고 재튜닝: ① 유물 5 ≈ 올맥스 → 팔 7–11레벨이 거리를 맡고 비용 곡선을 초반 평탄·후반 급경사로(`exp` −0.8, `geo` 1.70, 총 696,074): 유물 5는 지출의 49 %에서, 올맥스는 43분 뒤. ② 후반 던지기 57초 → 귀환 당김 ×2·질량 무관, 나갈 때 √m, `maxVx` 2,550, 귀환 중 스핀 소진도 STALL: p50 39.6초·90초 캡 미도달(최대 5,086틱). ③ 광고 이득 −1 % → Fetch 광고 보상 2배(데이터에 있던 `recoverFraction` 연결, 버튼 문구도 실제 지급액): 12 % 단축. ④ 숙련 캐치 0.81 → §8에 적혀 있던 look-ahead 플래너(복제본 시뮬레이션)를 숙련 봇에 구현 + 후반 처짐 완화: 0.93. 결과: 유물 6.3/25.5/40.5/75.7/123.1분, 올맥스 166분, 캐치 0.79/0.65/0.93, 리포트 해시 `8300bcfe66810622` 2회 동일·66초. 검증: `npm test` 96/96, e2e 46/46, bench step 1.87µs·Predict 204µs, 릴리스 44.2KB, 커버·영상 재녹화. (2026-12-15, `4332b2d`)

- **[P1] 리텐션·밸런스·릴리스·스토어 에셋 (M5 T16–T17 · M6 T18–T19)** — `T16`: 데일리 바스켓(7일 스트립·2× 보상형)·주문 18종(하루 3개·무료 리롤 1회)·오늘의 바람·상황별 힌트 7종. `T17`: 밸런스 봇 5종(casual·reasonable·skilled·noAds·ads)이 실제 sim+경제로 50시드 경력을 돌림(8 워커 23초, 리포트 해시 결정적), 업그레이드 비용 곡선(exp +0.5, geo 1.22)·sagK 400→220 재튜닝으로 6/19 → 11/19(나머지는 위 P1). `T18`: 릴리스 zip 2파일 44KB + 포털용 **단일 index.html**(스크립트 인라인, `release/haulerang-web-v0.0.1-single.zip`), 4× CPU·저속망 콜드 로드 첫 gameplayStart 1.16초, 바이옴별 60초 소크 p95 1.9–2.1ms·힙 +0.4MB, QA 체크리스트 증빙. `T19`: 실제 게임 화면으로 만든 커버 3종(제목만, Fredoka OFL)·프리뷰 영상 2편(16.9초·무음·5–6MB·첫 프레임=커버 SSIM 0.99)·`store_assets/listing.md`(이름 재확인 로그). 검증: `npm test` 96/96, e2e 44/44(1,027초), bench step 2.0µs·Predict 230µs. (2026-12-15, `78f31f7` `5f73e87` `6e7e5c2` `04c3a8e`)

- **[P1] 광고·SDK·반응형 QA 완료 (M4 T14–T15)** — `T14`: 미드게임 광고·보상형(Fetch!·Double Run·Tailwind)·SDK 컨텍스트 및 광고 안전 규칙(`adStarted` 음소거·`adError` 폴백·`ads-off` 안내) 구현. `T15`: CrazyGames 8개 해상도 반응형 QA(`docs/screens/qa/*.jpg`)·바이옴별 60초 소크(`p95 2.0–2.1 ms`)·HUD 겹침 검사 완료. 검증: `npm test` 86/86, e2e 42/42 통과. (2026-12-15, `f9ef356` `21920dd`)

- **[P1] 입금·Run Summary·공방·저장·설정 (M3 T11–T13)** — T11: 잡으면 입금(거리·물건·PB·PERFECT·클러치·연쇄 ×3 상한·오늘의 바람·안개 ×0.25·첫 캐치 최소 20), 놓치면 0·연쇄 리셋·Run Summary(런 입금, 떨어뜨린 짐, 최고 연쇄, 거리, 원인 한 줄 "너무 무거웠어요: 처짐 140 px > 도달 90 px" 등, 다음 유물 목표, 살 수 있는 업그레이드), READY의 공방 버튼은 런 종료(입금액 보존), 비행 중 새로고침 시 지갑 그대로. T12: 공방 6카드(레벨 칸·"Speed 300 → 370 px/s" 미리보기는 sim 스탯 리졸버 그대로·비용·구매 즉시 저장·MAX), 모델(유물 2·4 해금)·트레일 선택, 코인 순풍. T13: 일시정지·설정(소리·캐치 캠·도우미·언어 Auto/EN/KO 즉시 전환), 모바일 레이아웃(디바이스 타입 기준, 56px 버튼), 탭 숨김 시 정지·입력 해제·SDK 호출 없음. 검증: `npm test` 81/81, e2e E00·E01·E02(첫 캐치 22)·E02b·E02c·E03·E11·E12·E12b·E13·E14m1·E15·E17(800×450 무스크롤)·E18·E20s·E20·E21·E21b·E22(4개 원인·4개 해상도)·E24m1 통과. (2026-12-15, `2a79ef9` `300d1e1` `7d34562`)
- **[P1] 짐·바이옴·유물·연출·사운드 (M2 T07–T10)** — T07: 시드 청크 스포너(1,000px 청크, 순수 함수, 골든 스냅샷)·스윕 픽업(양쪽 다리, 풀 ≤ 120)·짐 질량→처짐. T08: 5개 바이옴 + 제트 기류, 다음 유물만 등장·잡아야만 회수(1회)·Tri-Wing/Featherlight 해금·완료율 20→100, 안개 구역(거리 코인 ×0.25, 코인 미생성), 해풍 띠·상승 기류 기둥·구름섬 처짐 ×0.7, 오늘의 바람(UTC 날짜 순수 함수). T09: 날개에 꽂힌 짐 스택(12개 + "+N", 821×462에서 식별), 바이옴별 패럴랙스·캐시 재생성, 파티클 풀 300, 트레일, 유물 슬로모 + 배너. T10: Web Audio 합성 효과음·앰비언스, sdk/user/ad 음소거 모델(SDK 우선, 광고는 adStarted~종료만), 첫 제스처에 AudioContext 생성·iOS touchend 재개, 음소거 버튼·KeyM. 검증: `npm test` 70/70, bench step 2.0µs·Predict 평균 223µs/p99 346µs, e2e E00·E01·E02·E03·E12·E12b·E14m1·E15·E20s·E20·E21·E21b(풀 스택 렌더 1.46ms)·E24m1 통과. (2026-12-15, `a6fb9e3` `f1f5262` `bbd2ee9` `be3e846` `f10bbe7`)
- **[P1] M1 플레이 슬라이스 (T04–T06)** — 한 번 누르고 떼면 던지고, 누르고 있으면 늘어나고, 돌아올 때 탭하면 잡는 플레이 가능한 슬라이스. T04: 감아쥐기 72틱 삼각파·PERFECT(p ≥ 0.92)·v0 공식·회귀력/Stretch(당김 35 %, 스핀 3배)·실속·회전점. T05: 활공선·처짐·틱 기준 캐치 판정(누름 에지, whiff 15틱 잠금)·어시스트(첫 3회 자동, 첫 10회 창 2배, 설정 ×1.5)·Predict(복제본)·결정론 매트릭스(12투척 × 30/60/144/165/240Hz + 지터 3종, 캐치 캠·슬로모·히트스톱 on/off 동일). T06: Pip·부메랑·과수원 배경·카메라·도착 고스트·캐치 캠·히트스톱·HUD·1회성 힌트(EN/KO). 검증: `npm test` 54/54(“안전 투척” Arm 0–12 전부 도달 범위 안), e2e E00·E01·E02·E03·E14m1(821×462 숫자 29.5px)·E15(고스트 오차 0.00px)·E20s·E20·E24m1(1920×1080 렌더 평균 0.97ms) 통과, bench step 0.38µs·Predict 24.9µs, 릴리스 17.1KB. (2026-12-15, `6edb771` `8380744` `5a72097`)
- **[P1] 구현 착수 — M0 기초 + 엔진 루프 (T01–T03)** — 게임 코드 0줄이던 저장소에 기초를 구현했습니다. T01: 스캐폴드(Vite·TS strict·런타임 의존성 0), Node 테스트 러너와 sim 순수성 검사, Playwright e2e 골격, 벤치, 릴리스 zip 스크립트(루트 index.html·상대 경로·SDK 외 외부 URL 거부·파일/용량 한도). T02: CrazyGames SDK v3 어댑터(실제/스텁, 9초 init 경쟁, 광고 `done()` 정확히 1회 + 60초 가드, happytime 유물 1–5 한정, 완료율 단조 증가, `?adfast/adfail/adblock/adsdisabled/muteAudio/device`)와 SaveManager(SDK.data → localStorage → 메모리, 19개 sanitize 케이스, 300ms 디바운스·즉시 저장·16KB 가드), rng·UTC dayKey. T03: 고정 스텝 엔진(틱 스케일 1/0.6/0.3/0), 16:9 스테이지(백킹 ≤ 2560×1440), 틱 경계 입력(30/60/144/165/240Hz + 지터에서 동일 TickInput, Escape 미사용, AZERTY code 매핑). 검증: `npm test` 29/29, e2e E00·E03·E20s·E20(실제 SDK local 모드: `loadingStart, init:local, data.getItem, loadingStop, gameplayStart`, 데모 보상형 광고 adStarted→adFinished) 통과, 깨끗한 클론에서 전 명령 통과, 릴리스 zip 2파일 7.7KB. (2026-12-15, `36e9aa9` `b58c450` `55b914b`)
