// The first treasure (2026-12-30 feedback): a certain "I snatched something valuable" moment in the first 30 s.
// It rides on each auto-catch throw until the first catch ever, so it is banked by that catch. Nothing is saved for it.
import { TUNING } from '../data/tuning';
import type { SaveV1 } from '../../core/saveSchema';

export function treasureDue(s: Pick<SaveV1, 'stats' | 'throwsTotal'>): boolean {
  return s.stats.catches === 0 && s.throwsTotal < TUNING.assist.autoCatchThrows;
}
