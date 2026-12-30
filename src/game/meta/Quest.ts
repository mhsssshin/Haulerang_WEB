// The distance goals (data/quests). Pure over the save: `quest.done` counts the goals already paid and moves in the same
// write as the coins, so a reload or a second call can never pay a goal twice.
import { QUESTS, type QuestDef } from '../data/quests';
import type { SaveV1 } from '../../core/saveSchema';

/** record one finished throw; pays every goal it reaches and returns the coins paid (0 = none) */
export function applyQuestThrow(save: Pick<SaveV1, 'coins' | 'quest'>, distanceM: number): number {
  const q = save.quest;
  q.bestM = Math.max(q.bestM, Math.floor(distanceM));
  let paid = 0;
  for (let next = QUESTS[q.done]; next && q.bestM >= next.distanceM; next = QUESTS[q.done]) { paid += next.coins; q.done++; }
  save.coins += paid;
  return paid;
}

export interface QuestView extends QuestDef { progressM: number; frac: number }
/** the goal being worked on; null once all are paid */
export function questView(save: Pick<SaveV1, 'quest'>): QuestView | null {
  const next = QUESTS[save.quest.done];
  if (!next) return null;
  const progressM = Math.min(save.quest.bestM, next.distanceM);
  return { ...next, progressM, frac: progressM / next.distanceM };
}
