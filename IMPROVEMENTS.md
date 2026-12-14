# Improvements & Backlog

로롱(AI)이 게임 검수·트렌드 분석 중 발견한 버그, 품질 저하 요소, 타 게임 벤치마크 아이디어를 적립하는 파일입니다. Claude Code로 개발하거나 스토어를 갱신할 때 참고용으로 읽고, 항목을 처리하면 `✅ 반영 완료`로 옮겨 날짜와 커밋을 남깁니다.

- 형식: `- **[P1]** 한 줄 제목 — 증상·근거 → 원하는 결과. (발견 YYYY-MM-DD)`
- `P1` 심사 반려·이탈로 이어지는 것 / `P2` 체감 품질 / `P3` 있으면 좋은 것
- 확실한 근거가 있는 사실만 적고, 직접 확인하지 않은 추정은 "확인 필요"로 표시합니다. 같은 내용은 중복으로 적지 않습니다.

## 🐛 버그 / 품질 저하 (Bugs & Quality Issues)

- **[P1] M1 플레이 슬라이스 (T04–T06)** — M0 기초와 T03 엔진·입력은 반영됐지만(아래 완료 항목), 아직 던지기·비행·복귀·잡기 시뮬레이션과 화면이 없어 플레이할 수 있는 것이 없습니다. → T04(감아쥐기·발사·OUT 비행·Stretch·스핀·정지) → T05(복귀·활공선·처짐·틱 단위 캐치 판정·결정론 매트릭스) → T06(렌더러·HUD)로 “한 번의 클릭 → 던지기·늘어나기·복귀·잡기”, 30–240Hz 판정 매트릭스 초록, 첫 3회 어시스트 캐치와 1회성 힌트(T06 수용 기준)까지 확보. (발견 2026-12-13, 2026-12-15 M0 반영 후 갱신)

## ✨ 재미·트렌드 아이디어 (Fun & Benchmark Ideas)

_아직 등록된 항목이 없습니다._

## 🎨 스토어 에셋 / QA 개선 (Store & QA Polish)

_아직 등록된 항목이 없습니다._

## ✅ 반영 완료 (Done)

- **[P1] 구현 착수 — M0 기초 + 엔진 루프 (T01–T03)** — 게임 코드 0줄이던 저장소에 기초를 구현했습니다. T01: 스캐폴드(Vite·TS strict·런타임 의존성 0), Node 테스트 러너와 sim 순수성 검사, Playwright e2e 골격, 벤치, 릴리스 zip 스크립트(루트 index.html·상대 경로·SDK 외 외부 URL 거부·파일/용량 한도). T02: CrazyGames SDK v3 어댑터(실제/스텁, 9초 init 경쟁, 광고 `done()` 정확히 1회 + 60초 가드, happytime 유물 1–5 한정, 완료율 단조 증가, `?adfast/adfail/adblock/adsdisabled/muteAudio/device`)와 SaveManager(SDK.data → localStorage → 메모리, 19개 sanitize 케이스, 300ms 디바운스·즉시 저장·16KB 가드), rng·UTC dayKey. T03: 고정 스텝 엔진(틱 스케일 1/0.6/0.3/0), 16:9 스테이지(백킹 ≤ 2560×1440), 틱 경계 입력(30/60/144/165/240Hz + 지터에서 동일 TickInput, Escape 미사용, AZERTY code 매핑). 검증: `npm test` 29/29, e2e E00·E03·E20s·E20(실제 SDK local 모드: `loadingStart, init:local, data.getItem, loadingStop, gameplayStart`, 데모 보상형 광고 adStarted→adFinished) 통과, 깨끗한 클론에서 전 명령 통과, 릴리스 zip 2파일 7.7KB. (2026-12-15, `36e9aa9` `b58c450` `55b914b`)
