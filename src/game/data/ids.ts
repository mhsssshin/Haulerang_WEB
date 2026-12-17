// Id sets and upgrade caps the save layer needs to sanitize (DATA_SCHEMAS §ids, BALANCE §6 "Max").
// The full content definitions (stats, costs, names) arrive with their tasks (T07, T08, T12); they must use these ids.
export type BiomeId = 1 | 2 | 3 | 4 | 5 | 6;
export type RelicId = 'kite' | 'weathervane' | 'bell' | 'sunCompass' | 'starLantern';
export type UpgradeId = 'arm' | 'twist' | 'aerofoil' | 'grip' | 'snag' | 'counterweight';
export type ModelId = 'woodie' | 'featherlight' | 'triWing' | 'frog' | 'magnet' | 'shell' | 'bouncy' | 'clover' | 'golden' | 'snowball' | 'twins' | 'pigeon' | 'windrider' | 'comet' | 'phantom';
export type TrailId = 'none' | 'petals' | 'sparkle' | 'rainbow';
export type LocaleId = 'en' | 'ko';
export type WindOfDayIdT = 'calm' | 'tailwind' | 'gusty' | 'updraft' | 'dew';
export type HintId = 'holdToWind' | 'releaseToThrow' | 'holdToStretch' | 'tapToCatch' | 'heavyHaul' | 'relic' | 'misty';

export const RELIC_IDS: readonly RelicId[] = ['kite', 'weathervane', 'bell', 'sunCompass', 'starLantern'];
export const UPGRADE_IDS: readonly UpgradeId[] = ['arm', 'twist', 'aerofoil', 'grip', 'snag', 'counterweight'];
export const UPGRADE_MAX: Readonly<Record<UpgradeId, number>> = { arm: 16, twist: 14, aerofoil: 12, grip: 12, snag: 10, counterweight: 12 };
export const MODEL_IDS: readonly ModelId[] = ['woodie', 'featherlight', 'triWing', 'frog', 'magnet', 'shell', 'bouncy', 'clover', 'golden', 'snowball', 'twins', 'pigeon', 'windrider', 'comet', 'phantom'];
export const DEFAULT_MODEL: ModelId = 'woodie';
export const TRAIL_IDS: readonly TrailId[] = ['none', 'petals', 'sparkle', 'rainbow'];
export const DEFAULT_TRAIL: TrailId = 'none';
export const LOCALE_IDS: readonly LocaleId[] = ['en', 'ko'];
export const HINT_IDS: readonly HintId[] = ['holdToWind', 'releaseToThrow', 'holdToStretch', 'tapToCatch', 'heavyHaul', 'relic', 'misty'];
/** BALANCE §5: Tailwind lasts 3 throws */
export const TAILWIND_MAX_THROWS = 3;
