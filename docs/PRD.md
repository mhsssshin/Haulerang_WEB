# Product Requirements Document (PRD): SlingBot — Bounce to Orbit

**Document Purpose:** 클래식 플래시 발사 게임(예티스포츠·Learn to Fly·Burrito Bison 계보)의 즉각적인 중독성을 현대적으로 재해석해, 크레이지게임즈(CrazyGames) QA 독창성·PEGI 12 기준을 완벽히 통과하고 "딱 한 번만 더 발사!" 루프로 높은 세션 시간과 수익을 창출하는 **런치 & 거리 업그레이드 액션 게임** 상세 기획서입니다.  
**Target Platform:** CrazyGames (Desktop Web & Mobile Web, 16:9 Responsive)  
**Target Rating:** PEGI 12  
**Target Tech Stack:** TypeScript + Vite + HTML5 Canvas 2D (2D Ballistic, Elasticity & Drag Physics) + Web Audio API + CrazyGames HTML5 SDK v3  

## 1. 제품 개요 및 클래식 런치 장르 현대화 전략

### 1.1 한 줄 컨셉 (High-Concept Pitch)
**"타이밍에 맞춰 고무 장갑 테스트 로봇(Boing-Bot)을 초대형 슬링 캐논으로 쏘아 올리고, 공중 급강하 바운스(Slam)와 글라이더로 트램펄린·기구·드론을 밟아 가속하며 5개 구역 관문을 부수고 우주 궤도까지 날아가는 물리 런치 업그레이드 액션 게임."**

### 1.2 예티스포츠(원판) 대비 QA 통과·수익화 개선 포인트
- **PEGI 12 & 독창성 완벽 대응:** 동물을 방망이로 때리는 연출 대신, 유쾌한 카툰 스타일의 **고무 탄성 테스트 로봇(Boing-Bot)**을 초대형 스프링 슬링샷으로 발사하는 오리지널 IP로 클론·폭력성 반려 위험을 원천 차단합니다.
- **수동 관전 → 능동적 공중 조작(Active Skill):** 발사 후 지켜보기만 하는 구식 구조를 탈피해, 공중에서 **급강하 스매시(Dive-Slam)**로 점프대·풍선·부스터를 직접 밟고 **글라이더**로 상승 기류를 타는 손맛을 더해 Basic Launch 플레이 시간 지표를 크게 끌어올립니다.
- **"딱 한 번만 더!" 업그레이드 중독성:** 매 비행(30~60초)마다 획득한 **Bolts(재화)**로 발사력·탄성·부스터·글라이더를 강화하면 다음 비행 거리가 눈에 띄게(예: `180m → 420m → 1,100m`) 늘어나며, 15분 이상의 긴 세션과 자연스러운 보상형 광고 수요를 만듭니다.

## 2. 핵심 게임플레이 루프 및 온보딩

### 2.1 발사–공중 제어–관문 돌파–업그레이드 루프
1. **타이밍 발사 (1클릭, 2초):** 화면 좌측 발사대에서 각도/파워 게이지가 진동할 때 클릭(또는 `Space`)하면 발사. 중앙 골드 구간(Sweet Spot) 적중 시 **PERFECT LAUNCH (`1.35×` 초속 + 충격파)** 발동.
2. **능동적 공중 비행 (30~60초):**
   - **급강하 스매시 (`Space` / 클릭 탭):** 공중에서 아래로 급강하해 지면이나 공중 오브젝트(트램펄린, 열기구, 스프링 드론)를 강타하면 **1.6× 탄성 반발력**으로 더 높고 빠르게 튕겨 오릅니다(충전식 Slam 게이지).
   - **포켓 글라이더 (클릭/스페이스 길게 누르기):** 중력을 60% 줄이고 상승 기류(Thermal Updraft)를 타며 수평 거리를 극대화합니다.
3. **구역 관문 파괴 (Biome Gate Smash):** 매 `1,500m`마다 거대한 **브레이커 게이트(Cargo Wall)**가 등장합니다. 임계 속도 이상으로 충돌하면 슬로우 모션과 함께 산산조각 나며 다음 구역(보상 배율 증가)으로 돌파합니다.
4. **착지 정산 & 차고 업그레이드:** 속도가 `0`이 되면 이동 거리 + 최고 고도 + 파괴 오브젝트 + 신기록 보너스를 합산해 **Bolts**를 지급하고, 하단 차고(Garage)에서 즉시 업그레이드 후 원클릭 재발사합니다.

### 2.2 1클릭 즉시 진입 온보딩
- 타이틀 화면 자체가 발사대에 장전된 Boing-Bot의 라이브 화면이며, 게이지가 움직이는 상태에서 화면을 1번 클릭(또는 `LAUNCH` 클릭)하면 즉시 첫 비행이 시작됩니다.
- 첫 비행 중 공중에 떴을 때 화면 중앙 하단에 `TAP TO SLAM!` 3단어 힌트만 2초간 띄워 공중 급강하 바운스 조작을 즉시 체득하게 합니다.

### 2.3 조작 체계 (Desktop & Mobile)

| 입력 장치 | 발사 (타이밍) | 공중 급강하 스매시 (Dive-Slam) | 글라이더 전개 | 로켓 부스터 (해금 시) | 일시정지 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 데스크톱 | 좌클릭 또는 `Space` | 공중에서 짧은 클릭 / `Space` 탭 | 클릭 / `Space` 길게 유지 | `W` 또는 우클릭 | `P` / `Esc` |
| 모바일 터치 | 화면 탭 | 공중에서 화면 짧은 탭 | 화면 길게 누르기 | 우측 하단 `ROCKET` 버튼 | 상단 `\|\|` |

- **필수 처리:** `Space` 스크롤 방지(`e.preventDefault()`), 모바일 `touch-action: none`.

## 3. 5단계 스카이 바이옴, 공중 오브젝트 및 업그레이드 설계

### 3.1 5단계 거리 바이옴 (0m → 10,000m+ 우주 궤도)

| 바이옴 | 거리 구간 | 관문 돌파 속도 | 보상 배율 | 시각 팔레트 & 특징 |
| :--- | :--- | :--- | :--- | :--- |
| **1. Sunny Scrapyard** | `0 ~ 1,500m` | `420 px/s` | `1.0×` | 청량한 하늘색 + 잔디밭, 스프링 타이어·트램펄린 다수 |
| **2. Red Canyon** | `1,500 ~ 3,500m` | `580 px/s` | `2.0×` | 노을 오렌지 협곡, 강한 **상승 열기류(Thermal)** 등장 |
| **3. Cloud Carnival** | `3,500 ~ 6,000m` | `740 px/s` | `3.5×` | 구름 위 파스텔 하늘, 뭉게구름 바운서·열기구·링 부스터 |
| **4. Stratosphere** | `6,000 ~ 9,000m` | `920 px/s` | `5.5×` | 짙은 남색 성층권, 제트 기류 터널·고속 추진 드론 |
| **5. Low Orbit (Endgame)** | `9,000m+` | 무한 모드 | `8.0×` | 우주 별빛 + 지구 곡선, 저중력 위성 바운스 (`SDK.game.happytime()`) |

### 3.2 공중 상호작용 오브젝트 6종
- **Spring Pad (지면):** 착지 시 수직 속도 `1.5×` 반발 + 경쾌한 보잉(Boing) 효과음.
- **Balloon Cluster (공중):** 공중 스매시로 터뜨리면 즉시 **Slam 게이지 1칸 회복 + 속도 부스트**.
- **Speed Ring (공중 고리):** 통과 시 수평 속도 `+220 px/s` + 콤보 배율 증가.
- **Thermal Updraft (상승 기류):** 글라이더 전개 상태로 진입하면 고도가 급상승.
- **Pinata Crate (보너스 상자):** 충돌 시 파괴되며 황금 Bolts 10개 분출.
- **Mud Trap / Sticky Cloud (장애물):** 밟으면 속도 35% 감속 — 글라이더나 스매시 타이밍으로 회피 유도.

### 3.3 차고 영구 업그레이드 6종 (Garage Meta-Progression)

| 업그레이드 | 최대 레벨 | 효과 | 비용 공식 (Bolts) |
| :--- | :--- | :--- | :--- |
| **Sling Tension** | 12 | 초기 발사 속도 +12% / 레벨 | `40 * (Lv + 1)^1.42` |
| **Rubber Armor** | 10 | 지면 반발 계수(Restitution `0.55 → 0.85`), 감속 저항 증가 | `45 * (Lv + 1)^1.4` |
| **Slam Thruster** | 8 | 공중 급강하 최대 충전 횟수(`2 → 6회`) & 스매시 반발력 증가 | `60 * (Lv + 1)^1.48` |
| **Aero Glider** | 8 | 글라이더 양력 증가, 공기 저항(Drag) 감소 | `55 * (Lv + 1)^1.45` |
| **Sky Boosters** | 8 | 필드 내 트램펄린·스피드 링·보너스 상자 생성 밀도 +15% | `70 * (Lv + 1)^1.5` |
| **Bolt Magnet** | 6 | 공중 코인 흡수 반경 +25% & 획득 Bolts 배율 +15% | `80 * (Lv + 1)^1.5` |

- **스킨 & 기체 해금 3종 (목표 동기 부여):** 기본 **Boing-Bot**, `2,500m` 달성 해금 **Astro-Plush** (저중력 보너스), `6,000m` 달성 해금 **Turbo-Acorn** (스피드 링 부스트 +25%).

## 4. 타격감 및 시청각 연출("Game Juice")

런치 게임의 재미 80%는 **속도감과 바운스 탄성 연출**에서 나옵니다.
1. **스쿼시 & 스트레치 (Squash & Stretch):** 지면·트램펄린에 부딪히는 순간 로봇이 납작하게 찌그러졌다가(`scaleX: 1.45, scaleY: 0.6`) 튕겨 오르며 길게 늘어나는(`scaleX: 0.75, scaleY: 1.35`) 탄성 애니메이션 적용.
2. **동적 카메라 줌 & 스피드 라인:** 속도가 빠르고 고도가 높을수록 카메라가 부드럽게 줌아웃(`1.0× → 0.55×`)되어 시야를 넓히고, 초고속 구간에서는 화면 가장자리에 만화풍 화이트 스피드 라인을 표시합니다.
3. **관문 파괴 슬로우 모션:** `1,500m` 관문을 돌파할 때 `0.35초`간 시간 배율을 `0.25×`로 낮추며 파편이 사방으로 터지는 쾌감을 극대화합니다.
4. **신기록 깃발 (Personal Best Flag):** 이전 최고 거리 지점에 빛나는 붉은 깃발을 세워두고, 이를 통과하는 순간 `NEW RECORD!` 배너와 폭죽 파티클 + `SDK.game.happytime()`을 발동합니다.
5. **절차적 Web Audio SFX:** 고무줄 당김 텐션음, 발사 대포 펀치, 탄성 바운스 피치 스윕(Boing!), 풍선 팝, 관문 유리/목재 파쇄음, 콤보 상승 차임벨.

## 5. 수익화 및 크레이지게임즈 광고 QA 준수 규격

크레이지게임즈 [Advertisement Requirements](https://docs.crazygames.com/requirements/ads/)를 100% 준수합니다.

### 5.1 광고 배치 매트릭스

| 광고 유형 | 노출 시점 | 조건 및 제한 | 비광고 대안 (필수) |
| :--- | :--- | :--- | :--- |
| **Midgame Ad** | 착지 정산 및 업그레이드 후 `LAUNCH AGAIN` 클릭 시 | 3~4회 비행마다 자연스러운 시작 전환에 호출(SDK가 최대 3분당 1회 자동 제어). 업그레이드 구매·설정 클릭 시 호출 **절대 금지**. | 해당 없음 |
| **Rewarded Ad #1** | 비행 종료 정산 모달 (`2× BOLTS PAYOUT`) | 해당 비행 수익이 100 Bolts 이상이거나 신기록 경신 시 1회 제안. | 동일 크기·폰트·색상의 `CLAIM 1×` 버튼 상시 제공 |
| **Rewarded Ad #2** | 차고 준비 화면 (`SUPER ROCKET LAUNCH` 1회 버프) | 발사 전 정지 화면에서만 표시(비행 중 노출 금지). 다음 1회 비행 초속 +35% 및 공중 로켓 1회 지급. | `150 Bolts`로 동일 부스터 구매 가능 |
| **Rewarded Ad #3** | 관문 직전/신기록 근접 시 멈춤 직전 (`EMERGENCY ROCKET`) | 비행당 최대 1회, 속도가 거의 멈출 때 관문까지 `15%` 이내인 경우에만 일시정지 모달로 제안. **직후 Midgame 광고 연속 호출 금지.** | `100 Bolts` 사용 또는 동일 스타일의 `LAND NOW` 버튼 |

### 5.2 QA 반려 방지 안전장치
- **동등한 선택 UI:** `CLAIM 1×`, `LAND NOW` 버튼은 보상형 광고 버튼과 동일한 크기·폰트·명도 대비로 지연 없이 즉시 클릭 가능해야 합니다.
- **명확한 광고 아이콘:** 모든 보상형 버튼에 비디오 아이콘 + `Ad` 텍스트를 명시합니다.
- **비행 중 광고 노출 금지:** 공중 비행이 진행되는 캔버스 위에는 광고 버튼이나 배너를 배치하지 않습니다.
- **Basic Launch & AdBlock 대응:** 광고 비활성화 또는 `adError` 시 절대 멈추지 않고 즉시 정상 흐름으로 복귀하며, 먹통 버튼이 남지 않도록 `Ad unavailable — try again later` 안내와 Bolts 대안 버튼만 유지합니다.
- **광고 요청 중 UI 차단:** `requestAd()` 호출부터 `adFinished`/`adError`까지 입력 차단 스피너 표시, `adStarted`에서 오디오 음소거 및 물리 정지, 종료 시 복구.

## 6. UI/UX, 반응형 레이아웃 및 현지화 규격

- **논리 해상도:** `1280 × 720` (16:9). 데스크톱 비전체화면(`821×462`, `907×510`), 전체화면(`1920×1080`), 모바일(`800×450`) 및 `devicePixelRatio: 1`에서 숫자와 속도계가 선명히 읽히도록 굵은 카툰 산세리프 폰트(본문 `18px+`, 거리/속도 수치 `24px+`)를 사용합니다.
- **HUD 구성:**
  - 상단 중앙: 대형 실시간 거리계(`1,420 m`) + 다음 관문까지의 진행 바.
  - 상단 좌측: 보유 Bolts, 현재 속도(`km/h`), 공중 Slam 충전 슬롯(번개 아이콘).
  - 상단 우측: **음소거 토글 버튼(필수)**, 일시정지 버튼.
- **금지 요소:** 커스텀 전체화면 버튼 금지, 외부 게임 홍보 및 앱스토어 링크 금지.
- **언어 및 등급:** 영어(English) 기본 필수(`SDK.user.systemInfo.locale` 기반 로케일 감지 및 영어 폴백), 유쾌한 카툰 로봇 테마로 **PEGI 12** 완벽 준수.

## 7. 기술 아키텍처 및 2D 탄도·바운스 물리 스펙

### 7.1 주사율 독립 탄도·탄성 물리 (`FlightPhysics.ts`)
60Hz, 144Hz, 165Hz 모든 모니터에서 동일한 발사 각도와 파워로 발사하면 **항상 일관된 궤적과 거리**가 나오도록 고정 타임스텝을 적용합니다.
- **고정 타임스텝:** `FIXED_DT = 1 / 60`, 누적기 상한 `MAX_FRAME_DT = 0.05s`.
- **물리 갱신 공식 (매 틱):**
  - 중력: `vy += (isGliding ? GRAVITY * 0.38 : GRAVITY) * FIXED_DT`
  - 공기 저항(Drag): `vx *= (1 - dragCoeff * FIXED_DT)`
  - 지면 반발: `y >= GROUND_Y` 충돌 시 `vy = -Math.abs(vy) * restitution`, 마찰 감속 `vx *= groundFriction` (단, `isSlamming` 상태면 `restitution * 1.45` 보너스 및 수평 가속 `+140 px/s`).
- **무한 스크롤 청크 생성기 (`ChunkSpawner.ts`):** 카메라 X 좌표 전방 `2,000px` 구간을 절차적으로 채우고 후방 `1,000px` 이전 오브젝트는 풀로 반환해 메모리 누수 없이 60 FPS를 유지합니다.

### 7.2 프로젝트 디렉토리 구조
```text
slingbot-bounce-to-orbit/
├── index.html                   # CrazyGames SDK v3 <script> 최상단 로드
├── package.json
├── tsconfig.json
├── vite.config.ts               # base: './' 상대 경로 빌드 필수
├── README.md
├── .gitignore
└── src/
    ├── main.ts                  # SDK.init() -> SaveManager.load() -> Engine.start()
    ├── core/
    │   ├── Engine.ts            # 60Hz Fixed-Timestep + 16:9 ResizeObserver + Dynamic Zoom Cam
    │   ├── InputManager.ts      # 통합 Pointer/Keyboard 입력 (Tap vs Hold 판별)
    │   ├── AudioManager.ts      # Web Audio 텐션/대포/보잉/파쇄음 신스 + 음소거 연동
    │   └── SaveManager.ts       # CrazyGames SDK.data 래퍼 + offline localStorage 폴백
    ├── sdk/
    │   └── CrazyGamesAdapter.ts # SDK v3 래퍼 (local / crazygames / disabled / AdBlock)
    ├── game/
    │   ├── FlightPhysics.ts     # 탄도·글라이더·스매시·반발·관문 충돌 물리
    │   ├── ChunkSpawner.ts      # 5개 바이옴별 오브젝트·상승기류·관문 절차적 생성
    │   └── data/                # biomes.ts, upgrades.ts, skins.ts, locales.ts
    └── ui/
        ├── SkyRenderer.ts       # 패럴랙스 배경, 스쿼시&스트레치 로봇, 스피드라인, 깃발
        └── GarageOverlay.ts     # 정산/차고 업그레이드/스킨/광고 스피너 모달
```

## 8. CrazyGames HTML5 SDK v3 연동 명세

[CrazyGames SDK v3 공식 문서](https://docs.crazygames.com/sdk/intro/) 규격을 따릅니다.
1. **초기화:** `<head>` 최상단에 `<script src="https://sdk.crazygames.com/crazygames-sdk-v3.js"></script>` 삽입 후 `await window.CrazyGames.SDK.init()` 완료 대기.
2. **라이프사이클:** 로딩 구간 `loadingStart()` / `loadingStop()`, 발사 대기 및 비행 중 `gameplayStart()`, 정산·차고·긴급 로켓 모달·일시정지 시 `gameplayStop()`, 관문 최초 돌파·신기록 경신·우주 궤도 도달 시 `happytime()` 호출.
3. **광고 처리:** `SDK.ad.requestAd("midgame" | "rewarded", callbacks)` 호출 즉시 입력 차단 스피너 표시, `adStarted`에서 오디오 음소거 및 물리 정지, `adFinished` 및 `adError`에서 해제·복구.
4. **클라우드 세이브:** 키 `slingbot_save_v1`에 최고 거리(`bestDistance`), 보유 Bolts, 차고 업그레이드 6종 레벨, 해금 스킨, 최고 도달 바이옴, 음소거 설정을 JSON으로 `SDK.data.setItem()` / `getItem()`에 저장.

## 9. 개발 마일스톤 및 CrazyGames QA 체크리스트

### 9.1 에이전트 구현 마일스톤
1. **Milestone 1 (Launch & Bounce Core):** Vite + TS 세팅, 60Hz 고정 타임스텝 탄도·반발 물리, 각도/파워 타이밍 발사대, 공중 Dive-Slam & 글라이더, 스쿼시&스트레치 연출 구현.
2. **Milestone 2 (5 Biomes & Gate Smash):** 무한 청크 스포너, 공중 오브젝트 6종, 1,500m 관문 슬로우모션 파괴, 신기록 깃발, 동적 줌 카메라, Web Audio 효과음 구현.
3. **Milestone 3 (Garage Meta & Skins):** 차고 업그레이드 6종, 기체 스킨 3종, 비행 정산 화면, 영어/로케일 시스템, 모바일 터치 UI 구현.
4. **Milestone 4 (SDK v3 & QA Hardening):** `CrazyGamesAdapter.ts` 통합, AdBlock/광고 비활성화 폴백 테스트, `144Hz` 물리 궤적 일관성 및 `821×462` 가독성 검증, `dist/` ZIP 패키징.

### 9.2 최종 QA 통과 체크리스트
- [ ] 초기 다운로드 20MB 이하, 전체 250MB 이하, 파일 수 1,500개 이하, 모든 에셋이 상대 경로(`./`)인가?
- [ ] `60Hz`와 `144Hz` 환경에서 동일 각도·파워 발사 시 비행 거리와 반발 궤적이 동일한가?
- [ ] `821×462`, `907×510`, `1920×1080`, `800×450` 화면에서 거리계·Slam 게이지·차고 모달이 겹치거나 잘리지 않는가?
- [ ] 1클릭 발사 후 10초 이내에 공중 바운스와 업그레이드 재화 획득의 재미를 체감할 수 있는가?
- [ ] 커스텀 풀스크린 버튼, 외부 게임 링크, 앱스토어 링크가 완전히 없는가?
- [ ] 영어 UI가 기본 적용되며 PEGI 12 기준(비폭력 카툰 로봇 테마)을 충족하는가?
- [ ] AdBlock 활성화 및 Basic Launch(광고 비활성화) 상태에서 멈춤이나 먹통 버튼이 없는가?
- [ ] 보상형 광고의 `CLAIM 1×`, `LAND NOW` 버튼이 광고 버튼과 동등한 스타일로 즉시 노출되는가?
- [ ] CrazyGames Preview Tool에서 `loadingStart/Stop`, `gameplayStart/Stop`, `requestAd`, `SDK.data` 이벤트가 정상 기록되는가?
