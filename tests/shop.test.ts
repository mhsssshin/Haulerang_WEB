import { MODELS } from '../src/game/data/models';
import { MODEL_IDS } from '../src/game/data/ids';
import { test, eq, assert } from './lib/t';
import { buyUpgrade, equipModel, equipTrail, buyTailwind, upgradePreview, PREVIEW_STAT, buyModel, canBuyModel, trailLocked } from '../src/game/meta/Shop';
import { upgradeCost, upgradePrice, lockedBy, starterGrant } from '../src/game/meta/Economy';
import { ECONOMY } from '../src/game/data/economy';
import { gearLook, partStage } from '../src/game/data/gear';
import { MISSED_TICKS } from '../src/game/Game';
import { IDLE, PRESS } from './lib/loadout';
import { resolveStats } from '../src/game/sim/stats';
import { UPGRADES } from '../src/game/data/upgrades';
import { UPGRADE_IDS } from '../src/game/data/ids';
import { defaultSave } from '../src/core/saveSchema';
import { Game } from '../src/game/Game';
import { loadout } from './lib/loadout';

test('shop: buying walks every level at the BALANCE §6 cost, deducts exactly, stops at max; no funds → unchanged', () => {
  const totals: Record<string, number> = { arm: 695259, twist: 506756, aerofoil: 266176, grip: 302261, snag: 86957, counterweight: 348588 };
  for (const id of UPGRADE_IDS) {
    const s = defaultSave(); s.coins = 1000000; let spent = 0;
    const req = UPGRADES[id].requires;
    if (req) s.upgrades[req] = 1; // the chain (BALANCE §6b): the card before it is owned
    for (let lv = 0; lv < UPGRADES[id].maxLevel; lv++) {
      const r = buyUpgrade(s, id);
      // nothing bought at all: Arm Lv1 sells at the starter price, so it walks the table from Lv2 on
      const want = id === 'arm' && lv === 0 ? ECONOMY.starter.price : upgradeCost(id, lv);
      eq([r.ok, r.cost, s.upgrades[id]], [true, want, lv + 1], `${id} lv${lv}`);
      spent += r.cost;
    }
    const total = (totals[id] ?? 0) - (id === 'arm' ? 36 - ECONOMY.starter.price : 0);
    eq([spent, s.coins], [total, 1000000 - total]);
    eq(buyUpgrade(s, id), { ok: false, reason: 'max', cost: 0 });
  }
  const p = defaultSave(); p.coins = 4;
  eq(buyUpgrade(p, 'arm'), { ok: false, reason: 'funds', cost: ECONOMY.starter.price }); eq([p.coins, p.upgrades.arm], [4, 0]);
});

test('UPU 1: starter price — 5 coins for the first upgrade only; after it every price is the table cost again', () => {
  const s = defaultSave(); s.coins = 5;
  eq(upgradePrice(s.upgrades, 'arm'), 5);
  eq(buyUpgrade(s, 'arm'), { ok: true, reason: null, cost: 5 }); eq([s.coins, s.upgrades.arm], [0, 1]);
  eq(upgradePrice(s.upgrades, 'arm'), upgradeCost('arm', 1));
  eq(upgradePrice(s.upgrades, 'twist'), upgradeCost('twist', 0));
});

test('UPU 1: lock chain — each card opens with one level of the one before; a save already past it stays open', () => {
  const s = defaultSave(); s.coins = 100000;
  const chain = ['arm', 'twist', 'grip', 'aerofoil', 'snag', 'counterweight'] as const;
  chain.forEach((id, i) => {
    const later = chain[i + 1];
    if (!later) return;
    eq(lockedBy(s.upgrades, later), id);
    const coins = s.coins;
    eq(buyUpgrade(s, later).reason, 'locked', later); eq(s.coins, coins, 'a locked buy takes nothing');
    eq(buyUpgrade(s, id).ok, true, id);
    eq(lockedBy(s.upgrades, later), null);
  });
  const old = defaultSave(); old.upgrades.counterweight = 3; old.coins = 100000;
  eq(lockedBy(old.upgrades, 'counterweight'), null); eq(buyUpgrade(old, 'counterweight').ok, true);
});

test('UPU 1: a first run that ends in a miss always pays for the first upgrade, once; none after an upgrade is owned', () => {
  const broke = defaultSave();
  eq(starterGrant(broke), 5);
  broke.coins = 3; eq(starterGrant(broke), 2);
  broke.coins = 50; eq(starterGrant(broke), 0);
  const owner = defaultSave(); owner.upgrades.arm = 1; eq(starterGrant(owner), 0);
  const s = defaultSave();
  const g = new Game(s, 3, { onSaveDirty: () => undefined, onEvents: () => undefined });
  g.step(PRESS); for (let i = 0; i < 60 && g.state !== 'FLIGHT'; i++) g.step(IDLE);
  g.st!.phase = 'MISSED'; g.st!.endReason = 'ground'; g.step(IDLE);
  for (let i = 0; i <= MISSED_TICKS; i++) g.step(IDLE);
  eq([g.state, s.stats.catches, s.coins >= 5, g.summary?.affordable.includes('arm')], ['RUN_SUMMARY', 0, true, true]);
  assert(buyUpgrade(s, 'arm').ok, 'bought from the first summary');
});

test('UPU 1: gear look — a part appears at Lv1 and grows at Lv4 and Lv8; the blade evolves with total levels', () => {
  const none = defaultSave().upgrades;
  eq(gearLook(none), { parts: { arm: 0, twist: 0, aerofoil: 0, grip: 0, snag: 0, counterweight: 0 }, stage: 0 });
  eq([1, 3, 4, 7, 8, 16].map(partStage), [1, 1, 2, 2, 3, 3]);
  eq([gearLook({ ...none, arm: 1 }).parts.arm, gearLook({ ...none, arm: 1 }).stage], [1, 1]);
  eq([6, 14, 28, 48].map((n) => gearLook({ ...none, arm: n }).stage), [2, 3, 4, 5]);
});

test('shop: effect previews come from the sim stat resolver (same numbers the flight uses)', () => {
  for (const id of UPGRADE_IDS) for (let lv = 0; lv <= UPGRADES[id].maxLevel; lv++) {
    const pv = upgradePreview(id, lv), stat = PREVIEW_STAT[id];
    const at = (l: number): number => (resolveStats(loadout({ levels: { [id]: l } })) as unknown as Record<string, number>)[stat] ?? NaN;
    eq(pv.now, at(lv), `${id} ${lv} now`);
    eq(pv.next, lv >= UPGRADES[id].maxLevel ? null : at(lv + 1), `${id} ${lv} next`);
  }
  eq(upgradePreview('grip', 0), { stat: 'reachPx', now: 90, next: 96 }, 'Reach 90 → 96 px (card example)');
});

test('boomerang shop: prices rise, buying pays once, equips at once and needs the coins; equipping changes the Loadout', () => {
  const prices = MODEL_IDS.map((id) => MODELS[id].price);
  eq(prices, [...prices].sort((x, y) => x - y), 'shop order = price order'); eq([prices[0], MODEL_IDS.length], [0, 15]);
  for (const id of MODEL_IDS) eq(MODELS[id].id, id);
  const s = defaultSave(); s.coins = MODELS.triWing.price + 10;
  eq([canBuyModel(s), canBuyModel(defaultSave())], [true, false]);
  eq([equipModel(s, 'triWing'), s.models.equipped], [false, 'woodie'], 'not owned: no equip');
  eq(buyModel(s, 'phantom').reason, 'funds');
  eq(buyModel(s, 'triWing'), { ok: true, reason: null, cost: MODELS.triWing.price });
  eq([s.coins, s.models.equipped, s.models.owned], [10, 'triWing', ['woodie', 'triWing']]);
  eq([buyModel(s, 'triWing').ok, s.coins], [false, 10], 'never twice');
  const g = new Game(s, 1, { onSaveDirty: () => undefined, onEvents: () => undefined });
  eq([g.loadout().model, resolveStats(g.loadout()).armMul], ['triWing', 0.95]);
  assert(equipModel(s, 'woodie') && g.loadout().model === 'woodie', 'back to an owned one');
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
