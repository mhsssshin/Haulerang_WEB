// Player-visible strings (AGENTS §3: nothing hard-coded in UI code). `en` has every key; `ko` mirrors it.
import type { LocaleId } from './ids';

const en = {
  'hint.holdToThrow': 'HOLD TO THROW',
  'hint.releaseToThrow': 'RELEASE!',
  'hint.tapToCatch': 'TAP TO CATCH!',
  'hud.best': 'BEST',
  'hud.metres': '{n} m',
  'throw.perfect': 'PERFECT THROW!',
  'catch.perfect': 'PERFECT!',
  'catch.good': 'NICE CATCH!',
  'catch.clutch': 'CLUTCH!',
  'catch.whiff': 'TOO EARLY',
  'miss.ground': 'DROPPED!',
  'miss.stall': 'STALLED!',
  'miss.passed': 'MISSED!',
  'miss.cap': 'LOST IN THE WIND',
  'hud.paused': 'PAUSED',
  'hud.wind': 'WIND: {name}',
  'ui.mute': 'Sound off',
  'ui.unmute': 'Sound on',
  'hud.pb': 'NEW BEST!',
  'hud.relicCarried': 'RELIC ABOARD — CATCH IT!',
  'relic.retrieved': '{name} RETRIEVED!',
  'relic.kite': "Grandma's Kite",
  'relic.weathervane': 'Golden Weathervane',
  'relic.bell': 'Lighthouse Bell',
  'relic.sunCompass': 'Sun Compass',
  'relic.starLantern': 'Star Lantern',
  'model.unlocked': 'NEW BOOMERANG: {name}',
  'model.woodie': 'Woodie',
  'model.triWing': 'Tri-Wing',
  'model.featherlight': 'Featherlight',
  'biome.orchard': 'Orchard Hill',
  'biome.meadows': 'Windmill Meadows',
  'biome.cliffs': 'Lighthouse Cliffs',
  'biome.canyon': 'Sunstone Canyon',
  'biome.cloudIsles': 'Cloud Isles',
  'biome.jetStream': 'Jet Stream',
  'biome.misty': 'MISTY — bring back the relic',
  'wind.calm': 'Calm',
  'wind.tailwind': 'Tailwind Day',
  'wind.gusty': 'Gusty',
  'wind.updraft': 'Updraft Day',
  'wind.dew': 'Dew Harvest',
} as const;
export type LocaleKey = keyof typeof en;

const ko: Record<LocaleKey, string> = {
  'hint.holdToThrow': '꾹 눌러 던지기',
  'hint.releaseToThrow': '놓아요!',
  'hint.tapToCatch': '탭해서 잡기!',
  'hud.best': '최고',
  'hud.metres': '{n} m',
  'throw.perfect': '퍼펙트 스로!',
  'catch.perfect': '퍼펙트!',
  'catch.good': '나이스 캐치!',
  'catch.clutch': '아슬아슬!',
  'catch.whiff': '너무 일러요',
  'miss.ground': '떨어졌어요!',
  'miss.stall': '실속!',
  'miss.passed': '놓쳤어요!',
  'miss.cap': '바람에 사라졌어요',
  'hud.paused': '일시정지',
  'hud.wind': '오늘의 바람: {name}',
  'ui.mute': '소리 끄기',
  'ui.unmute': '소리 켜기',
  'hud.pb': '최고 기록!',
  'hud.relicCarried': '유물 탑재 — 꼭 잡아요!',
  'relic.retrieved': '{name} 회수!',
  'relic.kite': '할머니의 연',
  'relic.weathervane': '황금 풍향계',
  'relic.bell': '등대 종',
  'relic.sunCompass': '해 나침반',
  'relic.starLantern': '별 랜턴',
  'model.unlocked': '새 부메랑: {name}',
  'model.woodie': '우디',
  'model.triWing': '트라이윙',
  'model.featherlight': '페더라이트',
  'biome.orchard': '과수원 언덕',
  'biome.meadows': '풍차 들판',
  'biome.cliffs': '등대 절벽',
  'biome.canyon': '햇돌 협곡',
  'biome.cloudIsles': '구름 섬',
  'biome.jetStream': '제트 기류',
  'biome.misty': '안개 구역 — 유물을 가져와요',
  'wind.calm': '잔잔함',
  'wind.tailwind': '순풍의 날',
  'wind.gusty': '돌풍',
  'wind.updraft': '상승기류의 날',
  'wind.dew': '이슬 수확',
};

export const LOCALES: Readonly<Record<LocaleId, Readonly<Record<LocaleKey, string>>>> = { en, ko };

/** 'ko-KR' → 'ko'; anything unsupported → 'en' (QA: English fallback) */
export function pickLocale(systemLocale: string, setting: 'auto' | LocaleId = 'auto'): LocaleId {
  if (setting !== 'auto') return setting;
  return systemLocale.toLowerCase().startsWith('ko') ? 'ko' : 'en';
}

export function t(locale: LocaleId, key: LocaleKey, vars?: Record<string, string | number>): string {
  let s: string = LOCALES[locale][key] ?? en[key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
  return s;
}
