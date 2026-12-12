# Product Requirements Document (PRD) v1.1: SlingBot — Bounce to Orbit

> **v1.1 변경 표기 규칙**
> - `【v1.1 변경】` 원본(v1.0, `docs/PRD.md`)에서 바뀐 부분. 바로 뒤에 근거 ID(`docs/PRD_ANALYSIS.md`의 C/A/D/G/T 번호).
> - `【v1.1 추가】` 원본에 없던 항목.
> - `【가정·미결 Ox】` 사용자 결정 전까지 쓰는 기본값. 결정이 나면 이 문서를 고치고 표기를 지운다.
> - 표기 없는 문장은 v1.0과 같은 의도.
> - 구현 시 수치의 정본은 `docs/BALANCE.md`·`docs/DATA_SCHEMAS.md`(봇 튜닝 결과가 반영되는 곳). 이 문서와 다르면 그 두 문서가 이긴다.

**Document Purpose:** 클래식 플래시 발사 게임(예티스포츠·Learn to Fly·Burrito Bison 계보)의 즉각적인 중독성을 현대적으로 재해석해, 크레이지게임즈(CrazyGames) QA 독창성·PEGI 12 기준을 통과하고 "딱 한 번만 더 발사!" 루프로 높은 세션 시간과 수익을 만드는 **런치 & 거리 업그레이드 액션 게임** 상세 기획서.
**Target Platform:** CrazyGames (Desktop Web & Mobile Web, 16:9 Responsive) 【가정·미결 O4: 가로 전용】
**Target Rating:** PEGI 12
**Target Tech Stack:** TypeScript + Vite + HTML5 Canvas 2D (고정 타임스텝 2D 탄도·탄성·항력 물리) + Web Audio API + CrazyGames HTML5 SDK v3
**제목:** 【가정·미결 O1】 작업명 "SlingBot — Bounce to Orbit". Poki에 동명 웹게임 "Slingbot"이 있어 출시 전 변경 권장. 코드·세이브 키에는 제목을 하드코딩하지 않고 `GAME_ID`/`SAVE_KEY` 상수 한 곳에서 관리.

---

## 1. 제품 개요 및 차별화 전략

### 1.1 한 줄 컨셉
**"타이밍에 맞춰 고무 시험 로봇 Boing-Bot을 초대형 슬링 캐논으로 쏘아 올리고, 공중 급강하 슬램과 포켓 글라이더로 트램펄린·풍선·드론을 밟아 가속하며, Boing Labs 시험 코스의 4개 Test Barrier를 부수고 우주 궤도까지 날아가는 물리 런치 업그레이드 액션 게임."**
【v1.1 변경】 "5개 구역 관문" → "4개 Test Barrier"(관문은 바이옴 경계 4곳) — C1. 시험장 서사 추가 — §3.1 리스크 대응.

### 1.2 개선 포인트
- **PEGI 12 & 독창성:** 동물 타격 대신 카툰 고무 시험 로봇. 【v1.1 변경】 경쟁작과 겹치는 명칭 정리: "Pinata Crate" → **Bolt Capsule**, "Cargo Wall" → **Test Barrier**.
- **능동적 공중 조작:** 급강하 슬램 + 글라이더 + (시그니처 후보) Re-Sling.
- **업그레이드 중독성:** 비행마다 Bolts로 강화 → 다음 비행 거리가 눈에 띄게 증가(목표 곡선은 §3.4).
- 【v1.1 추가】 **시그니처 메카닉 1개 필수** 【가정·미결 O2: Re-Sling 앵커(부록 B)】. 2026년 10~11월 CrazyGames에 *Wrecking Launch*, *Nana to the Moon* 등 "타이밍 발사 + 슬램/글라이드 + 업그레이드 + 우주" 게임이 이미 있다. 이 하나가 독창성 심사와 CTR의 핵심.

## 2. 핵심 게임플레이 루프 및 온보딩

### 2.1 발사–공중 제어–관문 돌파–업그레이드 루프
1. **타이밍 발사 (1클릭, 약 2초):** 좌측 슬링 캐논의 파워 바늘이 왕복할 때 클릭/`Space`/탭으로 발사. 중앙 골드 구간(Sweet Spot) 적중 시 **PERFECT LAUNCH (초속 1.35× + 충격파)**.
   【v1.1 변경】 게이지는 **1단계(파워만)**, 왕복 주기 0.9초(54틱), 발사 각도 고정 42°, PERFECT 구간 = 중앙 12% — G5.
2. **능동적 공중 비행 (30~60초):**
   - **급강하 슬램 (탭):** 아래로 급강하해 지면·공중 오브젝트를 강타하면 강화된 반발로 튕겨 오름. 충전식 Slam 슬롯(번개 아이콘).
     【v1.1 변경】 반발 공식은 §7.1 정본(`restitution × 1.45`, 상한 0.98 + 수평 +140 px/s). "1.6×" 문구 삭제 — C3.
   - **포켓 글라이더 (홀드):** 중력 **0.38×**(약 60% 감소), 상승 기류에서 고도 상승. 【v1.1 변경】 수치 통일 — C2.
   - 【v1.1 추가】 **탭/홀드 판별:** 누른 시간이 **9틱(150ms) 미만이면 탭 → 떼는 순간 슬램**, 9틱 이상이면 그 틱부터 글라이드, 떼면 글라이드 종료. 판별은 틱 단위(주사율 독립) — D1, G4 【가정·미결 O9】.
   - 【v1.1 추가】 **로켓(소모성):** 보유 로켓이 있으면 `W`/우클릭/모바일 `ROCKET` 버튼으로 1.2초간 수평 +600 px/s. 보유 수는 Super Rocket·SECOND WIND·일일 선물로 얻음. 별도 해금 없음 — C5.
3. **관문 돌파 (Test Barrier Smash):** 【v1.1 변경】 **바이옴 경계 1,500 / 3,500 / 6,000 / 9,000m**에 Test Barrier 4개 — C1. 수평 속도가 임계치 이상이면 슬로모션과 함께 파괴되고 다음 바이옴으로. 임계치 미만이면 튕겨 나오며(`vx = -0.15·vx`) 비행 종료, 정산 화면에 **"Need 209 km/h — you hit 171 km/h"** 표시 — G1.
4. **착지 정산 & 차고:** 비행 종료 시 거리 + 최고 고도 + 오브젝트 + 신기록 보너스로 Bolts 지급(공식 §3.4), 차고에서 업그레이드 후 원클릭 재발사.
   【v1.1 추가】 **비행 종료 조건:** 지면 접촉 상태에서 `|vx| < 15 px/s`가 30틱 지속, 또는 Test Barrier 실패, 또는 비행 120초 하드캡 — T9.

### 2.2 1클릭 즉시 진입 온보딩
- 타이틀 화면 = 장전된 Boing-Bot이 있는 라이브 발사대. 게이지가 이미 움직이고, 화면 1회 클릭(또는 `LAUNCH`)으로 첫 비행 시작. `gameplayStart`는 이 화면이 보이는 순간 호출(첫 이벤트가 초기 다운로드 크기 측정 기준).
- 첫 비행 첫 하강 시 `TAP TO SLAM!` 2초 힌트.
- 【v1.1 추가】 맥락 힌트(각 1회, 저장): 첫 상승 기류 근처 `HOLD TO GLIDE`, 첫 관문 실패 후 정산 화면 "필요 속도" 강조, 첫 로켓 보유 시 `W / RIGHT-CLICK: ROCKET`(모바일은 버튼 펄스). 텍스트 3단어 이내 + 아이콘. 힌트는 진행을 막지 않음(스킵 가능 = 무시하면 사라짐).
- 【v1.1 추가】 첫 비행 보상 ≥ 40 Bolts 보장 → 첫 1분 안에 첫 업그레이드(Sling Tension Lv1 = 40) 가능(전환율 지표: 1분 이상 플레이).

### 2.3 조작 체계

| 입력 장치 | 발사 | 슬램 | 글라이더 | 로켓(보유 시) | 일시정지 | 음소거 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 데스크톱 | 좌클릭 / `Space` | 짧은 클릭 / `Space` 탭 | 클릭 / `Space` 홀드 | `W` / 우클릭 | `P` / 화면 버튼 | `M` / 화면 버튼 |
| 모바일 | 화면 탭 | 짧은 탭 | 길게 누르기 | 우하단 `ROCKET` | 상단 `\|\|` | 상단 스피커 |

- 【v1.1 변경】 `Esc` 바인딩 삭제(CrazyGames Restricted Keys: Esc = 전체화면 종료) — C9. `Ctrl/Cmd+W` 바인딩 금지.
- 【v1.1 추가】 `W`는 키 코드가 아닌 `KeyboardEvent.code === 'KeyW'`(AZERTY에서도 물리 위치 동일) + `ArrowUp` 대체 키.
- 필수 처리: `Space`·화살표 스크롤 방지(`preventDefault`), `touch-action: none`, 【v1.1 추가】 `user-select: none`, `contextmenu` 차단(우클릭 로켓), 탭 blur/visibility hidden 시 자동 일시정지 — T3.
- 【v1.1 추가】 모바일 UI 표시는 `SDK.user.systemInfo.device.type`(mobile/tablet) 기준. 터치 감지(`ontouchstart`, `maxTouchPoints`)로 판단 금지 — T1.

## 3. 바이옴, 오브젝트, 업그레이드

### 3.1 5단계 거리 바이옴

| 바이옴 | 거리 | 진입 관문 임계 속도 | 보상 배율 | 팔레트·특징 |
| :--- | :--- | :--- | :--- | :--- |
| 1. Sunny Scrapyard | 0 ~ 1,500m | — | 1.0× | 하늘색 + 잔디, 스프링 패드·풍선 다수 |
| 2. Red Canyon | 1,500 ~ 3,500m | Barrier 1: 420 px/s (151 km/h) | 2.0× | 노을 협곡, 강한 상승 기류 |
| 3. Cloud Carnival | 3,500 ~ 6,000m | Barrier 2: 580 px/s (209 km/h) | 3.5× | 파스텔 구름, 구름 바운서·열기구·링 |
| 4. Stratosphere | 6,000 ~ 9,000m | Barrier 3: 740 px/s (266 km/h) | 5.5× | 남색 성층권, 제트 기류·추진 드론 |
| 5. Low Orbit | 9,000m+ | Barrier 4: 920 px/s (331 km/h) | 8.0× | 별빛 + 지구 곡선, 저중력(0.6×) 위성 바운스, 무한 |

- 【v1.1 변경】 "관문 돌파 속도" 열을 **다음 바이옴으로 들어가는 관문의 임계치**로 재배치(원본은 각 바이옴 행에 적혀 있어 해석 모호) — C1, C6.
- 【v1.1 추가】 **단위:** 1 m = 10 px(월드), 표시 km/h = px/s × 0.36 — C6.
- 【v1.1 추가】 **10,000m = ORBIT 이벤트**: 최초 도달 시 슬로모션 + `happytime()` + `reportGameCompletedPercentage(100)` — C7, T6.
- 【v1.1 변경】 `happytime()`은 **Barrier 1~4 최초 돌파 4회 + 최초 ORBIT 1회**만. 신기록마다 호출하지 않음 — C8.

### 3.2 공중 상호작용 오브젝트 6종
- **Spring Pad (지면):** 수직 속도 1.5× 반발 + Boing. 【v1.1 추가】 수직 속도 상한 1,400 px/s.
- **Balloon Cluster (공중):** 슬램으로 터뜨리면 Slam 슬롯 1칸 회복 + 수평 +120 px/s.
- **Speed Ring (공중):** 통과 시 수평 +220 px/s + 콤보 +1. 【v1.1 추가】 수평 상한 2,600 px/s.
- **Thermal Updraft:** 글라이더 상태로 진입 시 상승 가속 −900 px/s²(위쪽).
- 【v1.1 변경】 **Bolt Capsule (보너스 캡슐)** (구 Pinata Crate): 충돌 시 열리며 Bolts 10개 분출 — §1.2.
- **Mud Trap / Sticky Cloud (장애물):** 수평 속도 35% 감소. 【v1.1 추가】 첫 300m에는 배치 안 함.
- 【v1.1 추가】 **콤보:** 2초(120틱) 안에 다음 Ring/Balloon/Pad → 콤보 +1, 콤보당 오브젝트 Bolts +10%(최대 ×2.0). 지면 직접 착지 시 리셋 — G6.
- 【v1.1 추가】 동시 활성 오브젝트 상한 160개, 오브젝트 풀 재사용 — §3.5 리스크.

### 3.3 차고 영구 업그레이드 6종

| 업그레이드 | 최대 Lv | 효과(Lv0 → 최대) | 비용 공식 |
| :--- | :--- | :--- | :--- |
| Sling Tension | 12 | 발사 초속 +12%/Lv (기본 520 px/s) | `40 × (Lv+1)^1.42 × 1.18^Lv` |
| Rubber Armor | 10 | 지면 반발 0.55 → 0.85, 지면 마찰 손실 0.80 → 0.92 | `45 × (Lv+1)^1.40 × 1.18^Lv` |
| Slam Thruster | 8 | Slam 슬롯 2 → 6, 슬램 수평 보너스 140 → 260 px/s | `60 × (Lv+1)^1.48 × 1.18^Lv` |
| Aero Glider | 8 | 글라이드 중력 0.38× → 0.30×, Drag 0.020 → 0.012 /s | `55 × (Lv+1)^1.45 × 1.18^Lv` |
| Sky Boosters | 8 | Pad·Ring·Capsule 생성 밀도 +15%/Lv | `70 × (Lv+1)^1.50 × 1.18^Lv` |
| Bolt Magnet | 6 | 흡수 반경 +25%/Lv, 획득 Bolts +15%/Lv | `80 × (Lv+1)^1.50 × 1.18^Lv` |

- 【v1.1 변경】 비용에 `× 1.18^Lv` 꼬리 추가: 원본 합계 31,162 Bolts는 궤도 1회(≈3,875) 기준 8비행이면 전부 소진되어 엔드게임이 얕음. 새 합계 ≈ 88,400. **봇 튜닝 대상**(BALANCE.md) — §5.
- 【v1.1 추가】 효과 수치를 레벨별로 명시(원본 모호) — G3.
- **스킨 3종:** Boing-Bot(기본), Astro-Plush(2,500m, 중력 0.93×), Turbo-Acorn(6,000m, 링 부스트 +25%). 한 번에 1개 장착 — G7.

### 3.4 【v1.1 추가】 정산 공식과 목표 곡선
- 거리 Bolts = Σ(각 바이옴 안에서 이동한 m × 0.1 × 바이옴 배율)
- 고도 Bolts = 최고 고도 m × 0.02
- 오브젝트 Bolts = 풍선 2, 링 3, 패드 1, 캡슐 10 (× 콤보 배율)
- 신기록 보너스 = (이번 거리 − 이전 최고) m × 0.2 (신기록일 때만)
- 합계 × (1 + 0.15 × Bolt Magnet Lv), 반올림. 첫 비행은 최소 40 보장.
- 목표(봇 "합리적 플레이어", 광고 0회): 첫 비행 150~250m / Barrier 1 돌파까지 8~12비행(5~7분) / Barrier 2 18~25분 / Barrier 3 35~50분 / ORBIT 70~110분 / 전체 최대 120~180분. 정본은 BALANCE.md.

## 4. 타격감 및 시청각 연출
1. **스쿼시 & 스트레치:** 충돌 순간 `scaleX 1.45, scaleY 0.6` → 튕길 때 `0.75, 1.35` (렌더 전용, 물리 충돌 반경 불변).
2. **동적 카메라 줌 & 스피드 라인:** 속도·고도에 따라 `1.0× → 0.55×`, 초고속 구간 스피드 라인. 【v1.1 추가】 화면 위로 벗어나면 상단에 고도 화살표+수치 — T10.
3. **관문 파괴 슬로모션:** 0.35초 동안 0.25×. 【v1.1 변경】 시뮬레이션 dt는 그대로, **틱 소비 속도만** 낮춤(결정론 유지) — D4.
4. **신기록 깃발:** 이전 최고 지점에 깃발, 통과 시 `NEW RECORD!` 배너 + 폭죽. 【v1.1 변경】 `happytime()` 호출 안 함 — C8.
5. **절차적 Web Audio SFX:** 텐션, 캐논 펀치, Boing 피치 스윕, 풍선 팝, 관문 파쇄, 콤보 차임. 【v1.1 추가】 iOS 오디오 복구(`touchend`/`click`에서 `AudioContext.resume()`) — T2. 음악은 【가정·미결 O8: 없음】.

## 5. 수익화 및 광고 QA 준수

CrazyGames [Advertisement Requirements](https://docs.crazygames.com/requirements/ads/)와 [Video ads SDK](https://docs.crazygames.com/sdk/video-ads/) 준수.

### 5.1 광고 배치 매트릭스

| 광고 | 노출 시점 | 조건·제한 | 비광고 대안 |
| :--- | :--- | :--- | :--- |
| **Midgame** | 【v1.1 변경】 비행 종료 → **정산 화면 진입 시**(A4) | 세션 시작 3분 이후 + 첫 세션 3번째 비행 이후. 빈도는 SDK가 제어(`adCooldown`이면 그냥 진행). 업그레이드 구매·설정·차고 이동·LAUNCH 버튼·일시정지에서 **절대 요청 금지**. 해당 정산 화면에 SECOND WIND가 제안되면 midgame 생략(A2) | — |
| **Rewarded #1 `2× BOLTS`** | 정산 화면 | 【v1.1 변경】 (이번 수익 ≥ 100 **그리고** 최근 2비행 동안 미제안) 또는 신기록. 최대 3비행에 1회(A6) | 같은 크기·폰트·색의 `CLAIM 1×` 상시 |
| **Rewarded #2 `SUPER ROCKET`** | 차고(발사 전 정지 화면) | 다음 1회 비행 초속 +35% + 로켓 1개. 비행 중 노출 금지 | 【v1.1 변경】 Bolts 구매: `max(150, round(0.35 × 가장 싼 다음 업그레이드 비용))`(A5) |
| **Rewarded #3 `SECOND WIND`** (구 EMERGENCY ROCKET) | 【v1.1 변경】 **비행이 끝난 뒤 정산 화면**(A1) | 다음 관문 또는 개인 최고까지 남은 거리가 15% 이내로 멈췄을 때. 세션 첫 1회, 이후 5분 쿨다운(버튼에 남은 시간 표시). 보상: 멈춘 위치에서 로켓 재점화(수평 600 px/s, 1.2초)로 비행 이어가기 | 같은 크기의 `LAND (KEEP RESULT)` + Bolts 구매(현재 비행 수익의 50%, 최소 100) |

### 5.2 QA 반려 방지 안전장치
- **동등한 선택 UI:** `CLAIM 1×`, `LAND (KEEP RESULT)`는 광고 버튼과 같은 크기·폰트·명도로 지연 없이 즉시 표시·클릭 가능.
- **광고 표시:** 모든 보상형 버튼에 비디오 아이콘 + `Ad` 텍스트 + 보상 내용("2× BOLTS: +340").
- **비행 중 광고 금지:** 비행 캔버스 위에 광고 버튼·배너 없음(이제 #3도 착지 후) — C4.
- **Basic Launch & AdBlock:** 【v1.1 변경】 `adsDisabled`/`adblock` 에러를 한 번 받거나 `hasAdblock()`이 true면, 그 세션 동안 보상형 버튼을 **비활성(회색) + "Ads unavailable"** 표기로 바꾸고 비광고 대안만 활성. 팝업 금지. `unfilled`/`other`는 "Ad unavailable — try again later" 토스트 후 정상 흐름 — A3.
- **광고 요청 중 UI 차단:** `requestAd()`부터 `adFinished`/`adError`까지 입력 차단 스피너 + 물리 정지 + `gameplayStop`. **음소거는 `adStarted`에서만**, 종료 시 복구. 60초 무응답 가드 타이머.
- **보상 지급:** `adFinished`에서만. 지급 확인 애니메이션/토스트. `adError`는 미지급.
- 【v1.1 추가】 보상형 광고 없이도 모든 관문을 넘을 수 있어야 함(광고 0회 봇으로 검증) — R4.

## 6. UI/UX, 반응형, 현지화
- **논리 해상도:** 1280×720(16:9) 레터박스. 주요 검증 크기: 821×462, 907×510, 1920×1080, 800×450 【v1.1 추가】 + 1216×684, 1366×768, 1080×607(태블릿). DPR 1에서 본문 18px+, 수치 24px+(논리 해상도 기준이 아니라 **실제 화면 픽셀 기준**으로 측정).
- **HUD:** 상단 중앙 거리계 + 다음 관문 진행 바(【v1.1 추가】 "Next: Barrier 2 · 209 km/h"), 상단 좌측 Bolts·속도(km/h)·Slam 슬롯, 상단 우측 음소거(필수)·일시정지, 【v1.1 추가】 로켓 보유 수(보유 시).
- **금지:** 커스텀 전체화면 버튼, 외부 링크·타 게임 홍보·앱스토어 링크.
- **언어:** 영어 기본 필수, `SDK.user.systemInfo.locale` 기반, 없으면 영어 폴백. 【가정·미결 O3: EN + KO】
- 【v1.1 추가】 CrazyGames 앱 safe area 고려(상단 버튼 여백) — T8.
- 【v1.1 추가】 `muteAudio` 설정이 우선. 인게임 음소거 토글이 SDK 음소거를 해제할 수 없음, `addSettingsChangeListener` 구독 — T4.

## 7. 기술 아키텍처 및 물리 스펙

### 7.1 주사율 독립 물리 (`FlightPhysics.ts`)
- 고정 타임스텝 `FIXED_DT = 1/60`, 누적기 상한 `MAX_FRAME_DT = 0.05s`.
- 매 틱:
  - 중력: `vy += (isGliding ? GRAVITY × glideGravityMul : GRAVITY) × biomeGravityMul × skinGravityMul × FIXED_DT` (GRAVITY = 980 px/s²)
  - 항력: `vx *= (1 − dragCoeff × FIXED_DT)`
  - 지면 반발: `y >= GROUND_Y`에서 `vy = −|vy| × e`, `vx *= groundFriction`. 슬램 중이면 `e = min(restitution × 1.45, 0.98)`, `vx += slamHorizontalBonus`.
- 【v1.1 추가】 결정론 규칙 — D1~D4:
  - 입력은 큐에 쌓고 틱 경계에서만 소비. 탭/홀드는 틱 수로 판별.
  - 비행마다 `flightSeed`(32-bit)로 mulberry32 RNG. 시뮬레이션 코드에서 `Math.random`, `Date.now`, `performance.now` 금지.
  - 청크 생성 = `f(flightSeed, chunkIndex, upgrades)` 순수 함수(카메라·해상도 무관).
  - 슬로모션은 틱 소비 속도만 조절.
- **무한 청크 생성(`ChunkSpawner.ts`):** 로봇 X 기준 전방 2,000px까지 생성, 후방 1,000px 지난 오브젝트 풀 반환. 【v1.1 변경】 기준을 "카메라 X" → "로봇 월드 X"로(줌과 무관) — D2.

### 7.2 디렉토리 구조
`docs/ARCHITECTURE.md`가 정본. 【v1.1 변경】 원본 구조에 `src/game/sim/`(DOM 없는 순수 시뮬레이션), `src/game/meta/`(경제·미션·저장 스키마), `tests/`, `scripts/` 추가.

## 8. CrazyGames SDK v3 연동
1. **초기화:** `<head>` 최상단에 `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>`, `await SDK.init()`(9초 타임아웃 가드). 환경이 `crazygames`/`local`이면 실제 SDK, 그 외(`disabled` 등)·로드 실패면 스텁.
2. **라이프사이클:** `loadingStart/Stop`; 발사 대기·비행 중 `gameplayStart`; 정산·차고·SECOND WIND·일시정지·광고 중 `gameplayStop`(상태 변화 시에만, 중복 호출 없음). 탭 전환은 SDK가 처리하므로 별도 이벤트 안 보냄. `happytime`은 §3.1 규칙.
3. **광고:** §5. 콜백은 항상 `adError`까지 전달(문서: adError 없으면 adFinished가 불려 보상이 잘못 지급됨).
4. **클라우드 세이브:** 키 `slingbot_save_v1`(【가정·미결 O1】 이름 변경 시 함께 변경) JSON. 【v1.1 변경】 CrazyGames 환경에선 `SDK.data`만 사용, SDK 없는 환경에서만 localStorage — C10. 읽고 나서 쓰기, 스키마 버전 `v`와 마이그레이션, 손상 값 정화. 저장 시점: 정산 확정, 업그레이드 구매, 스킨 변경, 설정 변경, 미션 완료. 제출 시 "Progress Save: Yes, using the Data module" 필수 — T5.
5. 【v1.1 추가】 `reportGameCompletedPercentage`: Barrier 1/2/3/4 돌파 = 20/40/60/80, ORBIT = 100 — T6. `setGameContext({ bestDistance, biome, upgrades, flights })` — T7.

## 9. 【v1.1 추가】 리텐션(D1/D7)
- **Daily Test Crate:** 하루 1회(UTC 기준 날짜) 무료 선물: Bolts(현재 진행에 비례: 가장 싼 다음 업그레이드 비용의 60%) + 로켓 1. 열 때 보상형 `2×` 선택 가능(대안 `CLAIM 1×`). 연속 출석 표시(보상 증가 없음, 압박 없음).
- **미션 3개 동시(20종 풀):** 예 "한 비행에서 풍선 5개", "Barrier 1을 PERFECT 발사로 돌파", "글라이드로 400m", "콤보 6". 보상 Bolts. 완료 즉시 토스트·저장, 정산 화면에서 교체.
- **다음 목표 HUD**와 **관문 실패 피드백**(§2.1)으로 "다음에 무엇을 하면 되는지" 항상 표시.

## 10. 개발 마일스톤 및 QA 체크리스트
- 마일스톤·태스크: `docs/MILESTONES.md`, `docs/tasks/`. 【v1.1 변경】 원본 M1~M4 → M0~M6(스캐폴딩, 결정론 코어, 월드, 메타, SDK·광고·QA, 리텐션·밸런스, 출시·스토어 에셋).
- QA 체크리스트: `docs/QA_CHECKLIST.md`(원본 §9.2 9개 항목 + v1.1 추가 항목, 항목별 검증 방법).

---

## 부록 A. v1.0 → v1.1 변경 요약
| 영역 | 변경 | 근거 |
|---|---|---|
| 관문 | 매 1,500m → 바이옴 경계 4곳, 실패 처리 정의 | C1, G1 |
| 물리 수치 | 글라이드 0.38×, 슬램 반발 캡 0.98, 단위 1m=10px | C2, C3, C6 |
| 입력 | Esc 삭제, 탭/홀드 9틱, 로켓 = 소모성 | C9, G4, C5 |
| 광고 | #3 → 착지 후 SECOND WIND, midgame = 정산 진입 시, 광고 비활성 처리, 동적 대안 가격, 2× 빈도 | A1~A6 |
| happytime | 최초 관문 4회 + ORBIT 1회만 | C8 |
| 경제 | 비용 × 1.18^Lv, 정산 공식 명시, 목표 곡선 | §5 |
| 저장 | CrazyGames에선 Data 모듈만, 스키마 버전 | C10, T5 |
| 신규 | 일일 선물·미션, 완료율 보고, 게임 컨텍스트, 맥락 힌트 | §7, T6, T7 |
| 명칭 | Bolt Capsule, Test Barrier, (이름 변경 검토) | §3.1, O1 |

## 부록 B. 【가정·미결 O2】 시그니처 메카닉 후보: Re-Sling 앵커
사용자가 O2에서 이 안을 고르면 M2에 태스크 T09b로 추가한다. 고르지 않으면 구현하지 않는다.
- **Sling Anchor(공중 오브젝트 7번째):** 드론에 달린 고리. 바이옴 2부터 800~1,400m 간격으로 등장(Sky Boosters 영향 받음).
- **래치:** 앵커 반경 160px 안에서 홀드(9틱 판별과 동일)하면 글라이드 대신 래치. 로봇과 앵커 사이 고무줄(길이 = 래치 순간 거리, 최소 90px)로 진자 운동(제약 해법, 고정 dt).
- **릴리즈:** 떼는 순간 접선 속도 × **1.25(Sling 보너스)** + 수평 +180 px/s. 진자 최저점 ±10° 안에서 떼면 **PERFECT RE-SLING**(×1.4 + 충격파 + 콤보 +2).
- **제한:** 앵커당 1회, 래치 최대 2.5초(자동 릴리즈). 비행당 최대 앵커 수는 레벨 디자인 데이터로.
- **업그레이드 연계:** Sling Tension이 Re-Sling 보너스에도 +2%/Lv 적용(업그레이드 수를 늘리지 않음).
- **왜 이것인가:** 이름의 "Sling"이 비행 내내 반복되는 핵심 동사가 되고, 1버튼 유지, 경쟁작(Wrecking Launch·Nana to the Moon·Burrito Bison)에 없는 조합. 커버·미리보기 영상의 "한 장면"으로 쓰기 좋음.
