# Haulerang — PRD v2.0 (정식 기획서)

| 항목 | 내용 |
|---|---|
| 문서 상태 | **정식(canonical)**. 이 문서가 게임 디자인의 단일 기준이다. 숫자는 `docs/BALANCE.md`, 타입은 `docs/DATA_SCHEMAS.md`가 기준 |
| 버전 | 2.0 · 2026-12-12 |
| 대체하는 문서 | `docs/PRD.md`(v1.0 SlingBot, 원본 보존), `docs/archive/PRD_v1.1.md`(v1.1, 보관) |
| 컨셉 변경 이유 | v1(고무 로봇 발사)은 Wrecking Launch·Nana to the Moon·Burrito Bison과 코어가 겹쳐 독창성 리스크가 높았다(`docs/PRD_ANALYSIS.md` §0-A). 소유자가 "부메랑을 멀리 던지고, 돌아올 때 잡아야만 보상 확정"으로 재설계를 승인 |
| 독창성 근거 | `docs/ORIGINALITY_REPORT.md` |
| 플랫폼 | CrazyGames (데스크톱 + 모바일 웹), 가로 16:9 |
| 기술 | TypeScript + Vite + Canvas 2D + Web Audio + CrazyGames HTML5 SDK v3, 런타임 의존성 0 |
| 등급 | PEGI 12 (실제 내용은 더 순함: 폭력 없음) |
| 표기 | `【미결 Dx】` = 소유자 결정 대기(§17). 결정 전까지 적힌 기본값으로 구현하고 데이터/설정으로 바꿀 수 있게 둔다 |

---

## 1. 개요

### 1.1 한 줄 피치
**"멀리 던질수록 많이 벌고, 무겁게 벌수록 잡기 어렵다. 잡아야만 내 것."** — 과수원 너구리 Pip(가칭)이 부메랑으로 과일과 보물을 낚아 오는 측면 2D 런치 & 업그레이드 게임.

### 1.2 장르·타깃
- 장르: 원버튼 스킬 런치 & 업그레이드(아케이드/캐주얼), 푸시 유어 럭(push-your-luck).
- 타깃: CrazyGames 데스크톱·모바일 캐주얼 유저, 10세 이상. 한 투척 4~45초, 한 세션 10~20분, 전체 클리어 약 2시간, 전부 최대 업그레이드 약 2.5~3시간.

### 1.3 시그니처 메카닉 (5종, 조합이 차별점 — 근거는 ORIGINALITY_REPORT §3)
| # | 이름 | 한 줄 |
|---|---|---|
| S1 | **Bank-on-Catch** | 거리 코인·전리품은 부메랑에 실려 있다. 손으로 잡아야 은행 입금, 놓치면 전부 잃는다 |
| S2 | **Stretch & Spin 예산** | 나가는 동안 홀드하면 부메랑을 눕혀 더 멀리 간다. 대신 스핀을 3배로 태운다. 스핀이 바닥나면 실속·추락 |
| S3 | **Heavy Haul** | 낚은 물건이 날에 꽂혀 쌓이고 질량이 된다. 무거울수록 귀환 궤적이 처지고 스핀이 빨리 닳는다 |
| S4 | **Hot Hand 연쇄** | 잡으면 바로 다음 투척. 연쇄마다 은행 배수와 추진력이 쌓여 더 멀리·더 어렵게. 놓치면 리셋 |
| S5 | **Relic Fetch 관문** | 바이옴 끝의 무거운 유물을 잡아서 가져와야 다음 바이옴이 열린다 |

## 2. 디자인 기둥
1. **두 번의 결정, 한 번의 손맛** — 매 투척에서 ① 어디서 돌릴지(Stretch) ② 얼마나 실을지(어떤 과일을 노릴지)를 정하고, ③ 돌아오는 순간 잡는다. 실패의 이유가 항상 내 선택으로 보여야 한다.
2. **원버튼, 공정한 물리** — 누르기/떼기만. 결과는 고정 스텝 결정론 시뮬레이션이 정한다. 같은 입력 = 같은 결과(30~240Hz).
3. **보이는 위험** — 스핀 링, 실린 무게(꽂힌 물건 더미), 손 앞의 "도착 예상 높이" 고스트로 위험을 항상 화면에 보여준다.
4. **한 번만 더** — 잡으면 0.6초 안에 다음 투척 가능. 놓쳐도 요약 화면에서 업그레이드 하나는 거의 항상 살 수 있게 경제를 맞춘다.
5. **10초 안에 손맛** — 로드 후 첫 투척 ≤ 5초, 첫 캐치 ≤ 15초(첫 3투척 캐치 보조).

## 3. 코어 루프

### 3.1 투척 루프 (4~45초)
```text
READY(손에 부메랑) ─홀드─► WIND-UP(파워 게이지) ─떼기─► OUT(나가는 비행: 홀드=Stretch, 물건 낚기)
   ▲                                                         │ vx ≤ 0 (회전점 = 이번 거리)
   │                                                         ▼
   │◄── CAUGHT(은행 입금 + 연쇄+1, 0.6 s 배너) ◄─누르기(타이밍)─ RETURN(돌아오는 비행: 물건 계속 낚임)
   │                                                         │ 지면 충돌 / 손 지나침 / 실속
   └── RUN SUMMARY(실린 것 잃음, 연쇄 리셋, 업그레이드·광고 기회) ◄─ MISSED
```

### 3.2 런(run) 루프 (1~6분)
- **런 = 연속 캐치 한 묶음.** 놓치는 순간 런이 끝나고 요약 화면이 뜬다.
- 런 도중에도 READY 상태에서 **공방(Workshop)** 버튼으로 업그레이드하러 갈 수 있다. 가면 런이 끝난다(연쇄 리셋, 이미 입금된 돈은 안전). → "배수를 키울까, 지금 강해질까"의 선택.

### 3.3 메타 루프 (세션·일)
코인 → 6종 업그레이드 → 더 멀리·더 무겁게 → 유물 회수 → 새 바이옴(코인 배수↑) → 부메랑 모델 해금 → 일일 바구니·주문(미션)·오늘의 바람.

## 4. 조작

| 행동 | 데스크톱 | 모바일/터치 | 상태 |
|---|---|---|---|
| 감아쥐기(파워) | Space 또는 마우스 왼쪽 **홀드** | 플레이 영역 아무 곳 **홀드** | READY |
| 던지기 | 떼기 | 떼기 | WIND-UP |
| Stretch(더 멀리) | 홀드 유지 / 다시 홀드 | 홀드 | OUT 단계만 |
| 잡기 | Space/클릭 **누르는 순간** | 탭 | RETURN 단계 |
| 일시정지 | `P` 또는 화면 버튼 | 화면 버튼 | 언제나 |
| 음소거 | `M` 또는 화면 버튼 | 화면 버튼 | 언제나 |
| 공방 | 화면 버튼 | 화면 버튼 | READY |

규칙:
- **Escape, Ctrl/Cmd+W는 쓰지 않는다**(CrazyGames 금지 키). 키는 `KeyboardEvent.code`로 읽는다(배열 무관). Space·방향키 기본 동작(스크롤) 차단, 우클릭 메뉴 차단.
- 입력은 큐에 쌓고 **틱 경계에서만** 소비한다. 탭/홀드 구분은 틱 수(`HOLD_TICKS = 9`)로 한다. 잡기는 "누름 시작(press edge)"만 본다.
- 던지기 직후 손을 떼지 않고 계속 누르고 있으면 그대로 Stretch가 된다(의도된 원버튼 흐름). 회전점 이후의 누름 유지는 잡기로 인정하지 않는다 — 잡으려면 **새로 눌러야** 한다.
- 모바일 UI 표시 여부는 `SDK.user.systemInfo.device.type`으로 정한다(터치 감지 금지).

## 5. 물리 모델 (결정론, 고정 스텝)

### 5.1 원칙
- `FIXED_DT = 1/60`, 누적기 상한 `MAX_FRAME_DT = 0.05`. 시뮬레이션은 `step(state, tickInput)`에서만 진행.
- 시뮬레이션 코드(`src/game/sim/**`)에는 `Math.random`, 시간 API, DOM, SDK 없음. 난수는 `mulberry32(throwSeed)`.
- 월드 단위: 1 m = 10 px. y는 **위가 +** (지면 y = 0). 손 위치 `HAND = (0, 120 px)`.
- 슬로모션(캐치 캠·유물 회수)은 **렌더의 틱 소비 속도**만 바꾼다. 궤적은 바뀌지 않는다.
- 모든 수치의 시작값은 `BALANCE.md` §2~§4. 아래 식은 구조이며 상수 이름은 `DATA_SCHEMAS.md` `Tuning`/`UpgradeDef`와 같다.

### 5.2 상태
`x, y, vx, vy`(px, px/s), `s`(스핀 0..1), `m`(질량, 1 + 실린 물건), `maxX`, `phase ∈ {WINDUP, OUT, RETURN, STALL, CAUGHT, MISSED}`, `haul[]`(실린 물건 목록), `streak`, 타이머들.

### 5.3 감아쥐기(WIND-UP)와 발사
- 홀드하는 동안 파워 `p`가 삼각파로 0→1→0 (`windPeriodTicks = 72`, 0.6 s 만에 최대).
- `p ≥ 0.92` 구간에서 떼면 **PERFECT THROW**: 속도 ×1.15.
- 초기 스핀 `s0 = 0.90 + 0.10·p`.
- 발사 속도
  `v0 = armSpeed(Arm) × (0.45 + 0.55·p) × (PERFECT ? 1.15 : 1) × (1 + min(0.03·streak, 0.15)) × model.armMul × (tailwind ? 1.25 : 1) × windOfDay.v0Mul`
- 발사 방향: 수평(+x). 높이는 §5.5의 활공선이 만든다(부메랑이 떠오르는 모양을 단순화).

### 5.4 수평 운동: 회귀력과 Stretch (OUT → RETURN)
매 틱:
```text
stretch = (phase == OUT) && input.down && !stallen
turnAcc = OUT:    turnPull(Arm) × model.turnMul × s / √m × (stretch ? 0.35 : 1)   // 손(−x) 방향으로 당김
          RETURN: turnPull(Arm) × model.turnMul × s × returnPullMul(2.0)      // 귀환은 질량 무관, 2배 (T17)
vx += (−turnAcc − cdx(Aerofoil)·vx + biomeWindAx)·dt
x  += vx·dt;  maxX = max(maxX, x)
s  −= spinDecay(Twist) × model.decayMul × (stretch ? 3 : 1) × m × dt         // 무거우면 더 빨리 닳음
if phase == OUT && vx ≤ 0 → phase = RETURN      // 이 순간의 maxX가 이번 투척 거리
if s ≤ stallSpin(0.12) (OUT 또는 RETURN) → STALL
```
- 이상적 거리 ≈ `min(v0, maxVx)² / (2·turnAcc)`. Stretch는 당김을 35%로 줄여 거리를 늘리지만 스핀을 3배로 태운다.
- 질량이 크면 나갈 때 당김이 약해져(√m) **조금 더 멀리** 가지만(관성), §5.5에서 처짐이 커진다 → "무거운 건 멀리 가도 못 돌아온다". 귀환 당김은 질량과 무관하고 2배라서(T17 밸런스: 후반 투척 25–45초, 90초 캡 미도달) 무게의 대가는 시간이 아니라 높이(처짐)다.
- **실속(STALL)**: OUT 또는 RETURN 중 `s ≤ 0.12`가 되면 회귀력·활공이 꺼지고 `vy = −300 px/s`, 수평 항력 ×3으로 떨어진다 → 지면에 닿으면 MISSED(이유 `stall`).
- RETURN에서는 위의 귀환 당김으로 손 쪽으로 가속한다(Stretch는 무시).

### 5.5 수직 운동: 활공선(glide line)과 처짐(sag)
실제 부메랑 공기역학 대신, 읽기 쉽고 조정 가능한 카툰 모델을 쓴다.
```text
arc      = min(arcK × maxX, arcCapPx)                                   // 비행 거리에 비례한 아치 높이
progress = clamp(x / maxX, 0, 1)
sag      = sagK × biome.sagMul × max(0, m / (H(Aerofoil) × s) − 1)       // 스핀 부족·과적일수록 처짐
yTarget  = HAND.y + arc × sin(π/2 × progress) × (phase == RETURN ? 0.6 : 1) − sag × (phase == RETURN ? 1 : 0.3)
vy       = clamp((yTarget − y) × kTrack, −900, +900) + gustVy            // 1차 추종 + 돌풍 임펄스(감쇠)
y       += vy·dt
if y ≤ 0 → MISSED(이유 'ground')
```
- 가볍고 스핀이 충분하면 처짐 0 → 손 높이로 돌아온다. 과적·스핀 부족이면 손 아래로 처져 닿지 않거나 땅에 박힌다.
- 업그레이드 Aerofoil(H↑)·Counterweight(물건 질량↓)·Twist(스핀 소모↓)가 처짐을 줄인다.
- 상승기류 링을 지나면 90틱 동안 `sag × 0.4`, 나가는 길에는 위로 크게 떠오른다(오너 결정 2026-12-18: 상승·하강기류를 극적으로). Cloud Isles는 `biome.sagMul = 0.7`.

### 5.6 물건과 충돌
- 월드는 x축 100 m(1000 px) **청크**로 나뉜다. 청크 내용 = `chunkContent(throwSeed, chunkIndex, biome, unlocks, snagLevel)`의 순수 함수. 생성 기준은 **부메랑의 월드 x**이며 카메라와 무관하다.
- 부메랑은 반지름 `pickupRadius(Snag)`의 원. 물건은 원/띠. 나가는 길과 돌아오는 길 모두 같은 월드를 지나므로 **돌아오는 길에도 낚인다**(이미 낚은 것은 사라짐).
- 물건 종류(값·질량은 BALANCE §5):
  | 종류 | 효과 |
  |---|---|
  | 사과·배·멜론·보석·황금 도토리 | 코인 가치 + 질량. 날에 꽂혀 시각적으로 쌓임 |
  | 회오리 깃털(Whirl Feather) | 스핀 +0.15(최대 1.0), 질량 0 |
  | 상승기류 링 | 90틱 처짐 ×0.4 |
  | 민들레 구름(위험) | 스핀 −0.06 |
  | 연줄(위험) | vx × 0.85 |
  | 돌풍 지대(바이옴) | 수직 임펄스 ±(시드 고정) |
  | 유물(Relic) | 질량 0.15(T17, 원안 0.25), 바이옴당 1개, §9 |
- 위험물은 40 m 이전에 나오지 않는다. 동물을 맞히는 오브젝트는 없다(PEGI·톤).
- 한 투척의 활성 오브젝트 ≤ 120(풀링).

### 5.7 상한·종료
- `maxVx = 2550 px/s`(T17, 원안 3000), 투척 하드캡 `5400 틱(90 s)` — 도달 시 MISSED(이유 `cap`). 밸런스 봇이 어떤 프로필도 캡에 닿지 않음을 증명해야 한다.
- 종료 이유: `caught` · `ground` · `stall` · `passed`(손을 60 px 이상 지나침) · `cap`.

### 5.8 결정론 요구사항 (QA "Consistent Physics")
- 같은 실시간 입력 타임라인을 30/60/144/165/240Hz + 지터에서 넣으면 틱별 상태 해시가 같아야 한다.
- 슬로모션 on/off에서 해시 동일.
- 녹화된 `TickInput[] + throwSeed + Loadout`으로 투척을 그대로 재현할 수 있어야 한다(테스트·봇·프리뷰 영상 녹화에 사용).

## 6. 캐치 메카닉

### 6.1 판정 (시간 기준, 속도 무관 공정성)
RETURN 단계에서 **새 누름**이 들어온 틱에 계산:
```text
ticksToHand = x / max(|vx|, 1)          // 손까지 남은 틱 수(지나쳤으면 음수)
inReach     = |y − HAND.y| ≤ reach(Grip)
if inReach && −passTicks ≤ ticksToHand ≤ goodTicks(Grip):
     quality = |ticksToHand| ≤ perfectTicks(Grip) ? PERFECT : GOOD   → CAUGHT (손이 부메랑으로 스냅)
else whiff → 15틱 동안 잡기 불가 (헛손질 애니메이션)
```
- 시작값: `goodTicks 6 → 12`, `perfectTicks 2 → 4`, `reach 90 → 140 px`, `passTicks 3`(Grip 업그레이드).
- 부메랑이 손을 60 px 이상 지나치거나 땅에 닿으면 MISSED.
- **도착 예상 고스트**: RETURN 동안 손 앞에 "도착 예상 높이" 점과 손의 도달 범위 띠를 그린다(렌더가 시뮬레이션 복제본으로 최대 120틱 미리 계산, 시뮬레이션에는 쓰지 않음).
- **캐치 캠**: `ticksToHand ≤ 24`이면 렌더 틱 소비 0.6×(설정에서 끌 수 있음). 결과는 바뀌지 않는다.

### 6.2 보조
- 생애 첫 3투척: 누르지 않아도 `ticksToHand ≤ 2`에서 자동 캐치(튜토리얼, "TAP TO CATCH!" 표시). 첫 10투척: `goodTicks × 2`.
- 설정 "캐치 보조": `goodTicks × 1.5`, 대신 PERFECT 판정 없음(GOOD 최대). 접근성 옵션.

### 6.3 피드백
- PERFECT: 손바닥 "착" + 금색 링 + 히트스톱 4틱(렌더) + 화면 흔들림 작게.
- GOOD: "탁" + 흰 링. CLUTCH(잡는 순간 `s < 0.25`): "CLUTCH!" 배지.
- MISS: 땅에 박히는 소리, 실린 물건이 흩어지는 연출(코인이 날아가 사라짐 — "잃었다"를 분명히).

## 7. 점수·경제

### 7.1 은행 입금 (S1, S4)
```text
distanceCoins = Σ_바이옴 b (이번 투척이 b 안에서 지난 최대 거리 m) × coinPerM × coinMul[b] × (misty ? 0.25 : 1)
itemCoins     = Σ 실린 물건의 코인
pbBonus       = max(0, distanceM − bestDistanceM) × pbPerM          // 잡았을 때만
base          = distanceCoins + itemCoins + pbBonus
catchMul      = PERFECT 1.2 | GOOD 1.0 ;  clutchMul = s < 0.25 ? 1.25 : 1      // T17 (원안 PERFECT 1.5)
streakMul     = min(1 + 0.08 × streak, 2.0)                         // streak = 이번 런에서 직전까지의 연속 캐치 수 (T17, 원안 0.2·3.0)
bank          = round(base × catchMul × clutchMul × streakMul × windOfDay.coinMul)
생애 첫 캐치  = max(bank, 20)
```
- 잡으면 `bank`가 즉시 지갑으로, `streak += 1`, 다음 투척 추진력 +3%(최대 +15%, T17).
- 놓치면 `bank = 0`(화면에 "떨어뜨린 짐: N 코인"), `streak = 0`, 런 종료 → RUN SUMMARY.
- 시작값: `coinPerM = 0.4`, `coinMul = [1, 1.8, 3, 5, 8]`, `pbPerM = 0.2`.

### 7.2 동적 가격 (후반에도 의미 있게)
- Tailwind(다음 3투척 속도 ×1.25) 코인 가격 = `max(120, round(0.35 × 다음 최저 업그레이드 비용))`.
- Fetch(떨어뜨린 짐 회수) 코인 가격 = `max(80, round(0.6 × 떨어뜨린 짐))`.
- 일일 바구니 = `round(0.6 × 다음 최저 업그레이드 비용 × (1 + 0.1 × min(연속접속일, 6)))`.

## 8. 업그레이드 (공방)
비용 `cost(lv) = round(base × (lv+1)^exp × geo^lv)`, lv = 현재 레벨(후반 레벨은 더 완만한 `lateGeo`). 표는 BALANCE §6.

| ID | 이름(EN/KO) | 최대 | 바뀌는 값(Lv0 → 최대) | 역할 |
|---|---|---|---|---|
| `arm` | Arm Power / 팔 힘 | 16 | 발사 속도 300 → 2,550 px/s, 회귀력 150 → 102 | 거리의 기본 |
| `twist` | Twist / 회전 | 14 | 스핀 소모 0.040 → 0.0028 /s | 긴 비행·Stretch 여유 |
| `aerofoil` | Aerofoil / 날개 | 12 | H 1.10 → 1.70, 항력 0.040 → 0.018 | 처짐 감소, 속도 유지 |
| `grip` | Grip Glove / 장갑 | 12 | GOOD 6→12틱, PERFECT 2→5틱, 도달 90→152 px | 잡기 쉬움 |
| `snag` | Snag Edge / 갈고리 날 | 10 | 낚기 반경 28 → 82 px | 더 많이 낚음(=더 무거워짐) |
| `counterweight` | Counterweight / 균형추 | 12 | 물건 질량 ×1.00 → ×0.31 | 과적 완화 |

부메랑 15종(오너 요청 2026-12-18): READY의 **부메랑** 버튼이 여는 전용 상점에서 그림을 보고 코인으로 사고 장착한다(공방에서는 고르지 않는다). 수치는 BALANCE §3.1.
| 부메랑 | 코인 | 효과 |
|---|---|---|
| 우디 | 0 | 기본형 |
| 페더라이트 | 250 | 거리 10 % 증가 |
| 트라이윙 | 900 | 공중에서 2단 꺾임 |
| 개굴이 | 1,800 | 탭하면 공중 점프 3번 |
| 마그넷 | 3,200 | 물건을 끌어당김 |
| 거북이 | 5,000 | 방해물·하강기류 무시 |
| 바운시 | 7,500 | 땅에서 3번 튕김 |
| 클로버 | 11,000 | 행운의 물건 코인 5배 |
| 골디 | 16,000 | 과일 코인 3배 |
| 눈송이 | 24,000 | 주울수록 가속 |
| 트윈스 | 35,000 | 분신이 함께 주움 |
| 구구 | 50,000 | 손 높이로 알아서 귀환 |
| 윈드라이더 | 75,000 | 모든 바람을 타고 가속 |
| 코멧 | 110,000 | 비행 중 탭하면 로켓 |
| 팬텀 | 160,000 | 놓쳐도 한 번 더 돌아옴 |

유물의 힘(회수 즉시, 영구): 연 처짐 −10 % · 풍향계 던지는 힘 +3 % · 등대 종 잡는 범위 +10 % · 해 나침반 코인 +15 % · 별 랜턴 회전 15 % 오래. 회수 순간 리본에 새로운 힘을 보여 주고 색종이를 뿌린다.
트레일·색상 스킨(코스메틱, 수치 없음)은 주문 보상으로 3종.

## 9. 바이옴·진행 (S5)

| # | 바이옴 | 구간 | 유물(위치) | 코인 배수 | 특징 |
|---|---|---|---|---|---|
| 1 | Orchard Hill / 과수원 언덕 | 0–100 m | 할머니의 연 (95 m) | ×1.0 | 사과·배, 위험물 없음(40 m 이후 민들레) |
| 2 | Windmill Meadows / 풍차 들판 | 100–300 m | 황금 풍향계 (290 m) | ×1.8 | 돌풍 지대, 멜론 |
| 3 | Lighthouse Cliffs / 등대 절벽 | 300–700 m | 등대 종 (680 m) | ×3.0 | 바닷바람(맞바람/뒷바람 구간), 보석 |
| 4 | Sunstone Canyon / 햇돌 협곡 | 700–1,400 m | 해 나침반 (1,380 m) | ×5.0 | 상승기류 기둥, 연줄 |
| 5 | Cloud Isles / 구름 섬 | 1,400–2,500 m | 별 랜턴 (2,450 m) | ×8.0 | 처짐 ×0.7, 황금 도토리 |
| ∞ | Jet Stream / 제트 기류 | 2,500 m~ | — | ×8.0 | 끝없는 기록 경쟁, 개인 최고 깃발 |

- **유물 회수 규칙**: 부메랑이 유물 위치를 지나면 유물이 자동으로 낚인다(질량 0.25). 그 투척을 **잡아야** 회수 완료. 회수 시 다음 바이옴 해금, 슬로모션 연출, `happytime()`, 완료율 보고(20/40/60/80/100%).
- **안개 구역**: 유물 b를 회수하기 전에는 바이옴 b+1 구간이 안개다 — 물건이 생성되지 않고 거리 코인 ×0.25. 거리는 기록되지만 보상이 작아서 "유물을 가져와야겠다"는 동기가 생긴다.
- 개인 최고 거리는 월드에 깃발로 표시. 신기록은 축하 배너만(해피타임 아님).
- `reportGameCompletedPercentage`: 유물 1~5 회수 시 20/40/60/80/100. 게임 시작 시 저장된 진행률로 다시 보고.

## 10. 일일 복귀 장치
| 장치 | 내용 |
|---|---|
| 일일 바구니(Picnic Basket) | UTC 날짜당 1회. 코인 = §7.2 공식(연속 접속일 최대 +60%). 보상형 광고로 2× 가능, 같은 크기의 "1× 받기" 버튼 |
| 주문(Orders) 3개 | 날짜 시드로 풀에서 3개. 예: "한 번에 배 5개 실어 오기", "PERFECT 3연속", "Stretch로 150 m 넘기고 잡기", "보석 2개 동시에 회수", "CLUTCH 캐치 1회". 보상: 코인 또는 트레일. 하루 1회 새로고침(무료) |
| 오늘의 바람(Wind of the Day) | UTC 날짜 시드로 5종 중 1개: Calm(없음) · Tailwind Day(v0 ×1.08) · Gusty(돌풍 2배, 코인 ×1.15) · Updraft Day(처짐 ×0.8) · Dew Harvest(과일 가치 ×1.2). 시작 화면에 표시. 결정론 유지(입력으로 Loadout에 포함) |
| 연속 접속 표시 | 7칸 달력. 하루 빠지면 1칸만 감소(관대) |

## 11. 화면·상태 흐름
```text
BOOT ─► READY(=타이틀. 살아 있는 던지기 화면, 1클릭 이내 첫 투척)
READY ─홀드/떼기─► FLIGHT(OUT/RETURN) ─잡기─► CAUGHT(0.6 s) ─► READY (연쇄 유지)
                                    └─놓침─► RUN_SUMMARY ─► READY | WORKSHOP
READY ─공방 버튼─► WORKSHOP(런 종료) ─► READY
어느 상태든 ─► PAUSED (P/버튼, 탭 숨김) ; 광고 요청 ─► AD_BLOCKING ─► 이전 상태
```
| 상태 | gameplay 이벤트 | 시뮬레이션 | 광고 |
|---|---|---|---|
| READY | start | 대기(바람 깃발만 애니) | 없음 |
| FLIGHT / CAUGHT | start | 진행 | **없음** |
| RUN_SUMMARY | stop | 정지 | midgame(진입 시, 조건부) · 보상형 1개 |
| WORKSHOP | stop | 정지 | 보상형(Tailwind, 일일 바구니 2×) |
| PAUSED / AD_BLOCKING | stop | 정지 | — |

- RUN_SUMMARY 내용: 런 총 입금액, 이번에 떨어뜨린 짐, 최고 연쇄, 거리, 실패 이유 한 줄(쉬운 말로 쓴 원인 + 해결 팁 한 줄, 오너 결정 2026-12-17: "너무 무거워서 장갑 아래로 처졌어요" → "장갑이나 균형추를 강화해 보세요"), 살 수 있는 업그레이드 바로가기, 다음 목표(유물까지 남은 거리).
- HUD: 거리(m), 실린 코인(회색=미확정) / 지갑(금색=확정), 스핀 링, 연쇄 배지(×1.6), 유물까지 남은 거리 막대, 일시정지·음소거 버튼.

## 12. 수익화 (CrazyGames 규칙 준수)
docs.crazygames.com에서 2026-12-12 재확인: `requirements/ads`, `sdk/video-ads`, `sdk/game`, `sdk/data`, `requirements/quality`, `resources/basic-launch-metrics`.

### 12.1 Midgame
- **RUN_SUMMARY 진입 시점에만** 요청(런이 놓침으로 끝난 자연스러운 휴식).
- 조건: 세션 시작 180초 이후, 첫 세션은 3번째 런 이후, **그 요약 화면에 Fetch 보상형을 제안하면 midgame 요청 안 함**(문서: 두 레벨 사이에 midgame과 "보상형으로 이어 하기"를 동시에 두지 말 것).
- 빈도는 SDK가 관리(3분당 최대 1회, `adCooldown`이면 조용히 계속). 공방·설정·일시정지·주문 패널 같은 **탐색 버튼에는 절대 요청 안 함**.

### 12.2 보상형 (모두 비행 화면 밖, 비디오 아이콘 + "Ad", 같은 크기·글꼴·색의 무광고 선택지를 즉시 표시)
| 이름 | 위치 | 보상 | 무광고 대안 | 빈도 제한 |
|---|---|---|---|---|
| **Fetch!** | RUN_SUMMARY(놓친 뒤) | 떨어뜨린 짐 200% 입금(연쇄는 복구 안 됨, T17 — D2) | 코인으로 회수(§7.2) / "놔두기" | 떨어뜨린 짐 ≥ max(60, 0.25×최저 업그레이드)일 때만, 세션 첫 1회 후 300초 쿨다운(타이머 표시) |
| Double Run | RUN_SUMMARY(Fetch가 없을 때만) | 이번 런 입금 총액만큼 추가 | "계속" | 런 총액 ≥ 100 그리고 최근 2런 내 미제안. 최대 3런에 1회 |
| Tailwind | WORKSHOP | 다음 3투척 속도 ×1.25 | 코인 구매(§7.2) | 활성 중엔 숨김 |
| Basket 2× | 일일 바구니 | 바구니 2배 | "1× 받기" | 하루 1회 |

- 보상은 `adFinished`에서만 지급하고 토스트로 확인. `adError`는 지급 안 함 + "광고 없음 — 나중에 다시".
- 광고 흐름: 요청부터 `adFinished/adError`까지 스피너로 입력 차단 + 시뮬레이션 정지 + `gameplayStop`, **`adStarted`에서만 음소거**, 60초 안전 타임아웃.
- `adsDisabled`(Basic Launch)·`adblock`·`hasAdblock()`: 세션 동안 보상형 버튼을 비활성 + "광고를 사용할 수 없어요" 문구로 바꾸고 클릭 불가. 팝업 금지. 게임은 끝까지 플레이 가능(코인 대안 유지).
- 배너 광고: 기본 사용 안 함 `【미결 D5】`.
- 보상형 없이도 진행 가능해야 한다: 밸런스 봇 `noAds` 프로필이 목표 시간 안에 100% 도달(BALANCE §7).

## 13. SDK 연동
- `<head>` 맨 위에서 SDK v3 스크립트 로드(유일한 외부 요청). `loadingStart/Stop`은 부팅 전후.
- `gameplayStart/Stop`은 §11 표대로 상태 변화 시에만(멱등). 탭 이탈에는 보내지 않음(플랫폼이 처리).
- `happytime()`: **유물 1~5 첫 회수에만**(총 5회). 신기록·PERFECT·주문 완료에는 쓰지 않는다.
- `reportGameCompletedPercentage`: 20/40/60/80/100(§9). 단조 증가.
- `setGameContext`: RUN_SUMMARY/WORKSHOP 진입 시 `{bestM, biome, relics, arm, twist, aerofoil, grip, snag, counterweight, streakBest}`; 비행 시작 시 `clearGameContext`는 하지 않고 갱신만.
- Data 모듈: 환경 `crazygames`/`local`에서는 `SDK.data`만 신뢰(먼저 읽고 쓰기). SDK가 없을 때만 localStorage. 키 `haulerang_save_v1`. 제출 시 "Progress Save: Yes, using the Data module" 선택.
- `muteAudio` 설정이 인게임 토글보다 우선, `addSettingsChangeListener` 구독.
- 언어: `systemInfo.locale`, 없으면 영어. 기본 EN + KO `【미결 D3】`.
- 커스텀 전체화면 버튼·외부 링크·교차 홍보·다른 광고 네트워크·분석 도구 없음.

## 14. 아트·오디오
- 스타일: 두꺼운 외곽선의 플랫 카툰, 따뜻한 오후 햇빛. 측면 시점 패럴랙스 3~4층. 바이옴마다 팔레트(`data/biomes.ts`).
- 주인공: 고글 쓴 너구리 Pip(가칭), 둥근 실루엣, 큰 눈, 손에 장갑(Grip 업그레이드가 장갑 모양을 바꿈).
- 부메랑: 120 px 썸네일에서도 읽히는 굵은 V자 + 강한 강조색. **꽂힌 물건 더미**(최대 12개 그리고 "+N" 태그)가 핵심 비주얼. 스핀이 줄면 회전 잔상이 느려지고 흔들림이 커진다.
- 문화적 배려: 아웃백·원주민 문양·디저리두 등 호주 원주민 모티프를 쓰지 않는다. 부메랑은 "과수원 장난감" 맥락.
- 아트 파이프라인: 기본은 Canvas 절차적 드로잉 + 오프스크린 캐시. 커버·핵심 캐릭터만 일러스트로 할지 `【미결 D4】`.
- 오디오: Web Audio 절차적 합성. 휘익(스핀에 비례한 피치), 낚기 "툭", 잡기 "착"(PERFECT는 화음), 떨어짐 "퍽", 유물 팡파르, 바이옴별 짧은 루프 앰비언스(합성). 오디오 파일 없음(ADR 없이는).
- 가독성: 화면상 숫자 ≥ 24 px, 본문 ≥ 18 px(821×462 기준). 색만으로 정보를 전달하지 않는다(실린 코인은 회색+자물쇠 아이콘, 확정은 금색+체크).

## 15. PEGI 12 / 콘텐츠
- 폭력·피·공포 없음. 부메랑은 과일·보물만 낚는다. 동물·사람을 맞히는 오브젝트 없음. 실패 연출은 땅에 꽂히는 코믹한 장면.
- 텍스트 채팅·UGC·외부 링크 없음.

## 16. KPI
### 16.1 CrazyGames Basic Launch 지표 (2026-11-23부터 4개)
| 지표 | 목표 | 설계상 수단 |
|---|---|---|
| 평균 플레이 시간 | ≥ 10분 | 런 루프 + 연쇄 + 유물까지의 명확한 목표 |
| D1 리텐션 | ≥ 12% | 일일 바구니·주문·오늘의 바람, 진행 저장(Data 모듈) |
| 전환(1분 이상 플레이) | ≥ 80% | 타이틀=던지기 화면, 첫 투척 ≤ 5초, 초기 다운로드 ≤ 2 MB |
| 커버 CTR | 카테고리 상위 20% | 커버: 주렁주렁 실린 부메랑이 손으로 돌아오는 순간, 제목만 크게 |

### 16.2 내부 지표 (봇·플레이테스트)
- 첫 캐치 ≤ 15초(보조 포함 100%), 첫 1분 내 3캐치 이상 ≥ 70%.
- 유물 1 회수 중앙값 6~10분, 100% 회수 90~130분(BALANCE §7).
- 투척당 시간: 초반 4~7초 → 후반 25~45초. 90초 캡 미도달.

## 17. 미결 결정 (소유자)
| ID | 질문 | 기본값 |
|---|---|---|
| D1 | 이름 "Haulerang" 확정? 저장소 이름 `Haulerang_WEB`로 변경 | 확정으로 진행(이름은 `src/config.ts`에만) |
| D2 | Fetch 보상형의 회수율: 100%(연쇄 제외) vs 50% | 100% → **200%**(T17 밸런스: 100%면 광고 이득 ≈ 0, BALANCE §7a. 코인 회수는 100% 유지) |
| D3 | 언어: EN+KO / EN만 / 추가 언어 | EN+KO |
| D4 | 아트: 전부 절차적 Canvas vs 커버·캐릭터만 일러스트 | 절차적 + 커버 합성 |
| D5 | 공방 화면 배너 광고 사용 여부 | 사용 안 함 |
| D6 | 주인공 너구리 이름 | Pip(가칭) |
| D7 | 첫 10투척 캐치 보조 폭(×2)과 자동 캐치 3회가 너무 쉬운지 | 유지, 플레이테스트로 조정 |

## 18. 범위 밖
멀티플레이·리더보드(후속 후보: CrazyGames 리더보드 SDK로 "최장 거리 캐치"), 인앱 결제, 계정 연동 UI, 레벨 에디터, 세로 모드.

## 19. 참고
- CrazyGames 문서: https://docs.crazygames.com/requirements/ads/ · https://docs.crazygames.com/sdk/video-ads/ · https://docs.crazygames.com/sdk/game/ · https://docs.crazygames.com/sdk/data/ · https://docs.crazygames.com/requirements/quality/ · https://docs.crazygames.com/requirements/gameplay/ · https://docs.crazygames.com/requirements/game-covers/ · https://docs.crazygames.com/resources/basic-launch-metrics/
- 독창성 조사: `docs/ORIGINALITY_REPORT.md`
