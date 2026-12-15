import { test, eq, assert } from './lib/t';
import { buyUpgrade, equipModel, equipTrail, buyTailwind, upgradePreview, PREVIEW_STAT, modelUnlockIndex, trailLocked } from '../src/game/meta/Shop';
import { upgradeCost } from '../src/game/meta/Economy';
import { applyThrowProgress } from '../src/game/meta/Progress';
import { resolveStats } from '../src/game/sim/stats';
import { UPGRADES } from '../src/game/data/upgrades';
import { UPGRADE_IDS } from '../src/game/data/ids';
import { defaultSave } from '../src/core/saveSchema';
import { Game } from '../src/game/Game';
import { perBiomeMetres } from '../src/game/sim/Flight';
import { loadout } from './lib/loadout';
import type { ThrowResult } from '../src/game/data/types';

test('shop: buying walks every level at the BALANCE §6 cost, deducts exactly, stops at max; no funds → unchanged', () => {
  const totals: Record<string, number> = { arm: 401888, twist: 134791, aerofoil: 47439, grip: 38269, snag: 12229, counterweight: 61458 };
  for (const id of UPGRADE_IDS) {
    const s = defaultSave(); s.coins = 1000000; let spent = 0;
    for (let lv = 0; lv < UPGRADES[id].maxLevel; lv++) {
      const r = buyUpgrade(s, id);
      eq([r.ok, r.cost, s.upgrades[id]], [true, upgradeCost(id, lv), lv + 1], `${id} lv${lv}`);
      spent += r.cost;
    }
    eq([spent, s.coins], [totals[id], 1000000 - (totals[id] ?? 0)]);
    eq(buyUpgrade(s, id), { ok: false, reason: 'max', cost: 0 });
  }
  const p = defaultSave(); p.coins = 35;
  eq(buyUpgrade(p, 'arm'), { ok: false, reason: 'funds', cost: 36 }); eq([p.coins, p.upgrades.arm], [35, 0]);
});

test('shop: effect previews come from the sim stat resolver (same numbers the flight uses)', () => {
  for (const id of UPGRADE_IDS) for (let lv = 0; lv <= UPGRADES[id].maxLevel; lv++) {
    const pv = upgradePreview(id, lv), stat = PREVIEW_STAT[id];
    const at = (l: number): number => (resolveStats(loadout({ levels: { [id]: l } })) as unknown as Record<string, number>)[stat] ?? NaN;
    eq(pv.now, at(lv), `${id} ${lv} now`);
    eq(pv.next, lv >= UPGRADES[id].maxLevel ? null : at(lv + 1), `${id} ${lv} next`);
  }
  eq(upgradePreview('grip', 0), { stat: 'reachPx', now: 90, next: 96.25 }, 'Reach 90 → 96 px (card example)');
});

test('shop: models unlock exactly on relic 2 and relic 4; equipping changes the Loadout; locked never equips', () => {
  eq([modelUnlockIndex('woodie'), modelUnlockIndex('triWing'), modelUnlockIndex('featherlight')], [null, 2, 4]);
  const s = defaultSave();
  const caught = (relic: ThrowResult['relic']): ThrowResult => ({ seed: 1, endReason: 'caught', caught: true, clutch: false, distanceM: 10, perBiomeM: perBiomeMetres(100), haul: [], perfectThrow: false, stretchTicks: 0, spinAtEnd: 1, ticks: 1, quality: 'good', relic });
  const owned: string[][] = [];
  for (const r of ['kite', 'weathervane', 'bell', 'sunCompass', 'starLantern'] as const) {
    eq(equipModel(s, 'featherlight'), s.models.owned.includes('featherlight'));
    applyThrowProgress(s, caught(r)); owned.push([...s.models.owned]);
  }
  eq(owned, [['woodie'], ['woodie', 'triWing'], ['woodie', 'triWing'], ['woodie', 'triWing', 'featherlight'], ['woodie', 'triWing', 'featherlight']]);
  const g = new Game(s, 1, { onSaveDirty: () => undefined, onEvents: () => undefined });
  assert(equipModel(s, 'triWing'), 'equip owned'); eq(g.loadout().model, 'triWing');
  eq(resolveStats(g.loadout()).armMul, 0.95);
  const fresh = defaultSave(); eq([equipModel(fresh, 'triWing'), fresh.models.equipped], [false, 'woodie']);
});

test('shop: Tailwind with coins — dynamic price, 3 throws, one at a time, ×1.25 launch speed; trails only when owned', () => {
  const s = defaultSave(); s.coins = 200;
  eq(buyTailwind(s), { ok: true, reason: null, cost: 120 }); eq([s.coins, s.tailwindThrowsLeft], [80, 3]);
  eq(buyTailwind(s).reason, 'active');
  const g = new Game(s, 1, { onSaveDirty: () => undefined, onEvents: () => undefined });
  eq(resolveStats(g.loadout()).v0Mul, 1.25);
  const poor = defaultSave(); poor.coins = 119; eq(buyTailwind(poor).reason, 'funds');
  const t = defaultSave();
  eq([trailLocked(t, 'none'), trailLocked(t, 'rainbow')], [false, true]);
  eq([equipTrail(t, 'rainbow'), t.trails.equipped], [false, 'none']);
  t.trails.owned.push('rainbow'); eq([equipTrail(t, 'rainbow'), t.trails.equipped], [true, 'rainbow']);
});
