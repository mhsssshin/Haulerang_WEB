// E7 ① / ⑤: the Workshop Launch Pad — an unlocked item rides out at the front of the queue on every throw, one at a
// time; Swap trades the front and the next item in flight (only once unlocked). Coins only; the save keeps it safe.
import { test, eq, assert } from './lib/t';
import { loadout, IDLE, PRESS } from './lib/loadout';
import { createThrow, stepThrow } from '../src/game/sim/Flight';
import { loadItem, swapItems } from '../src/game/sim/Items';
import { buyItem, equipItem, buySwap } from '../src/game/meta/Shop';
import { defaultSave, sanitize } from '../src/core/saveSchema';
import { InputQueue } from '../src/core/InputManager';
import { ITEM_PRICE, SWAP_PRICE } from '../src/game/data/items';
import { Game } from '../src/game/Game';
import type { SimEvent } from '../src/game/sim/types';

const SWAP = { pressed: false, released: false, down: false, swap: true };

test('launch pad: the equipped item is at the front of the queue from the first tick; slot items queue behind it', () => {
  eq(createThrow(3, loadout(), { world: false }).queue, [], 'nothing equipped: empty');
  const st = createThrow(3, loadout({ startItem: 'magnet' }), { world: false });
  eq(st.queue, ['magnet']);
  const sl = createThrow(3, loadout({ startItem: 'magnet' }), { world: false, slot: true, reels: ['seven', 'seven', 'seven'] });
  stepThrow(sl, PRESS); while (sl.phase === 'WINDUP') stepThrow(sl, IDLE);
  eq(sl.queue, ['magnet', 'rocket', 'midas'], '7 7 7 items join behind the pad item (queue of 3)');
});

test('launch pad: Swap trades front and next only when unlocked and two are queued; same-tick use fires the new front', () => {
  const ev: SimEvent[] = [];
  const no = createThrow(5, loadout({ startItem: 'rocket' }), { world: false, slot: true, reels: ['seven', 'seven', 'seven'] });
  stepThrow(no, PRESS); while (no.phase === 'WINDUP') stepThrow(no, IDLE);
  stepThrow(no, SWAP); eq(no.queue, ['rocket', 'rocket', 'midas'], 'locked: no swap');
  const st = createThrow(5, loadout({ startItem: 'magnet', swap: true }), { world: false, slot: true, reels: ['seven', 'seven', 'seven'] });
  stepThrow(st, PRESS); while (st.phase === 'WINDUP') stepThrow(st, IDLE);
  const e1 = stepThrow(st, SWAP);
  eq(st.queue, ['rocket', 'magnet', 'midas']); assert(e1.some((e) => e.type === 'itemSwap' && e.front === 'rocket'), 'event');
  const e2 = stepThrow(st, { ...SWAP, use: true });
  eq(st.queue, ['rocket', 'midas'], 'swap first, then the use fires the new front (magnet)');
  assert(e2.some((e) => e.type === 'itemUse' && e.item === 'magnet'), 'magnet fired');
  const one = createThrow(5, loadout({ swap: true }), { world: false });
  loadItem(one, 'feather', ev); eq(swapItems(one, ev), false, 'one item: nothing to swap');
});

test('launch pad: input — swap is its own edge, never the button (no catch, no stretch)', () => {
  const q = new InputQueue(); q.pushSwap(5);
  eq(q.drainForTick(10), { pressed: false, released: false, down: false, swap: true });
  eq(q.drainForTick(20), { pressed: false, released: false, down: false });
});

test('launch pad: buy = unlock + equip at once, one equipped at a time, unequip; Swap once; funds checked', () => {
  const s = defaultSave();
  eq(buyItem(s, 'feather').reason, 'funds');
  s.coins = ITEM_PRICE.feather + ITEM_PRICE.magnet + SWAP_PRICE;
  eq(buyItem(s, 'feather').ok, true); eq(buyItem(s, 'magnet').ok, true);
  eq([s.items.owned, s.items.equipped], [['feather', 'magnet'], 'magnet']);
  eq(buyItem(s, 'magnet').reason, 'active', 'no double unlock');
  eq(equipItem(s, 'feather'), true); eq(s.items.equipped, 'feather');
  eq(equipItem(s, 'rocket'), false, 'not unlocked'); eq(s.items.equipped, 'feather');
  eq(equipItem(s, null), true); eq(s.items.equipped, null);
  eq(buySwap(s).ok, true); eq(buySwap(s).reason, 'active'); eq(s.coins, 0);
  const g = new Game(s, 1, { onSaveDirty: () => undefined, onEvents: () => undefined });
  s.items.equipped = 'magnet';
  eq([g.loadout().startItem, g.loadout().swap], ['magnet', true], 'the Game loadout carries the pad');
});

test('launch pad: save — unknown ids dropped, equipped must be owned, old saves get an empty pad; round-trips', () => {
  eq(sanitize({}).items, { owned: [], equipped: null, swap: false }, 'pre-E7 save');
  eq(sanitize({ items: { owned: ['rocket', 'bogus', 'rocket'], equipped: 'midas', swap: 'yes' } }).items, { owned: ['rocket'], equipped: null, swap: false });
  const s = defaultSave(); s.items = { owned: ['midas', 'feather'], equipped: 'feather', swap: true };
  eq(sanitize(JSON.parse(JSON.stringify(s))).items, s.items, 'round trip');
});
