# 독창성 조사 보고서 — 부메랑 런치 게임 (v2 컨셉)

- 조사일: 2026-12-12 (Asia/Ho_Chi_Minh)
- 목적: "부메랑을 멀리 던지고, **돌아올 때 잡아야만 보상이 확정**된다(거리 + 캐치 실력)" + "한 번 더 던지기" 런치 & 업그레이드 루프가
  CrazyGames·Poki·앱스토어·Steam·itch.io에 **이미 같은 조합으로 존재하는지** 확인하고, 겹치지 않는 시그니처 조합을 정한다.
- 방법: 웹 검색(포털·스토어·itch 태그 페이지), 상세 페이지 직접 열람(아래 표의 URL), CrazyGames/Poki 게임 URL 존재 확인(HTTP 404/200),
  itch.io·Steam 검색 제안 API·iTunes Search API 질의. CrazyGames/Poki 사이트 내 검색은 JS 전용이라 직접 질의하지 못했다(한계, §5).
- 결론 요약: **"던지고 잡기"는 흔하고, "멀리 던지고 업그레이드"도 있다. 그러나 둘을 '잡아야 은행에 들어가는 거리 경제'로 묶은 게임은 찾지 못했다.**
  다만 각 반쪽이 이미 있으므로, 아래 §3의 시그니처 5종을 모두 넣어 조합 자체를 차별점으로 만든다. 포기할 상황은 아니다.

---

## 1. 조사 결과 표

겹침 수준: **높음** = 코어 루프 2개 이상 일치 · **중간** = 1개 일치 · **낮음** = 소재(부메랑)만 같음.

### 1.1 부메랑 "던지고 잡기" 계열 (캐치는 있으나 거리 경제·업그레이드 루프 없음)
| 이름 | 플랫폼 | 코어 루프 | 겹침 | 근거 |
|---|---|---|---|---|
| Boomerang Toss (kaifa) | Google Play, 2026-11 업데이트 | 휘는 부메랑으로 나무 과녁 맞히고 돌아올 때 손에서 잡기, 과녁이 점점 멀어짐 | **중간~높음** (던지기+캐치+"one more throw" 문구). 거리 경제·업그레이드·운반 무게 없음, 과녁 맞히기 게임 | https://play.google.com/store/apps/details?id=com.yzngmvemqbpppv.boomerangtoss |
| Boomerang (yayplays) | 웹 | 스와이프로 루프 궤적, 과녁 파괴, 귀환 구간 적중 2배, 놓치면 부메랑 1개 손실, 라운드 10까지 | **중간** (캐치 실패 = 손실). 라운드형 과녁 게임, 업그레이드·거리 없음 | https://yayplays.com/en/boomerang-throw/ |
| Little Arc Club: Boomerang | iOS | 스와이프로 던지고 귀환 궤적을 좌우로 조정, 120 챌린지 + Endless, 데일리 엽서 | **중간** (캐치 귀환 + 데일리). 퍼즐형, 거리·업그레이드 없음 | https://apps.apple.com/us/app/little-arc-club-boomerang/id6826992896 |
| zen boomerang | 웹 (GitHub Pages) | 1인칭, 랜턴·연·기러기 통과 점수, 링이 손에 맞을 때 탭 캐치, PERFECT 연속 → 배수 | **중간** (타이밍 캐치 + PERFECT 배수). 릴랙스 과녁, 업그레이드 없음 | https://vibecruiser.com/v/panamini--zen-boomerang |
| Paper Boomerang (WhimFold) | 웹 | 드래그 조준, 자동 귀환, 끝에서 탭하면 선택적 Perfect Catch, 24 퍼즐 + 데일리 | 낮음~중간 | https://insanaygames.com/boomerang-game |
| Boomerang Delivery | iOS (2026-11) | 비행 중 소포를 모아 귀환 때 우체통에 배달하는 경로 퍼즐 174레벨 | **중간** ("가져와야 인정" 개념). 퍼즐, 무게·거리·업그레이드 없음 | https://apps.apple.com/sg/app/boomerang-delivery/id6827369190 |
| Boomerang Bloom | GamePix 웹 (2026-12-11) | 던진 뒤 달리면 부메랑이 쫓아와 루프로 꽃을 베는 체인 배수 | 낮음 | https://www.gamepix.com/play/boomerang-bloom |
| Boomerang Snipe 3D | 웹 (CrazyGamesOnline/GamePix 등) | 곡선 경로로 적·픽셀 블록 파괴 후 귀환 캐치 | 낮음 | https://www.gamepix.com/play/boomerang-snipe-3d |
| Boomerang Bash | GamePix 웹 | 1v1 리코셰 결투, 캐치 시 즉시 재장전 | 낮음 | https://www.gamepix.com/play/boomerang-bash |

### 1.2 부메랑 "멀리 던지기 + 업그레이드" 계열 (거리·업그레이드는 있으나 캐치 은행 없음)
| 이름 | 플랫폼 | 코어 루프 | 겹침 | 근거 |
|---|---|---|---|---|
| Boomerang Throw: Cutting (Satisfy Labs) | Android (2022–2023) | 나무·케이크 등을 베며 최대한 멀리, 돈 벌어 부메랑 업그레이드 | **중간~높음** (거리+업그레이드). 캐치 없음, 운반 무게 없음, 하이퍼캐주얼 | https://apkpure.com/boomerang-throw-cutting/com.SatisfyLabs.Boomerang |
| Boomerang Simulator | Roblox | 힘 훈련 → 더 멀리, 존 해금, 펫·리버스 | 중간 (거리+업그레이드+존). 캐치 없음, 시뮬레이터 장르 | https://www.roblox.com/games/75688490903192/Boomerang-Simulator |
| +1 Power Every Boomerang Throw | Roblox | 던질 때마다 +1 파워, 월드 봉인 해제, 우주까지 | 중간 | https://creatorexchange.io/roblox-game/10772920055/1-power-every-boomerang-throw |
| Boomerang Run! | iOS | 멀리 던져 풀 베기, 강해지기 | 중간 | https://apps.apple.com/us/app/boomerang-run/id6474233708 |
| the great boomerang championship | itch.io (잼, 2026-06) | 가장 멀리 던지기, 5–10분 분량 | 낮음~중간 | https://thecatmask.itch.io/thegreatboomerangchampionship |
| Carve and Throw a Boomerang | 웹 (2026-11) | 디스크 샌더로 날개 깎기 → 노을 도로에 각도 정해 던지기 → 점수 | 낮음 | https://vibegamer.io/game/carve-and-throw-a-boomerang |
| BOOMERANG (Jogalo) | 웹 | 방향·힘 정해 최대 거리 기록 | 낮음 | https://www.jogalo.com/raciocinio-e-habilidade/boomerang.html |

### 1.3 부메랑 전투·액션 (소재만 같음)
| 이름 | 플랫폼 | 코어 루프 | 겹침 | 근거 |
|---|---|---|---|---|
| Boomerang Fu | Steam/Switch/PS (2020) | 로컬 멀티 파티 격투, 파워업 스택 | 낮음 | https://store.steampowered.com/app/965680/Boomerang_Fu/ |
| Boomerang X | Steam/Switch (2021) | 1인칭 아레나 슈터, 부메랑으로 순간이동 | 낮음 | https://store.steampowered.com/app/1170060/Boomerang_X/ |
| Bamerang | Steam/Switch (2021) | 2–4인 부메랑 격투 | 낮음 | https://store.steampowered.com/app/1236490/Bamerang/ |
| Boomerang Chang (1·2) | CrazyGames (HTML5, 2018) | 언덕 위에서 점프·투척으로 몰려오는 적 생존 | 낮음 | https://www.crazygames.com/game/boomerang-chang |
| Push.io | CrazyGames (2025) | 부메랑으로 상대를 물에 밀어내는 .io, 라운드 사이 업그레이드 | 낮음 | https://www.crazygames.com/game/push-io |
| Chakram Master | CrazyGames (2025) | 차크람 투척 후 그 위치로 순간이동 | 낮음 | https://www.crazygames.com/game/chakram-master |
| Boomerang RPG: Watch out, Dude! | iOS/Android (1M+) | 방치형 RPG, 부메랑 수집·강화 | 낮음 | https://play.google.com/store/apps/details?id=com.superplanet.boomerang |
| Boom Boomeranga, Boomerang Battle Master 3D, Boomerang Knight, Bounce Back(js13k), Rangebound, Boomerang Outlaw 등 | 모바일/itch | 웨이브 생존·로그라이크·액션 | 낮음 | itch 태그 https://itch.io/games/tag-boomerang , Play 검색 결과 |

### 1.4 이미 지적된 런치 장르 (v1 때 확인, 이번에도 유지)
| 이름 | 플랫폼 | 코어 루프 | v2와 겹침 |
|---|---|---|---|
| Wrecking Launch | CrazyGames | 그네 녹색 타이밍 발사 → 공중 슬램 → 바운스, Power/Armor/Bounce/Magnet 업그레이드 | 런치·업그레이드 메타만. 귀환·캐치·운반 없음 → 낮음~중간 |
| Nana to the Moon | CrazyGames | 녹색 타이밍 발사, 홀드 상승/글라이드, 6종 업그레이드, 우주까지 | 위와 같음 → 낮음~중간 |
| Burrito Bison (시리즈) | 웹/모바일 | 타이밍 게이지, 슬램, 속도벽 | 낮음 |
| Learn to Fly / Toss the Turtle | CrazyGames(Flash 에뮬) | 발사·업그레이드·거리 | 낮음 |
| Throw It Higher! | Poki | 떨어지는 공을 타이밍 맞춰 다시 던지며 높이, 업그레이드로 우주까지 | **중간** ("돌아온 것을 타이밍 맞춰 다시 던진다" + 업그레이드). 부메랑·거리 경제·운반 무게·보상 은행 없음 — https://poki.com/en/g/throw-it-higher |

## 2. 무엇이 이미 있고, 무엇이 없나
| 요소 | 이미 있음 | 판단 |
|---|---|---|
| 부메랑 투척 → 귀환 → 타이밍 캐치 | Boomerang Toss, yayplays, zen boomerang, Paper Boomerang, Little Arc Club | 흔함. 단독으로는 차별점 아님 |
| 캐치 실패 = 손실 | yayplays(부메랑 1개), zen(목숨) | 있음. 단 "목숨" 손실이지 **보상 은행** 손실은 아님 |
| 최대 거리 + 업그레이드 | Boomerang Throw: Cutting, Roblox 시뮬레이터들 | 있음. 캐치 없음 |
| 비행 중 수집 → 귀환해야 인정 | Boomerang Delivery(퍼즐) | 퍼즐 레벨형으로 있음. 무게·거리·경제 없음 |
| **비행 중 귀환 시점을 플레이어가 결정(스핀 예산을 태워 더 멀리)** | 찾지 못함 | **신규** |
| **주운 물건이 부메랑 무게가 되어 귀환 궤적을 무너뜨림** | 찾지 못함 | **신규** |
| **캐치해야만 거리·전리품이 은행에 들어가는 런치 경제** | 찾지 못함 | **신규 (핵심)** |
| **연속 PERFECT 캐치 = 즉시 재투척 연쇄(배수·추진력 상승, 실패 시 리셋)** | zen은 PERFECT 배수만 있음, 연쇄 재투척·추진력 없음 | 변형 신규 |
| **바이옴 해금 = 속도벽이 아니라 "무거운 유물을 가져와서 잡기"** | 찾지 못함 (Burrito/Wrecking/SlingBot은 속도 관문) | **신규** |

## 3. 결정: 시그니처 메카닉 5종 (모두 넣는다 — 조합이 차별점)
1. **Bank-on-Catch (잡아야 은행)** — 한 번의 투척에서 번 거리 코인과 전리품은 부메랑에 "실려" 있다. 손으로 잡는 순간에만 은행에 들어가고, 놓치면 전부 잃는다.
2. **Stretch & Spin 예산 (귀환 시점 결정)** — 비행 중 홀드 = 부메랑을 눕혀 회귀력을 줄이고 더 멀리 간다. 대신 스핀을 3배로 태운다. 스핀이 바닥나면 실속(Stall)해 추락한다. "어디서 돌릴지"가 매 투척의 판단.
3. **Heavy Haul (욕심은 무겁다)** — 맞힌 과일·보석·유물이 날에 꽂혀 시각적으로 쌓이고 질량이 된다. 무거울수록 귀환 궤적이 처지고(sag) 스핀이 빨리 닳는다. 더 벌수록 집에 데려오기 어렵다.
4. **Hot Hand 연쇄** — 잡으면 즉시 다음 투척(연쇄). 연쇄 단계마다 은행 배수 +0.2(최대 ×3)와 발사 추진력 +3%(최대 +30%)가 쌓여 더 멀리, 더 어렵게 간다. 놓치면 리셋. "여기서 멈추고 공방(업그레이드)에 갈까, 한 번 더 던질까"가 두 번째 판단.
5. **Relic Fetch 관문** — 각 바이옴 끝의 무거운 유물(연, 풍향계, 등대 종, 해시계 나침반, 별 랜턴)을 낚아 **잡아서 가져와야** 다음 바이옴이 열린다. 진행 관문이 "속도"가 아니라 "귀환 실력 + 무게 관리".

왜 이 조합이면 기존 게임과 안 겹치나:
- 캐치 계열(1.1)은 과녁/퍼즐 레벨이고 거리·업그레이드 메타가 없다 → 우리는 런치 메타 장르.
- 거리 계열(1.2)은 캐치가 없다 → 우리 보상은 캐치에 종속.
- 런치 계열(1.4)은 귀환이 없다 → 우리 비행의 절반은 "돌아오는 길".
- Throw It Higher!는 "돌아온 것을 다시 던지기"가 있으나 수직 공 던지기·자동 누적이다. 우리는 수평 부메랑, 수집물이 무게가 되는 위험, 은행 손실, 귀환 시점 선택이 있다. 표현(카메라·테마·UI)도 겹치지 않게 간다(§4).

## 4. 겉모습 차별화 (CTR·QA "Is your game unique?")
- 테마: 아웃백·호주 원주민 모티프 **쓰지 않음**(부메랑 게임의 흔한 배경이자 문화적 민감성). 대신 "과수원 언덕의 고글 쓴 너구리 수집가"와 과일·보물이 날에 꽂혀 쌓이는 그림.
- 시점: 측면 2D, 던지는 사람은 화면 왼쪽 고정, 카메라는 부메랑을 따라 나갔다가 같이 돌아온다(귀환 시 화면에 손 위치 링이 커짐).
- 커버: 무겁게 과일·보석이 주렁주렁 꽂힌 부메랑이 손으로 돌아오는 순간 + 너구리의 "잡았다" 표정. 다른 부메랑 게임 커버(전투·과녁)와 구분.

## 5. 한계와 남은 확인
- CrazyGames·Poki 사이트 내부 검색은 JS 렌더링이라 직접 조회 못 함. 대신 웹 검색 + 후보 이름 URL 404 확인으로 대체.
- 앱스토어는 iTunes Search API(미국)만, Google Play는 웹 검색 결과로 확인. 지역 스토어·중국 미니게임은 미조사.
- 상표: USPTO/KIPRIS 공식 검색은 하지 않았다(웹 검색으로 명백한 충돌만 배제). 출시 전 KIPRIS·USPTO(Class 9/28/41) 직접 검색 권장.
- 업로드 직전(T19) 이름과 "boomerang catch" 키워드로 CrazyGames·Poki를 한 번 더 확인할 것(신작 유입이 빠름: GamePix에 2026-12-11 신작 부메랑 게임 등장).

## 6. 이름 검토
후보 5개, 2026-12-12 확인. 방법: 정확 문자열 웹 검색, CrazyGames/Poki 게임 URL(`/game/<slug>`, `/en/g/<slug>`) HTTP 상태, itch.io 검색, Steam 검색 제안 API, iTunes Search API.

| 후보 | 충돌 확인 결과 | 판정 |
|---|---|---|
| **Haulerang** (haul + boomerang) | 웹 정확검색 결과 없음. crazygames.com/game/haulerang 404, poki.com/en/g/haulerang 404. itch 검색 무관 결과(Halo Rangers 등)만. Steam 제안 0. iTunes 무관 앱(uShip 등)만. 상표 공식 검색은 미실시 | **채택** — 의미(실어 나르기 + 부메랑)가 시그니처와 정확히 맞고, 발음 쉬움, 검색 독점 가능 |
| Rangeback | 게임 없음(CG/Poki 404, Steam 0). 단 호주 "Rangeback BESS"(배터리 발전 프로젝트), iTunes는 사격장·탄도 앱이 뜸(range = 사격장 연상) | 탈락 — 의미가 약하고 사격 연상, 다른 브랜드와 검색 공유 |
| Fetchrang | 정확검색 결과 없음, CG/Poki 404. 그러나 "Fetch"(Steam 2017), "Fetchr", "Fetch Quest" 등 Fetch 계열 게임·상표가 매우 많음(Class 28 FETCH 상표 다수) | 탈락 — 혼동 위험·검색 묻힘 |
| Far Fetch | Ludum Dare 58 출품작 "Far Fetch" 존재, "Far Fetched"(Steam 예정작, itch 2건, 지리 게임 웹사이트) 다수 | 탈락 — 명백한 동명 |
| Boomerang Haul | 정확검색 결과 없음. 그러나 "Boomerang"은 워너 브라더스 디스커버리의 TV 채널·브랜드 상표이며, 부메랑 게임이 모두 "Boomerang ___" 패턴이라 구분력 없음 | 탈락 — 상표 리스크 + 구분력 부족 |
| (참고) Rang Home | 닌텐도 "Home on the 'Rang"(Super Mario Party 미니게임) | 후보에서 제외 |

- 최종: **Haulerang** · 저장소 슬러그 제안 **`Haulerang_WEB`** · 내부 ID `haulerang` · 세이브 키 `haulerang_save_v1`.
- 캐릭터 가칭 "Pip"(너구리)은 이름 확정 전까지 가칭. 커버에는 게임 제목만 넣는다.
