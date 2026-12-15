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
