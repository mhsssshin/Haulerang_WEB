// One simulated career (BALANCE §8): the real sim + meta, one TickInput per tick from a bot policy, the same banking
// and progress path as Game.finish, a shop visit at every run end. Wall clock = sim seconds + 6 s per throw,
// + 5 s per Run Summary, + 15 s per Workshop visit that buys, + 30 s per rewarded ad watched.
import { discover } from '../../src/game/meta/Codex';
import { treasureDue } from '../../src/game/meta/Treasure';
import { addThrowXp, affordablePerk, buyPerk, incomeMul, costMul } from '../../src/game/meta/Progression';
import { applyQuestThrow } from '../../src/game/meta/Quest';
import { createThrow, stepThrow, isOver, throwResult } from '../../src/game/sim/Flight';
import { ticksToHand } from '../../src/game/sim/Catch';
import { cloneThrow } from '../../src/game/sim/Predict';
import type { ThrowState } from '../../src/game/sim/types';
import { sagPx } from '../../src/game/sim/GlideLine';
import { defaultSave } from '../../src/core/saveSchema';
import { hash32, mulberry32 } from '../../src/core/rng';
import { bank, cheapestNext, fetchPrice, fetchAdReward, affordable, upgradeCost, starterGrant } from '../../src/game/meta/Economy';
import { newRun, runCatch, runMiss, runSave,missCause } from '../../src/game/meta/Run';
import { applyThrowProgress } from '../../src/game/meta/Progress';
import { buyUpgrade, buyTailwind, buyModel, buyItem, buySwap } from '../../src/game/meta/Shop';
import { ITEM_IDS, ITEM_PRICE, SWAP_PRICE } from '../../src/game/data/items';
import { carryOver } from '../../src/game/sim/Items';
import { newEventState, armEvent, settleEventThrow, eventStreakAdd } from '../../src/game/meta/Events';
import { newAdSession,summaryOffer, onRunEnd, onOfferShown, onFetchAdPaid, fetchAdCooldownSec } from '../../src/game/meta/AdRules';
import { MODEL_IDS, UPGRADE_IDS, UPGRADE_MAX, TAILWIND_MAX_THROWS, type UpgradeId } from '../../src/game/data/ids';
import { MODELS } from '../../src/game/data/models';
import { TUNING } from '../../src/game/data/tuning';
import { RELIC_ORDER, relicBonus } from '../../src/game/data/biomes';
import type { Loadout, TickInput } from '../../src/game/data/types';
import type { Policy, BotMemory } from './policy';

const IDLE: TickInput = { pressed: false, released: false, down: false };
const HOLD: TickInput = { pressed: false, released: false, down: true };
const PRESS: TickInput = { pressed: true, released: false, down: true };
const TAP: TickInput = { pressed: true, released: true, down: false };
export const CAP_TICKS = 5400;
const AD_SEC = 30;
/** the bot's read of the ghost: spin left at arrival ≈ 60 % of now; stop 30 px inside reach (BALANCE §8) */
const ARRIVAL_SPIN = 0.6;

export interface Career {
  profile: string; seed: number;
  relicMin: number[]; relicThrows: number[]; allMaxMin: number | null; endMin: number; throws: number;
  catchByPhase: Array<[number, number]>;      // [caught, thrown] per relics-retrieved phase 0..5
  runLengths: number[]; durStart: number[]; durEnd: number[]; maxTicks: number;
  goalGaps: number[]; first: { m: number; caught: boolean; bank: number };
  ads: { offers: number; watched: number; fetchCoins: number };
  misses: Record<string, number>;
  /** distance per throw index (every 25th), for the report curves */
  distCurve: number[];
  /** share of the all-max upgrade spend owned when each relic came home (what a relic really needs) */
  spendAtRelic: number[];
  /** levels owned when relic 5 came home */
  levelsAtRelic5: Record<string, number> | null;
  /** B1: career minute the first boomerang (Featherlight) was bought (null = never); markers passed */
  featherMin: number | null; milestones: number;
  /** B1: first minute the wallet could pay for Featherlight (a player sees the shop's red dot then) */
  featherAffordMin: number | null;
  /** level and perk steps at relic 1, at relic 5 and at the end of the career */
  growthAt: Array<{ level: number; income: number; xp: number; cost: number }>;
}

/** look-ahead (skilled): a clone stretches `more` ticks, then flies untouched to the hand x; safe = arrives inside reach − margin */
function planSafe(st: ThrowState, more: number, marginPx: number): boolean {
  const c = cloneThrow(st);
  for (let i = 0; i < more && c.phase === 'OUT'; i++) stepThrow(c, HOLD);
  for (let n = 0; n < CAP_TICKS && !isOver(c); n++) {
    if (c.phase === 'RETURN' && ticksToHand(c) <= 0) return Math.abs(c.y - TUNING.hand.y) <= c.stats.reachPx - marginPx;
    stepThrow(c, IDLE);
  }
  return false;
}

function spentOn(levels: Readonly<Record<UpgradeId, number>>): number {
  let sum = 0;
  for (const id of UPGRADE_IDS) for (let lv = 0; lv < levels[id]; lv++) sum += upgradeCost(id, lv) ?? 0;
  return sum;
}
const ALL_SPEND = spentOn(UPGRADE_MAX);

export function runCareer(p: Policy, seed: number, limitMin = 400): Career {
  const s = defaultSave();
  const rnd = mulberry32(hash32('bot', p.name, seed));
  const runSeed = hash32('career', seed);
  const mem: BotMemory = { stretch: 0, recent: [] };
  const ad = newAdSession(0, true);
  let saveUsed = false; // B2: the free save — a career counts as one session
  const events = newEventState(); // E28: the same schedule as Game
  let run = newRun(), t = 0,runThrows = 0, sinceGoal = 0, goalThisRun = false, maxTicks = 0;
  const c: Career = {
    profile: p.name, seed, relicMin: [], relicThrows: [], allMaxMin: null, endMin: 0, throws: 0,
    catchByPhase: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], runLengths: [], durStart: [], durEnd: [], maxTicks: 0,
    goalGaps: [], first: { m: 0, caught: false, bank: 0 }, ads: { offers: 0, watched: 0, fetchCoins: 0 }, misses: {}, distCurve: [], spendAtRelic: [], levelsAtRelic5: null, featherMin: null, milestones: 0, featherAffordMin: null, growthAt: [],
  };
  const growth = (): Career['growthAt'][number] => ({ level: s.growth.level, ...s.growth.perks });
  const allMax = (): boolean => UPGRADE_IDS.every((id) => s.upgrades[id] >= UPGRADE_MAX[id]);
  // play until everything is maxed AND the last relic is home (or the limit): both medians stay unbiased
  while (t / 60 < limitMin && !(allMax() && s.relics.length >= 5) && c.throws < 6000) {
    events.ticks = Math.round(t * 60);
    armEvent(events, { runsTotal: s.runsTotal, throwsTotal: s.throwsTotal, runThrows, daily: false });
    const lo: Loadout = {
      levels: { ...s.upgrades }, model: s.models.equipped, streak: run.streak, tailwind: s.tailwindThrowsLeft > 0,
      windOfDay: 'calm', relics: [...s.relics], bestM: s.bestM, throwIndex: s.throwsTotal, assistSetting: s.settings.assist, treasure: treasureDue(s),
      startItem: s.items.equipped, swap: s.items.swap, carry: s.carryItems, event: events.current?.id ?? null,
    };
    // E13: one tap spins the power slot; the throw leaves on the last reel (0.4 s). The old wind-up timing skill
    // (releaseTick) is gone with it — the line is the seed's.
    const st = createThrow(hash32(runSeed, s.throwsTotal), lo, { slot: true });
    stepThrow(st, TAP);
    while (st.phase === 'WINDUP') stepThrow(st, IDLE);
    s.throwsTotal++; if (s.tailwindThrowsLeft > 0) s.tailwindThrowsLeft--;
    s.carryItems = []; // E25: as Game
    // flight: adaptive stretch in OUT, one catch press in RETURN (an optional early whiff first)
    const press = p.pressOffset(rnd);
    let whiff = rnd() < p.whiffChance ? 8 + Math.floor(rnd() * 12) : null;
    let pressed = false, launchTick = st.tick;
    const stretchFor = p.stretch ? Math.min(p.stretch.max, Math.round(mem.stretch)) : 0;
    let stretchOn = false, planStop = false, n = 0;
    while (!isOver(st) && n++ < CAP_TICKS + 200) {
      let inp = IDLE;
      if (st.phase === 'OUT' && p.stretch && stretchFor > 0) {
        const k = st.tick - launchTick;
        // the arrival-ghost rule: keep stretching only while the expected arrival sag stays ≥ 30 px inside reach
        const safe = sagPx(st.m, st.stats.hover, st.s * ARRIVAL_SPIN) <= st.stats.reachPx - p.ghostMarginPx;
        let want = safe && !planStop && k >= p.stretch.delay && k < p.stretch.delay + stretchFor;
        if (want && p.planEvery && (k - p.stretch.delay) % p.planEvery === 0 && !planSafe(st, p.planEvery, p.ghostMarginPx)) { planStop = true; want = false; }
        inp = want ? (stretchOn ? HOLD : PRESS) : IDLE; stretchOn = want;
      } else if (st.phase === 'RETURN') {
        stretchOn = false;
        const tth = ticksToHand(st);
        if (whiff !== null && tth <= whiff) { inp = TAP; whiff = null; }
        // + 0.5: the press lands on the tick nearest the intended offset (ticks to hand moves ~1 per tick)
        else if (!pressed && st.whiffLock === 0 && tth <= press + 0.5) { inp = TAP; pressed = true; }
      }
      stepThrow(st, inp);
    }
    void launchTick;
    s.carryItems = carryOver(st, s.items.equipped);
    const r = throwResult(st);
    maxTicks = Math.max(maxTicks, r.ticks);
    const sec = st.tick / 60;
    t += sec + 6;
    if (c.throws < 20) c.durStart.push(sec);
    if (s.relics.length >= 5 && c.durEnd.length < 20) c.durEnd.push(sec);
    if (c.throws % 25 === 0) c.distCurve.push(Math.round(r.distanceM));
    const phase = Math.min(5, s.relics.length);
    const pb = r.distanceM > s.bestM;
    if (st.whiffTicksToHand !== null) run.combo = 0; // a whiffed press breaks the catch combo (Game.stepThrow)
    const b = bank({ r, bestM: s.bestM, relicsRetrieved: s.relics.length, combo: run.combo + eventStreakAdd(st.event), windOfDay: 'calm', firstCatchEver: s.stats.catches === 0, bonusMul: relicBonus(s.relics, 'coins') * incomeMul(s) });
    if (c.throws === 0) c.first = { m: r.distanceM, caught: r.caught, bank: b.bank };
    c.throws++; runThrows++;
    (c.catchByPhase[phase] as [number, number])[1]++;
    mem.recent.push(r.caught); if (mem.recent.length > 10) mem.recent.shift();
    const rescued = !r.caught && !saveUsed && run.streak > 0;// the bots never fire Midas and never fly the Daily Run
    if (r.caught) {
      (c.catchByPhase[phase] as [number, number])[0]++;
      s.coins += b.bank; runCatch(run, b.bank, r.distanceM); s.stats.catches++;
      if (p.stretch) mem.stretch = Math.min(p.stretch.max, mem.stretch + p.stretch.up);
    } else {
      if (rescued) { saveUsed = true; runSave(run, r.distanceM); }
      else runMiss(run, r.distanceM);
      s.stats.misses++;
      const k = missCause(r).key; c.misses[k] = (c.misses[k] ?? 0) + 1;
      if (p.stretch) mem.stretch = Math.max(0, mem.stretch - p.stretch.down);
    }
    s.coins += settleEventThrow(events, st.event, r.caught, s);
    const relicsBefore = s.relics.length;
    const prog = applyThrowProgress(s, r);
    discover(s, r); // E11: first-find bonuses, as Game.finish
    if (applyQuestThrow(s, r.distanceM)) goalThisRun = true; // UPU 2: a distance goal is a goal
    addThrowXp(s, r); // as Game.finish
    if (c.featherAffordMin === null && s.coins >= MODELS.featherlight.price) c.featherAffordMin = t / 60;
    if (prog.milestones.length) { c.milestones += prog.milestones.length; goalThisRun = true; } // B1: a marker is a goal
    if (s.relics.length > relicsBefore) {
      c.relicMin.push(t / 60); c.relicThrows.push(c.throws); goalThisRun = true;
      c.spendAtRelic.push(+(spentOn(s.upgrades) / ALL_SPEND).toFixed(3));
      if (s.relics.length === 1 || s.relics.length === 5) c.growthAt.push(growth());
      if (s.relics.length >= 5) c.levelsAtRelic5 = { ...s.upgrades };
    }
    if (pb) goalThisRun = true;
    // a caught throw keeps the run going, unless the bot cashes out to the Workshop (READY → Workshop ends the run)
    if (rescued || (r.caught && !(runThrows >= p.cashOutAt && affordable(s.upgrades, s.coins, costMul(s)).length > 0))) continue;
    c.runLengths.push(runThrows); runThrows = 0;
    if (!r.caught) {
      // run over by a miss: summary (+ the one rewarded offer)
      s.coins += starterGrant(s); // as Game.finish
      t += 5;
      onRunEnd(ad);
      const offer = summaryOffer(ad, { dropped: b.dropped, runBank: run.bank, cheapestNext: cheapestNext(s.upgrades) });
      onOfferShown(ad, offer);
      if (offer) c.ads.offers++;
      if (offer === 'fetch') {
        if (p.ads && fetchAdCooldownSec(ad, t * 1000) === 0) { t += AD_SEC; s.coins += fetchAdReward(b.dropped); onFetchAdPaid(ad, t * 1000); c.ads.watched++; }
        else if (s.coins >= fetchPrice(b.dropped) && fetchPrice(b.dropped) < b.dropped) { s.coins += b.dropped - fetchPrice(b.dropped); c.ads.fetchCoins++; }
      } else if (offer === 'doubleRun' && p.ads) { t += AD_SEC; s.coins += run.bank; c.ads.watched++; }
    }
    s.runsTotal++; run = newRun(); events.current = null;
    let bought = 0;
    // gems first: the cheapest perk step while they last (a free choice — gems buy nothing else)
    for (let id = affordablePerk(s); id; id = affordablePerk(s)) { if (!buyPerk(s, id)) break; bought++; }
    // the policies compare table prices, so their wallet is scaled by the cost perk
    const wallet = (): number => s.coins / costMul(s);
    for (let id = p.shop(s.upgrades, wallet(), mem); id; id = p.shop(s.upgrades, wallet(), mem)) { if (!buyUpgrade(s, id).ok) break; bought++; }
    // boomerangs: bought in price order once one costs no more than the next upgrade; the bots fly Featherlight (the one
    // whose effect needs no new skill), the rest are a coin sink to them
    for (const id of MODEL_IDS) {
      if (s.models.owned.includes(id) || MODELS[id].price > (cheapestNext(s.upgrades) ?? Infinity) * 1.5) continue;
      if (buyModel(s, id).ok) bought++;
    }
    // E7 ①⑤ Launch Pad: the same rule as the boomerangs (price order, once one costs no more than 1.5× the next
    // upgrade); the bots ride out with the dearest item they own. Swap is a coin sink to them (they never reorder).
    for (const id of [...ITEM_IDS].sort((a, b) => ITEM_PRICE[a] - ITEM_PRICE[b])) {
      if (s.items.owned.includes(id) || ITEM_PRICE[id] > (cheapestNext(s.upgrades) ?? Infinity) * 1.5) continue;
      if (buyItem(s, id).ok) bought++;
    }
    if (s.items.owned.length) s.items.equipped = s.items.owned.reduce((a, b) => (ITEM_PRICE[b] > ITEM_PRICE[a] ? b : a));
    if (!s.items.swap && SWAP_PRICE <= (cheapestNext(s.upgrades) ?? Infinity) * 1.5 && buySwap(s).ok) bought++;
    if (s.models.owned.includes('featherlight')) { s.models.equipped = 'featherlight'; if (c.featherMin === null) c.featherMin = t / 60; }
    if (bought) { t += 15; goalThisRun = true; }
    // Tailwind ad when it matters: the next relic is within 20 % of the bot's best distance
    const next = RELIC_ORDER[s.relics.length];
    if (p.ads && next && s.bestM >= 0.8 * next.atM && s.tailwindThrowsLeft === 0) { t += AD_SEC; s.tailwindThrowsLeft = TAILWIND_MAX_THROWS; c.ads.watched++; }
    void buyTailwind;
    if (goalThisRun) { c.goalGaps.push(sinceGoal + 1); sinceGoal = 0; } else sinceGoal++;
    goalThisRun = false;
    if (allMax() && c.allMaxMin === null) c.allMaxMin = t / 60;
  }
  if (allMax() && c.allMaxMin === null) c.allMaxMin = t / 60;
  c.endMin = t / 60; c.maxTicks = maxTicks;
  c.growthAt.push(growth());
  void TUNING;
  return c;
}
