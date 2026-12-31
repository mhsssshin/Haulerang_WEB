// E11: first finds. A kind joins the codex when it comes home in a caught haul; a relic once retrieved. Each first find
// pays its one-off bonus into the wallet. Same call in Game.finish and the balance bots.
import { CODEX, type CodexId } from '../data/codex';
import { TREASURE } from '../data/objects';
import type { ThrowResult } from '../data/types';
import type { SaveV1 } from '../../core/saveSchema';

const BY_ID = new Map(CODEX.map((e) => [e.id as string, e]));
export interface CodexFind { found: CodexId[]; coins: number }

/** after the throw's progress is applied (so a relic retrieved this throw is in s.relics) */
export function discover(s: SaveV1, r: ThrowResult): CodexFind {
  const found: CodexId[] = [];
  const add = (id: string): void => {
    const e = BY_ID.get(id);
    if (!e || e.group === 'mystery' || s.codex.includes(e.id) || found.includes(e.id)) return;
    found.push(e.id);
  };
  if (r.caught) for (const h of r.haul) if (!h.treasure || TREASURE.codex) add(h.kind);
  for (const rid of s.relics) add(rid);
  let coins = 0;
  for (const id of found) { s.codex.push(id); coins += BY_ID.get(id)?.coins ?? 0; }
  s.coins += coins;
  return { found, coins };
}
