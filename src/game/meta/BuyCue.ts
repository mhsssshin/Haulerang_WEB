// "This card just became affordable" (UPU benchmark 3, item 1). A card is fresh when the wallet can pay for it now
// but could not the last time the player saw it. Cards affordable at boot, locked or maxed ones are never fresh.
// In memory only: a reload starts from what is affordable then. Pure over the save.
import { MODELS } from '../data/models';
import { ITEM_IDS, ITEM_PRICE, SWAP_PRICE, type ItemId } from '../data/items';
import { MODEL_IDS, type ModelId, type UpgradeId } from '../data/ids';
import { affordable } from './Economy';
import type { SaveV1 } from '../../core/saveSchema';

export type CueId = `up:${UpgradeId}` | `model:${ModelId}` | `item:${ItemId}` | 'swap';
export type CueFamily = 'up:' | 'model:' | 'item:' | 'swap';

/** every card the wallet can pay for right now */
export function buyable(save: SaveV1): Set<CueId> {
  const out = new Set<CueId>();
  for (const id of affordable(save.upgrades, save.coins)) out.add(`up:${id}`);
  for (const id of MODEL_IDS) if (!save.models.owned.includes(id) && save.coins >= MODELS[id].price) out.add(`model:${id}`);
  for (const id of ITEM_IDS) if (!save.items.owned.includes(id) && save.coins >= ITEM_PRICE[id]) out.add(`item:${id}`);
  if (!save.items.swap && save.coins >= SWAP_PRICE) out.add('swap');
  return out;
}

export class BuyCues {
  private readonly seen: Set<CueId>;
  constructor(private readonly save: SaveV1) { this.seen = buyable(save); }

  /** cards that crossed "cannot pay" → "can pay" and have not been looked at yet */
  fresh(): Set<CueId> {
    const now = buyable(this.save);
    for (const id of this.seen) if (!now.has(id)) this.seen.delete(id); // out of reach again: it may announce itself again
    for (const id of this.seen) now.delete(id);
    return now;
  }

  /** the player leaves a screen that showed these cards */
  markSeen(...families: CueFamily[]): void {
    for (const id of buyable(this.save)) if (families.some((f) => id.startsWith(f))) this.seen.add(id);
  }
}
