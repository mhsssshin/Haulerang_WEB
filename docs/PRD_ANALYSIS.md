> **보관 문서 안내 (2026-12-12):** 이 분석은 v1(SlingBot) 기준이다. v1 컨셉은 폐기되었고 정식 기획은 `docs/PRD_v2.md`(Haulerang)다. 아래 §0-A가 폐기 이유다.

# SlingBot — Bounce to Orbit: PRD 분석 (v1.0 → v1.1)

- 대상 문서: `docs/PRD.md` (원본, 수정 금지) → 개선안 `docs/archive/PRD_v1.1.md`
- 작성일: 2026-12-12 · 근거: CrazyGames 공식 문서(아래 링크, 2026-12-12 확인), 같은 개발자의 이전 CrazyGames 게임 2종(Echo Heist, Chroma Frontier) 제작·QA 경험, CrazyGames/Poki의 현재 런치 장르 경쟁작 조사
- 상태 표기
  - **[결정]** PRD에 이미 정해져 있고 그대로 유지
  - **[제안·반영]** 안전한 개선이라 판단해 `PRD_v1.1.md`에 반영함 (원래 의도 유지). 사용자가 거부하면 되돌림
  - **[미결]** 사용자가 정해야 함. v1.1에는 권장안을 "가정"으로 적고 표시해 둠

---

## 0-A. v1 컨셉 폐기 (2026-12-12) — 정식 기획은 `docs/PRD_v2.md`

**결정:** v1 "SlingBot — Bounce to Orbit"(고무 로봇을 쏘아 슬램·글라이드로 속도 관문을 부수고 궤도까지)은 **개발하지 않는다.**
소유자가 부메랑 컨셉("멀리 던지고, 돌아올 때 잡아야만 보상 확정 — 거리 + 캐치 실력")을 승인했고, 새 이름은 **Haulerang**이다.

**폐기 이유**
1. **독창성(가장 큰 이유)** — 아래 §3.1에서 본 것처럼 v1의 코어(타이밍 게이지 발사 → 공중 슬램 바운스 → 글라이드 → 속도 관문 → 우주, 업그레이드 6종)는 CrazyGames의 Wrecking Launch·Nana to the Moon과 Burrito Bison 시리즈의 합집합이었다. 시그니처 후보(Re-Sling 앵커)를 넣어도 "한 메카닉 추가"에 그쳐, CrazyGames 품질 가이드의 "Is your game unique?" 심사와 2026-11-23부터 Basic Launch 지표가 된 커버 CTR에서 불리했다.
2. **이름** — "SlingBot"은 Poki의 "Slingbot"과 겹쳤다(§3.1 O1).
3. **차별화 여지** — 부메랑 컨셉은 비행의 절반이 "돌아오는 길"이고, 보상이 캐치에 묶여 있어 런치 장르의 익숙한 메타(발사·업그레이드·한 번 더)를 유지하면서도 코어 판단이 다르다. 조사 결과 "캐치 은행 + 귀환 시점 선택 + 운반 무게 + 연쇄 + 유물 회수 관문" 조합의 기존 게임은 찾지 못했다(`docs/ORIGINALITY_REPORT.md`).

**v1 분석 중 v2에 그대로 이어지는 것**: 결정론 설계(§3.4 D1~D6: 틱 경계 입력, 틱 수 탭/홀드, 월드 x 기준 순수 스포너, `Math.random` 금지, 슬로모션=틱 소비 속도), 광고 정책 대응(§3.2 A1~A7을 v2 배치에 맞게 재적용), 성능·용량 예산(§3.5), PEGI(§3.6), 기술 누락 항목(§3.7: 기기 타입은 SDK로, iOS 오디오 재개, 금지 키), 세이브는 Data 모듈만(§2 C10).
**버려지는 것**: 슬램·글라이드·로켓·바운스 물리, 속도 관문(Test Barrier), Boing-Bot/Boing Labs 테마, O2(Re-Sling) 결정, v1 업그레이드·바이옴 수치.

이하 §0~§9는 v1 기준의 원래 분석으로, 기록용으로 남겨 둔다.

---

## 0. 한눈에 보는 결론

1. **독창성(QA·CTR) 리스크가 가장 크다.** 2026년 10~11월에 CrazyGames에 거의 같은 구조의 게임이 연달아 나왔다. *Wrecking Launch*(2026-11, 원탭 타이밍 발사 + 공중 슬램 바운스 + Power/Armor/Bounce/Magnet 업그레이드 + 마지막에 "작은 행성"), *Nana to the Moon*(2026-10, 녹색 구간 타이밍 발사 + 홀드 비행/글라이드 + 풍선 바운스 + 6종 업그레이드 + 달), *Ultimate Plane Upgrade*·*Mega Plane Evolution*(새총 발사 + 6부위 업그레이드), *Rocket Fling* 등. PRD의 "피냐타 상자"와 "속도 미달이면 못 뚫는 구역 벽"은 *Burrito Bison*의 피냐타·케이크 벽과 거의 1:1이다. → 차별화된 **시그니처 메카닉 1개**와 테마·명칭 정리가 필요하다(§3.1).
2. **이름 충돌.** Poki에 **"Slingbot"**(Red Setter Interactive, 2026-10 업데이트)이라는 웹게임이 이미 있고, Steam에 *Slingbot Survivors*, iOS에 *Boingbot: Bounce & Jump*가 있다. CrazyGames 품질 가이드는 "비슷한 이름·아이콘으로 혼동되지 않을 것"을 요구한다 → 제목·캐릭터 이름 변경 검토 **[미결]**.
3. **광고 규정과 충돌하는 부분이 2곳 있다.** (a) Rewarded #3 `EMERGENCY ROCKET`을 비행 중 일시정지 모달로 띄우는 것은 PRD §5.2 "비행 중 광고 노출 금지"와 스스로 모순이고, 문서의 "보상형 요청 버튼은 활성 게임플레이 화면에 나오면 안 됨"에도 걸린다. (b) `Esc`로 일시정지는 CrazyGames "Restricted Keys"(Esc는 전체화면 종료)와 충돌한다. 둘 다 v1.1에서 수정.
4. **수치가 서로 맞지 않는다.** 관문 "매 1,500m"인데 바이옴 경계는 1,500/3,500/6,000/9,000m. 글라이더 중력 "60% 감소"(=0.4×)인데 공식은 `0.38×`. 스매시 반발 "1.6×"인데 공식은 `restitution × 1.45`. 관문 속도는 px/s인데 거리는 m(환산 정의 없음). 로켓 부스터는 "해금 시"인데 해금 경로가 없음.
5. **경제가 후반에 무너진다.** PRD 비용 공식으로 6종 업그레이드 전부 최대치 합계가 **31,162 Bolts**인데, 거리 0.1 Bolt/m × 바이옴 배율로 단순 계산해도 궤도(10,000m) 1회 비행이 약 **3,875 Bolts** → 궤도 도달 후 8번이면 전부 끝난다. 평균 플레이 10분+ 목표에 비해 엔드게임이 얕다(§5).
6. **D1 리텐션 장치가 없다.** Basic Launch 지표(평균 플레이타임·D1·전환율 + 2026-11-23부터 **CTR** 추가)를 보면, 경쟁작은 모두 일일 선물·미션을 갖고 있다. PRD에는 신기록 깃발 외에 재방문 이유가 없다.
7. **결정론 설계는 방향이 좋다.** 고정 타임스텝은 맞지만, 입력의 틱 양자화·시드 RNG·청크 생성의 결정론·탭/홀드 판별을 틱 단위로 해야 "144Hz에서도 같은 궤적" 테스트가 통과한다. 이전 두 게임에서 이미 검증한 방식이라 그대로 가져간다.

---

## 1. 강점 (유지)

| # | 강점 | 상태 |
|---|---|---|
| S1 | 1클릭 진입: 타이틀 = 장전된 발사대 라이브 화면. CrazyGames Full 요건("바로 게임플레이, 불가하면 최대 1클릭")을 정확히 충족 | [결정] |
| S2 | 발사 후 능동 조작(슬램·글라이드)으로 "관전형" 런치 게임의 지루함 해결. 평균 플레이타임에 직접 기여 | [결정] |
| S3 | 짧은 비행(30~60초) + 즉시 업그레이드 + 원클릭 재발사 → "한 번만 더" 루프가 명확 | [결정] |
| S4 | 비폭력 고무 로봇 테마(동물 타격 없음) → PEGI 12 안전 | [결정] |
| S5 | 고정 타임스텝·주사율 독립 물리를 처음부터 명시 (CrazyGames "Consistent Physics" 요건) | [결정] |
| S6 | 광고 UX 안전장치(동일 크기 대안 버튼, 비디오 아이콘+Ad 텍스트, 요청~종료 입력 차단, adStarted에서만 음소거) 명시 | [결정] |
| S7 | 프레임워크 없는 TS + Canvas 2D + 절차적 오디오 → 빌드 수백 KB 수준 가능, 모바일 홈 20MB 기준 여유 | [결정] |
| S8 | 반응형 4개 해상도 + DPR 1 가독성 기준 명시 | [결정] |
| S9 | Juice 항목(스쿼시&스트레치, 줌아웃, 슬로모션, PB 깃발)이 수치까지 구체적 | [결정] |

## 2. 모순 (PRD 내부 불일치)

| # | 내용 | 처리 | 상태 |
|---|---|---|---|
| C1 | §2.1 "매 1,500m마다 관문" ↔ §3.1 바이옴 경계 1,500/3,500/6,000/9,000m | 관문 = **바이옴 경계 4곳**(1,500 / 3,500 / 6,000 / 9,000m). 9,000m 이후는 관문 없음 | [제안·반영] |
| C2 | 글라이더: §2.1 "중력 60% 감소" ↔ §7.1 `GRAVITY * 0.38` | 공식 기준 **0.38×**로 통일(문구를 "약 60%"로) | [제안·반영] |
| C3 | 스매시 반발: §2.1 "1.6×" ↔ §7.1 `restitution * 1.45` + `+140 px/s` | 공식을 정본으로: `restitutionSlam = min(restitution × 1.45, 0.98)` (에너지 증가 방지 캡, §6 R6) | [제안·반영] |
| C4 | §5.2 "비행 중 광고 노출 금지" ↔ §5.1 Rewarded #3을 비행 중 일시정지 모달로 제안 | #3을 **착지 후 정산 화면의 "SECOND WIND"**로 이동(§4 A1) | [제안·반영] |
| C5 | 조작표의 "로켓 부스터(해금 시)" ↔ 업그레이드 6종에 로켓 해금 없음, Rewarded #2만 "로켓 1회 지급" | 로켓 = **소모성 충전**. 기본 0개, Super Rocket(광고/Bolts)·SECOND WIND·일일 선물로 지급. 별도 해금 없음 | [제안·반영] |
| C6 | 관문 속도 px/s, 거리 m, HUD 속도 km/h — 환산 정의 없음 | **1 m = 10 px(월드)**, km/h = (px/s ÷ 10) × 3.6. 관문 420 px/s = 151 km/h 등 표로 명시 | [제안·반영] |
| C7 | §3.1 5바이옴 "10,000m+ 우주 궤도" ↔ 표는 9,000m+ | 9,000m = 바이옴 5 진입, **10,000m = "ORBIT" 도달 이벤트**(happytime·100% 완료 보고) | [제안·반영] |
| C8 | `happytime()`을 관문 최초 돌파·신기록·궤도·바이옴5에서 호출 | 초반엔 거의 매 비행이 신기록 → 남용. SDK 문서는 "드물게" 사용 권고. **최초 관문 4회 + 최초 궤도 1회만** | [제안·반영] |
| C9 | §2.3 일시정지 `P / Esc` ↔ CrazyGames Restricted Keys(Esc = 전체화면 종료) | `P` + 화면 버튼만. `Esc`는 바인딩하지 않음 | [제안·반영] |
| C10 | §8.4 세이브 "offline localStorage 폴백" ↔ Data 모듈 문서 "CrazyGames에서는 Data 모듈만 신뢰, 로컬 세이브 의존 금지" | CrazyGames 환경(crazygames/local)에선 `SDK.data`만, SDK가 없는 환경에서만 localStorage | [제안·반영] |

## 3. 리스크

### 3.1 QA 독창성 반려 / CTR 리스크 — **높음**
- 근거(2026-12-12 확인):
  - Wrecking Launch — https://www.crazygames.com/game/wrecking-launch-tic : "stop the swing on green for a perfect release, slam down in mid-air to bounce further", 업그레이드 Power/Armor/Bounce/Magnet, "street curves into a tiny planet".
  - Nana to the Moon — https://www.crazygames.com/game/nana-to-the-moon : 녹색 구간 타이밍 발사, "Hold to fly up and release to glide", 풍선 바운스, 6종 업그레이드(램프·엔진·연료·날개·쿠션·자석), 구름→성층권→우주.
  - Burrito Bison(원조) : 타이밍 게이지 발사, 로켓 슬램, 젤리 바운스, 속도 부족하면 막히는 케이크 벽, 피냐타.
  - Learn to Fly / Toss the Turtle / Yeti Sports: CrazyGames에 Flash(에뮬레이션)로 게재 중.
- PRD의 업그레이드 6종(Sling Tension/Rubber Armor/Slam/Glider/Boosters/Magnet)은 Wrecking Launch 4종과 사실상 같다. "PERFECT 구간 → 슬램 → 글라이드 → 관문 → 우주"는 위 게임들의 합집합이다. CrazyGames는 독창성을 "Basic Gameplay Requirements"에 넣고 있고(https://docs.crazygames.com/requirements/gameplay/), 반복 제출 시 제재 가능성까지 언급한다.
- 개선 제안 (하나만 골라 "시그니처"로 밀 것) **[미결 O2]**
  1. **Re-Sling 앵커(권장)**: 공중의 드론/훅 근처에서 홀드하면 Boing-Bot이 자기 고무줄을 걸고 진자처럼 돌다가, 놓는 순간 접선 방향 + 탄성 보너스로 다시 "새총 발사". 놓는 타이밍 = 발사 각도. "Sling"이라는 이름이 발사대 1회가 아니라 **비행 내내 반복되는 동사**가 된다. 경쟁작에 없는 조합(런치-업그레이드 + 진자 재발사). 입력은 그대로 1버튼(앵커 범위 안의 홀드 = 래치, 밖의 홀드 = 글라이드).
  2. **Bounce Chain 리듬**: 지면 충돌 직전 0.1초 창에 슬램을 맞추면 "PERFECT BOUNCE" 체인(×1.1씩 누적). 쉽지만 Burrito의 자동 슬램과 겹침.
  3. **모듈 조립형 로봇**: 업그레이드가 실제로 몸체 파츠를 바꾸고 물리(질량·항력)가 달라짐. Learn to Fly/Plane Upgrade와 겹쳐 차별성이 약함.
- 함께 할 일 **[제안·반영]**: "Pinata Crate" → **"Bolt Capsule"**(로봇 테마 보급 캡슐), "Cargo Wall" → **"Test Barrier"**(로봇 시험장 서사: Boing Labs의 내구 시험 코스), 카툰 고무 로봇 + 시험장 하늘 테마를 커버·로고에 일관 적용.
- 이름 **[미결 O1]**: "SlingBot"은 Poki "Slingbot"(https://poki.com/en/g/slingbot)과 겹친다. 후보 예: *Boing Labs: Orbit Fling*, *Rubber Robo: Fling to Orbit*, *Stretchy Bot Launch* (모두 **미확인** — 제출 전 CrazyGames·Poki·앱스토어 검색 필요). 캐릭터 "Boing-Bot"도 iOS *Boingbot*과 겹침.

### 3.2 광고 정책 리스크 — **중간** (수정 후 낮음)
근거: https://docs.crazygames.com/requirements/ads/ , https://docs.crazygames.com/sdk/video-ads/

| # | 리스크 | 대응 | 상태 |
|---|---|---|---|
| A1 | Rewarded #3이 비행 중(일시정지 모달) 제안됨. 문서: "request button should not appear on an active gameplay screen", "Video ads can not interrupt gameplay" | 착지 후 정산 화면에서만 **SECOND WIND**(현재 위치에서 로켓 재점화로 이어 날기)로 제안. 조건: 관문/신기록까지 15% 이내. **세션당 최초 1회 + 이후 5분 쿨다운**(타이머 표시). 대안 = 동일 크기 `LAND (keep result)` 버튼 + Bolts 구매 버튼 | [제안·반영] |
| A2 | "between 2 levels, either a midgame ad and restart, or a 'watch rewarded to keep playing', but not both" | SECOND WIND가 제안된 정산 화면에선 그 전환에 midgame 요청 안 함 | [제안·반영] |
| A3 | Basic Launch 중 광고는 `adsDisabled` 에러. "rewarded ad buttons without effect"는 반려 사유 | 첫 `adsDisabled`/`adblock` 응답 후 세션 동안 보상형 버튼을 **비활성 + 안내 문구**로 바꾸고 클릭 불가. 팝업으로 알리지 않음(문서: 팝업 금지) | [제안·반영] |
| A4 | midgame 위치: 문서는 "요약 화면에서 요청, 다음 라운드 로딩 직전 아님", "첫 3~5분/3~4레벨 이후 권장", 빈도는 SDK가 관리(3분당 최대 1회, `adCooldown`) | 비행 종료 → 정산 화면 **진입 시점**에 midgame 요청(첫 세션의 3번째 비행 이후, 세션 시작 3분 이후). 자체 쿨다운 타이머는 두지 않음(SDK가 처리). 업그레이드 구매·설정·차고 이동·LAUNCH 버튼에선 절대 요청 안 함 | [제안·반영] |
| A5 | Super Rocket 대안 가격 "150 Bolts" 고정 → 후반엔 의미 없음(문서: 동적 보상 스케일 권장) | 대안 가격 = `max(150, round(0.35 × 다음 저렴한 업그레이드 비용))`, 2× 정산은 그대로 | [제안·반영] |
| A6 | 2× BOLTS 제안 조건 "100 Bolts 이상 또는 신기록" → 초반 매번 뜸("too often" 위험) | "100 Bolts 이상 **그리고** 최근 2비행 내 미제안" 또는 신기록일 때. 최대 3비행에 1회 | [제안·반영] |
| A7 | 보상 지급 시점 | `adFinished`에서만 지급하고 토스트/애니메이션으로 확인. `adError`면 미지급 | [결정] |

### 3.3 범위(Scope) 리스크 — **중간**
- 6종 오브젝트 + 5 바이옴 + 4 관문 + 6 업그레이드 + 3 스킨 + 3 보상형 + 동적 줌 + 절차적 오디오는 이전 두 게임(각 1~2일 에이전트 작업)과 비슷한 규모. 시그니처 메카닉(O2)과 리텐션(미션·일일 선물)을 더하면 +30% 정도.
- 대응: 마일스톤을 "플레이 가능한 수직 슬라이스" 순서로 쪼갬(M1에서 이미 혼자 재미있는 비행). 바이옴은 데이터(팔레트·스폰 테이블)만 다르게, 렌더러는 공통. **[제안·반영]**
- 아트 파이프라인이 PRD에 없음: 절차적 Canvas 드로잉(이전 Echo Heist 방식) vs 스프라이트 아틀라스. 커버 품질이 CTR(신규 지표)과 직결 **[미결 O5]**.

### 3.4 물리 결정론 리스크 — **중간** (설계로 해소 가능)
| # | 위험 | 대응 | 상태 |
|---|---|---|---|
| D1 | 탭/홀드 판별을 ms(실시간)로 하면 주사율에 따라 결과가 달라짐 | 입력 이벤트를 큐에 쌓고 **틱 경계에서만 소비**, 홀드 길이는 **틱 수**로 판별 | [제안·반영] |
| D2 | 청크 스포너가 카메라(렌더) 위치 기준이면 줌/해상도에 따라 생성 결과가 달라짐 | 생성은 **월드 X 구간 인덱스 + 비행 시드**의 순수 함수. 카메라와 무관 | [제안·반영] |
| D3 | `Math.random()`·`Date.now()`·`performance.now()`가 시뮬레이션에 섞임 | sim 모듈에서 금지(린트 규칙/grep 테스트). mulberry32 시드 RNG | [제안·반영] |
| D4 | 슬로모션(관문 0.25×)을 dt 스케일로 구현하면 고정 dt가 깨짐 | 시뮬레이션은 항상 `FIXED_DT`. 슬로모션 = **틱 소비 속도**만 줄임(렌더 시간 스케일). 결과 궤적 불변 | [제안·반영] |
| D5 | 누적기 상한 0.05s → 20fps 미만에선 게임이 느려짐(의도된 동작이지만 결과는 같아야 함) | 결과 동일성은 틱 기준 테스트로 보장 | [결정] |
| D6 | 부동소수 차이(브라우저 간) | 같은 엔진 내 결정론만 보장 목표. 크로스 브라우저 비트 동일성은 목표 아님 | [제안·반영] |

### 3.5 성능·용량 리스크 — **낮음**
- 목표: 초기 다운로드 ≤ 2MB(문서 한도 50MB, 모바일 홈 20MB), 파일 ≤ 20개, `gameplayStart`까지 ≤ 3초(문서 "top titles load in under 10s").
- Chromebook 4GB RAM에서 부드러워야 함(기술 요건). 파티클 상한·오브젝트 풀·오프스크린 캐시 재생성(Chroma Frontier의 Android 컨텍스트 손실 교훈) 포함. **[제안·반영]**
- 줌아웃 0.55×에서 화면에 그려질 오브젝트가 1.8배 → 스폰 밀도 + Sky Boosters(+15%/Lv, 최대 +120%)까지 더하면 2~4배. 동시 활성 오브젝트 상한 160개 명시. **[제안·반영]**

### 3.6 PEGI 12 — **낮음**
- 로봇이 부서지는 연출, 관문 "파괴"는 카툰 파편이면 OK. 혈흔·고통 표현 없음. 피냐타를 "때리는" 연출 제거(캡슐로 변경)로 더 안전. **[결정/제안·반영]**

### 3.7 기술 세부 누락
| # | 내용 | 상태 |
|---|---|---|
| T1 | 모바일 UI(ROCKET 버튼) 표시 조건을 터치 감지로 하면 안 됨 → `SDK.user.systemInfo.device.type` 사용(문서 명시) | [제안·반영] |
| T2 | iOS: `AudioContext`가 interrupted/suspended → `touchend`/`click`에서 `resume()` (문서 명시) | [제안·반영] |
| T3 | `body { user-select:none }`, `contextmenu` 차단(우클릭 로켓), `touch-action:none`, 페이지 스크롤 방지 키(Space·화살표) | [제안·반영] |
| T4 | `muteAudio` 설정 우선 + `addSettingsChangeListener` — 인게임 음소거 토글이 SDK 음소거를 덮으면 안 됨 | [제안·반영] |
| T5 | Data 모듈은 제출 시 "Progress Save: Yes, using the Data module" 선택 필수, 아니면 `dataModuleDisabled` 예외. 1MB 제한, 1초 디바운스 | [제안·반영] |
| T6 | `reportGameCompletedPercentage`(신규 SDK 기능): 바이옴 진행도로 보고, ORBIT = 100 | [제안·반영] |
| T7 | `setGameContext({bestDistance, biome, upgrades})`로 유저 피드백 재현성 향상 | [제안·반영] |
| T8 | CrazyGames 앱의 safe area 패딩 고려 | [제안·반영] |
| T9 | 비행 종료 조건 미정의("속도 0") | 지면 접촉 상태에서 `|vx| < 15 px/s`가 30틱 지속, 또는 하드캡 120초 | [제안·반영] |
| T10 | 고도 상한/화면 밖 처리 미정의 | 화면 위로 나가면 상단에 고도 화살표+수치, 카메라 줌은 0.55× 하한 | [제안·반영] |

## 4. 빈틈·모호한 부분 (사용자 결정 필요 포함)

| # | 질문 | 권장안(v1.1 가정) | 상태 |
|---|---|---|---|
| G1 | 관문 속도 미달 시 무엇이 일어나나? | 관문에 튕겨 `vx = -0.15 × vx`, 그 비행 종료. 정산 화면에 **"Need 209 km/h — you hit 171 km/h"** 표시 → 다음 목표가 명확(품질 가이드 "clear goals") | [제안·반영] |
| G2 | Bolts 정산 공식 없음 | §5 BALANCE: 거리 Bolt = Σ(구간 m × 0.1 × 바이옴 배율) + 최고 고도 m × 0.02 + 오브젝트 Bolt + 캡슐 10 + 신기록 보너스(초과 m × 0.2) | [제안·반영] |
| G3 | 업그레이드가 수치로 무엇을 바꾸나(아머 "감속 저항", 글라이더 "양력 증가") | DATA_SCHEMAS/BALANCE에 레벨별 정확한 계수 표 | [제안·반영] |
| G4 | 탭 vs 홀드 판별 기준·지연 | 9틱(150ms) 미만 = 탭(릴리즈 시 슬램), 9틱 이상 = 글라이드 시작. 슬램이 150ms 늦게 나가는 대신 오입력 없음. 대안: 모바일 좌/우 화면 분할 | [미결 O9] (가정: 9틱) |
| G5 | 발사 게이지 상세(각도와 파워가 동시에 진동? 2단계?) | **1단계**: 파워 바늘이 0.9초 주기로 왕복, 각도는 Sling Tension과 무관하게 고정 42°. PERFECT = 중앙 12% 구간(업그레이드 없음) | [제안·반영] |
| G6 | 콤보 배율(Speed Ring) 규칙 | 2초 안에 다음 링/풍선/패드 → 콤보 +1, 콤보당 오브젝트 Bolt +10%(최대 ×2) | [제안·반영] |
| G7 | 스킨 효과 수치("저중력 보너스") | Astro-Plush: 중력 0.93×, Turbo-Acorn: 링 부스트 +25%. 스킨은 1개만 장착 | [제안·반영] |
| G8 | 언어: "영어 기본 + 로케일 감지"인데 다른 언어가 무엇인지 없음 | EN 필수. KO 추가 여부 결정 필요(이전 두 게임은 EN+KO). 번역 품질 요건 있음 | [미결 O3] (가정: EN+KO) |
| G9 | 방향: 16:9 가로 전용? | 가로 전용(레터박스), 세로 폰은 플랫폼의 회전 안내에 맡김(문서: 방향 고정 로직 불필요). 경쟁작은 가로/세로 둘 다 | [미결 O4] (가정: 가로 전용) |
| G10 | 일시정지 중 표시·차고 진입 가능 여부 | 일시정지는 비행 중에만, RESUME/RESTART FLIGHT/MUTE. 광고 없음 | [제안·반영] |
| G11 | 음악 유무 | SFX만(PRD). 선택: 바이옴별 짧은 절차적 루프 | [미결 O8] (가정: SFX만, 음악은 M6 옵션) |
| G12 | 리더보드 | CrazyGames Leaderboards SDK 존재. v1 범위 밖 | [미결 O7] (가정: 범위 밖) |
| G13 | 오프라인/방치 보상 | 경쟁작 Wrecking Launch는 idle city 보유. 런치 루프와 섞이면 범위 증가 | [미결 O6] (가정: 없음) |

## 5. 밸런싱이 필요한 수치 (BALANCE.md에서 봇으로 검증)

| 항목 | PRD 값 | 문제 | v1.1 초기값(봇 튜닝 대상) |
|---|---|---|---|
| 업그레이드 비용 | `base × (Lv+1)^e` 합계 31,162 | 궤도 1회 ≈ 3,875 Bolts → 후반 붕괴 | `base × (Lv+1)^e × 1.18^Lv`, 합계 ≈ 88,400 |
| 바이옴 배율 | 1 / 2 / 3.5 / 5.5 / 8 | 배율 유지, 비용으로 조정 | 유지 |
| 관문 속도 | 420/580/740/920 px/s | 업그레이드 진행과 맞는지 미검증 | 유지, 봇으로 "돌파까지 비행 수" 확인 |
| PERFECT 배율 | 1.35× | 초반 과도할 수 있음 | 1.35× 유지, 구간 폭 12% |
| 반발 계수 | 0.55 → 0.85 | 슬램 1.45× 곱하면 >1 → 무한 비행 | 슬램 후 0.98 캡 + 슬램 충전 제한 |
| 글라이더 중력 | 0.38× | Aero Glider 업그레이드와 중복 | 0.38× 시작 → Lv8에서 0.30× |
| Drag | 미정 | — | 0.020/s → Aero Lv8 0.012/s |
| Spring Pad | 수직 1.5× | 슬램과 중첩 시 폭주 | 1.5×, 수직속도 상한 1,400 px/s |
| Speed Ring | +220 px/s | 수평 속도 상한 없음 | +220, 수평 상한 2,600 px/s |
| Mud/Sticky | -35% | 초반 비행을 즉사시킬 수 있음 | -35%, 첫 300m엔 미배치 |
| 비행 시간 | 30~60초 | 하드캡 없음 | 목표 중앙값 25s(첫 비행) → 55s(궤도), 하드캡 120s |

목표 곡선(봇 기준, "합리적 플레이어" 프로필):
- 첫 비행 150~250m, 3번째 비행 ≥ 400m, 첫 관문(1,500m) 돌파: 비행 8~12회(약 5~7분)
- 관문 2(3,500m): 18~25분, 관문 3(6,000m): 35~50분, ORBIT(10,000m): 70~110분(= 보통 2~3 세션 → D1 동기)
- 전체 업그레이드 최대: 120~180분
- 세션당 평균 10분+를 지원하는 "다음 목표까지 2~4비행" 간격 유지

## 6. 기타 리스크 메모
- R1 **CTR이 Basic Launch 평가 지표로 추가**(2026-11-23 이후 시작하는 게임): https://docs.crazygames.com/resources/basic-launch-metrics/ → 커버 3종·미리보기 영상의 품질이 출시 성패를 좌우. 커버에 제목 외 문구 금지, 첫 프레임 = 정적 커버(https://docs.crazygames.com/requirements/game-covers/).
- R2 전환율 지표 = "1분 이상 플레이한 방문 비율" → 첫 비행이 10초 안에 재미있어야 하고, 첫 1분 안에 업그레이드 1회까지 도달해야 함(첫 비행 후 첫 업그레이드 가능하도록 시작 Bolts 0 + 첫 비행 보상 ≥ 40).
- R3 midgame 광고 수익 비중 40~60%(문서) → 정산 화면 요청을 놓치면 수익 급감. 반대로 첫 3분 내 광고는 D1 하락.
- R4 "보상형 광고 없이 클리어 불가" 설계 금지 → 관문 속도는 광고 없이도 업그레이드만으로 넉넉히 넘도록 봇으로 검증(광고 0회 봇 프로필).
- R5 SECOND WIND/Super Rocket이 너무 강하면 경제를 깨고, 약하면 안 누름 → 보상은 "그 비행의 남은 잠재력" 수준(로켓 1회 = 수평 +600 px/s 1.2초).

## 7. 개선 제안 요약 (지표별)

| 지표 | 제안 | 상태 |
|---|---|---|
| 평균 플레이타임 | 시그니처 메카닉(O2), 관문 실패 시 "필요 속도" 피드백, 다음 목표 HUD("Next: Test Barrier 2 — 209 km/h"), 후반 비용 곡선 강화 | O2 미결, 나머지 [제안·반영] |
| D1 | 일일 Test Crate(매일 무료 선물: Bolts + 로켓 1), 미션 3개 동시(20종 풀), 저장 확실히(Data 모듈) | [제안·반영] |
| D7 | 주간 기록 목표, 스킨 해금 거리(2,500/6,000m) + 미션 보상 스킨 1종 추가 검토 | 스킨 추가는 [미결] |
| 보상형 참여 | 2× 정산(빈도 제한), Super Rocket(차고, 동적 대안 가격), SECOND WIND(착지 후), 일일 선물 2× | [제안·반영] |
| 전환율(1분) | 0클릭에 가까운 진입(타이틀=발사대), 첫 비행 후 즉시 업그레이드 가능, 로딩 3초 이내 | [제안·반영] |
| CTR | 이름 변경, 캐릭터 중심 커버, 15~20초 영상(첫 프레임 커버), A/B 테스트(Full Launch 후) | 이름 O1 미결 |
| Full Launch | 위 전부 + QA 반려 위험 0: 광고 규정, Esc, 버튼 동일 크기, 광고 비활성 시 죽은 버튼 없음 | [제안·반영] |

## 8. 사용자 결정 목록 (Open Questions)

| ID | 질문 | 권장 | 영향 |
|---|---|---|---|
| O1 | 게임 이름·캐릭터 이름 변경? | 변경(“Slingbot” 웹게임 존재) | 커버·로고·세이브 키 접두어 |
| O2 | 시그니처 메카닉 | Re-Sling 앵커 | M2~M3 범위 +1~2 태스크 |
| O3 | 언어 | EN + KO | 로케일 데이터, 폰트 |
| O4 | 방향 | 가로 전용 | 레이아웃·영상(세로 2:3 영상은 어차피 필수) |
| O5 | 아트 방식 | 코드 드로잉 + 커버만 고품질 일러스트 | 용량·커버 CTR |
| O6 | 방치형 보상 | 없음 | 범위 |
| O7 | 리더보드 | 출시 후 | SDK 연동 |
| O8 | 음악 | SFX만, 여유되면 절차적 루프 | 오디오 |
| O9 | 모바일 조작 | 1버튼(탭/홀드 9틱) + ROCKET 버튼 | 입력 |

## 9. 확인한 공식 문서
- Requirements – Ads: https://docs.crazygames.com/requirements/ads/
- Requirements – Technical: https://docs.crazygames.com/requirements/technical/
- Requirements – Gameplay: https://docs.crazygames.com/requirements/gameplay/
- Quality guidelines(Restricted Keys, 이름 고유성): https://docs.crazygames.com/requirements/quality/
- Game covers & preview video: https://docs.crazygames.com/requirements/game-covers/
- SDK Game(settings, gameplay start/stop, happytime, completion %, game context): https://docs.crazygames.com/sdk/game/
- SDK Video ads(에러 코드 `adsDisabled`/`unfilled`/`adblock`/`adCooldown`/`other`): https://docs.crazygames.com/sdk/video-ads/
- SDK Data: https://docs.crazygames.com/sdk/data/
- SDK User(systemInfo): https://docs.crazygames.com/sdk/user/
- Basic Launch metrics(CTR 추가): https://docs.crazygames.com/resources/basic-launch-metrics/
- Rewarded deep dive: https://docs.crazygames.com/resources/rewarded-ads-deep-dive/
- Midgame pacing: https://docs.crazygames.com/resources/midgame-ads-pacing/
