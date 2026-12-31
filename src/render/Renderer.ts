// Frame composition for the M1 slice: world → Pip → boomerang → ghost → HUD. Reads Game state, never writes it.
import { drawWalls, WALL_COLORS } from './WallRenderer';
import { drawBouncers } from './BouncerRenderer';
import { drawPipCam, pipCamBox, LABEL_SEC, type PipMood, type PipRect } from './PipCam';
import { drawLootHud, chipXY, pocketCentre } from './LootHud';
import { drawItemQueue, QUEUE_FRONT, type BuffGauge } from './ItemQueueHud';
import { drawSlotReels } from './SlotReels';
import { SLOT, type SlotSymbol } from '../game/data/slot';
import { ITEM_TINT } from './ItemIcons';
import { ITEMS } from '../game/data/items';
import { cloneY, pickupRadius } from '../game/sim/Items';
import type { ObjectKind } from '../game/data/types';
import { SPACE } from '../game/data/space';
import { WALLS } from '../game/data/walls';
import { TUNING } from '../game/data/tuning';
import { ticksToHand } from '../game/sim/Catch';
import { t, type LocaleKey } from '../game/data/locales';
import { catchZoneAt, drawCatchRing, drawCoach, drawKeepBubble, drawPowerGauge, drawPressHand, drawTip, type CatchZone, type CoachView } from './Coach';
import { catchWindow, inReach } from '../game/sim/Catch';
import type { LocaleId, HintId } from '../game/data/ids';
import type { Game } from '../game/Game';
import type { SimEvent, ThrowState } from '../game/sim/types';
import type { ProgressEvents } from '../game/meta/Progress';
import { WIND_OF_DAY } from '../game/data/windOfDay';
import { RELIC_ORDER, biomeAtM, relicBonus } from '../game/data/biomes';
import { MODELS } from '../game/data/models';
import { Camera, cameraTarget, type CamTarget } from './Camera';
import { Fx } from './Fx';
import { TRAILS } from '../game/data/trails';
import { haulValue, comboMul } from '../game/meta/Economy';
import { perBiomeMetres } from '../game/sim/Flight';
import { LOGICAL_W, LOGICAL_H } from '../config';
import { WorldRenderer } from './WorldRenderer';
import { drawThrower, gloveOffset, type Pose } from './ThrowerRenderer';
import { drawBoomerang, bladeRadius } from './BoomerangRenderer';
import { gearLook, EVOLUTION_AT } from '../game/data/gear';
import { TIERS } from '../game/data/altitude';
import { drawHud, drawGhost, drawJourney, hudRects, TIER_TOAST_SEC, JOURNEY_BOX } from './Hud';
import { journeyAt } from '../game/meta/Journey';
import { incomeMul, xpToNext } from '../game/meta/Progression';
import { readyGoals } from '../game/meta/Goals';
import { distanceView } from '../game/meta/DailyDistance';
import { chainCoins } from '../game/meta/Events';
import { EVENT } from '../game/data/events';
import { altY, returnMix, throwAltY, turnFactor } from './Altitude';
import { windGoalView } from '../game/meta/WindGoal';
import { drawObjects, drawWindColumn, WIND_UP, WIND_DOWN } from './ObjectRenderer';
import { updraftColumnX, UPDRAFT_COLUMN_HALF_PX } from '../game/sim/Wind';
import { dayWind, routeAhead, pickMarks, type RouteMark, type DayWind } from '../game/sim/Forecast';
import { obstaclesBetween, type Obstacle } from '../game/sim/Obstacles';
import { drawWindArrows, drawObstacles, drawEdgeWarning } from './Forecast';
import { resetWindStats, windStats } from './WindStreams';
import { OBJECTS } from '../game/data/objects';
/** E16: the blade resting in the glove stays in proportion to Pip's hand (the flying blade is the big one) */
const GLOVE_BLADE_MUL = 0.72;
/** E19 ③: Pip's line per reaction */
const PIP_LABEL: Record<PipMood, LocaleKey> = { fly: 'pip.yes', boost: 'pip.whoa', combo: 'pip.nice', heavy: 'pip.heavy', cheer: 'pip.yes', miss: 'pip.miss' };
/** E17: each tier's toast colour */
const TIER_TOAST_COLOR = ['#ffffff', '#eaf7ff', '#9fd0ff', '#b9c6ff', '#e4e6ee', '#ff8a5c', '#f1c48f', '#ffd23f', '#d9b8ff'];
import { activeObjects, twinY } from '../game/sim/Pickup';

const HINT_KEYS: Record<HintId, LocaleKey> = {
  holdToWind: 'hint.holdToThrow', releaseToThrow: 'hint.releaseToThrow', tapToCatch: 'hint.tapToCatch',
  holdToStretch: 'hint.holdToStretch', heavyHaul: 'hint.heavyHaul', relic: 'hint.relic', misty: 'hint.misty',
};

/** where the wallet coin sits on screen (coin stream target) */
const WALLET_XY: [number, number] = [LOGICAL_W - 120, 60];
const TRAIL_LEN = 26;
/** E2: the updraft squash-and-stretch length (real seconds) */
const BOOST_SEC = 0.35;
/** E3: snags closer together than this (real s) build a combo; the blade swell per snag lasts POP_SEC */
const COMBO_SEC = 1.1;
const POP_SEC = 0.22;
/** E4: Pip cam — a cheer (PERFECT, relic, smash) and a boost (updraft, pad) last this long; a combo mood this long after a snag */
const CHEER_SEC = 1.4;
/** E5: the burning re-entry trail lasts this long (real s) */
const REENTRY_SEC = 1.3;
const BOOST_MOOD_SEC = 1.1;
const COMBO_MOOD_SEC = 0.9;
/** E3: load (m / (hover·s)) where the sweat starts; at 1 the blade sags and the screen edge pulses red */
const OVERLOAD_WARN = 0.75;
/** a gust zone keeps blowing this long after it fired (the sim drops it at once) */
const GUST_AFTER_SEC = 0.9;
/** gust speed (px/s) above which the boomerang trails wind streaks */
const GUST_TRAIL_VY = 350;

/** E13: the slot panel lingers this long after the launch, fading */
const SLOT_LINGER_SEC = 0.7;
/** what the wind badge and its popover say before a throw */
export interface WindView { title: string; effect: string; tip: string; wind: DayWind; marks: readonly RouteMark[] }
/** the forecast looks at least this far; the off-screen warning this far ahead of the blade */
const FORECAST_MIN_M = 150;
const EDGE_WARN_PX = 700;

export class Renderer {
  readonly cam = new Camera();
  readonly fx = new Fx();
  /** big ribbon banner (relic retrieved) */
  private banner: { text: string; sub: string; age: number } | null = null;
  /** IMPROVEMENTS E17 ③: the tier toast (top centre) and the throw's tier so far (test hook) */
  private tierToast: { text: string; tag: string | null; color: string; age: number } | null = null;
  tierShown = 0;
  /** recent boomerang world positions for the rainbow trail */
  private trailPts: Array<[number, number]> = [];
  private trailTick = 0;
  /** wallet as drawn: counts up once the coin stream lands (render only) */
  private shownCoins: number | null = null;
  private walletDelay = 0;
  readonly world = new WorldRenderer();
  locale: LocaleId = 'en';
  /** touch wording in the coach (SDK device type) */
  mobile = false;
  private angle = 0;
  private time = 0;
  private callout: { text: string; color: string; age: number; sub?: string } | null = null;
  /** the catch window on screen now (test hook) */
  catchZone: (CatchZone & { ticks: number; at: 'perfect' | 'good' | 'none' }) | null = null;
  private poseFlash: { pose: Pose; age: number } | null = null;
  /** last hint text drawn (test hook) */
  hintText: string | null = null;
  ghostDrawn = false;
  /** test-only (store covers, T19): fixed camera, forced pose, no HUD/ghost. Never set by the game. */
  coverShot: { cam?: CamTarget; pose?: Pose; noHud?: boolean } | null = null;
  /** a DOM modal (Summary, Workshop, Orders, Basket, Pause, Settings) is open: the canvas HUD is not drawn, so its
   *  wallet/haul numbers never show through or beside the card (set by main each frame) */
  modalOpen = false;
  /** the wind popover is open: the pull tip waits, so the two never cover each other (set by main each frame) */
  quietTip = false;
  /** 1-B: the forecast for the next throw (READY / WINDUP), shown by the DOM wind badge */
  windView: WindView | null = null;
  /** what the wind drew in the world last frame (test hook) */
  windDrawn = { ...windStats };
  /** B3: the session milestone line for the orders panel, set by the shell each frame */
  sessionChip: { text: string; done: boolean } | null = null;
  private readyFrames = 0;
  /** gusts that just fired, still drawn while they fade */
  private gusts: Array<{ x: number; sign: 1 | -1; age: number }> = [];
  private gustTick = 0;
  /** seconds of Comet exhaust left */
  private rocketT = 0;
  /** E2: seconds of the updraft squash-and-stretch left */
  private boostT = 0;
  /** E5: the blade is in space now; space breaks this session (test hook); re-entry flames left; sounds for main */
  inSpace = false;
  spaceVisits = 0;
  private reentryT = 0;
  private cues: string[] = [];
  /** E12: raw load (m / hover·s) for the weight bar and the aura; chip pop timers (negative = the item is still flying in) */
  load = 0;
  pocketShown = false;
  /** E13: the slot's last line (screen-locked, fading after the launch) and its box (tests) */
  private slotShown: { reels: readonly SlotSymbol[]; x: number; y: number; age: number } | null = null;
  slotBox: { x: number; y: number; w: number; h: number } | null = null;
  /** E7: the item queue is on screen; its pop (1 → 0) when an item joins or fires */
  queueShown = false;
  private queuePop = 0;
  private swapPop = 0;
  /** E14: how many duration gauges are on screen (tests) */
  buffsShown = 0;
  /** E16: the flying blade's drawn radius (logical px; tests) */
  bladeR = 0;
  /** E14: the running item effects, each with the share of its time left (the ring gauges round the queue's front slot) */
  private buffs(st: ThrowState): BuffGauge[] {
    const out: BuffGauge[] = [];
    if (st.rocketTicks > 0) out.push({ item: 'rocket', frac: st.rocketTicks / ITEMS.rocketTicks });
    if (st.magnetTicks > 0) out.push({ item: 'magnet', frac: st.magnetTicks / ITEMS.magnetTicks });
    if (st.trisplitTicks > 0) out.push({ item: 'trisplit', frac: st.trisplitTicks / ITEMS.trisplitTicks });
    if (st.midasTicks > 0) out.push({ item: 'midas', frac: st.midasTicks / ITEMS.midasTicks });
    if (st.featherTicks > 0) out.push({ item: 'feather', frac: Math.min(1, st.featherTicks / ITEMS.featherTicks) });
    if (st.autoReel) out.push({ item: 'autoreel', frac: 1 }); // armed until the catch
    return out;
  }
  private pocketPop = new Map<ObjectKind, number>();
  /** E4: Pip cam mood now (null when hidden), seconds in it, and the timers of the short moods */
  pipMood: PipMood | null = null;
  private pipAge = 0;
  /** IMPROVEMENTS E19: a portrait viewport (main.ts, on resize) and the round buttons' box in logical px (DOM-measured) */
  portrait = false;
  pipButtons: PipRect | null = null;
  /** E19: seconds the cut-in has been up, the speech bubble, and what was drawn (test hook) */
  private pipShown = 0;
  private pipLabel: { key: LocaleKey; age: number } | null = null;
  pipView: { scale: number; alpha: number; label: string | null; box: PipRect | null } = { scale: 1, alpha: 1, label: null, box: null };
  private cheerT = 0;
  private boostMoodT = 0;
  /** E10: the pad that bounced the blade this throw and how long ago (squash) */
  private padHit: { x: number; age: number } | null = null;
  /** E3: snags in a row (each within COMBO_SEC of the last), when the last one hit, and the blade's pop left */
  combo = 0;
  private comboAt = -99;
  private popT = 0;
  /** E3: 0..1 how overloaded the blade is right now (sweat from WARN, red edge pulse once it sags) */
  overload = 0;
  /** seconds the tooltip with this text has been up (pop-in) */
  private tip = { text: '', age: 0 };

  onEvents(ev: SimEvent[], g?: Game): void {
    const st = g?.st;
    const altY = (x: number, y: number): number => throwAltY(st, x, y); // E21: this throw's mapping
    for (const e of ev) {
      if (st && e.type === 'turn') { // E1: the apex swing — a wind ring and a spray of sparks where it comes round
        const ty = altY(st.x, st.y);
        this.fx.ring(this.cam.sx(st.x), this.cam.sy(ty), '#ffffff'); this.fx.gust(st.x, ty, 1, '#eaf7ff', 14);
      }
      if (st && e.type === 'itemGet') { // E7: the capsule pops and its item zips to the queue (or it fizzles: no room)
        const sx = this.cam.sx(st.x), sy = this.cam.sy(altY(st.x, st.y));
        this.fx.ring(sx, sy, e.lost ? '#ffb3a7' : ITEM_TINT[e.item]);
        if (e.lost) this.say('item.full', '#ffb3a7'); else { this.fx.coinStream(sx, sy, QUEUE_FRONT.x, QUEUE_FRONT.y, 4); this.queuePop = 1; }
      }
      if (st && e.type === 'itemUse') { // E7: each item fires with its own burst
        const ty = altY(st.x, st.y), sx = this.cam.sx(st.x), sy = this.cam.sy(ty), col = ITEM_TINT[e.item];
        this.fx.ring(sx, sy, col); this.fx.ring(QUEUE_FRONT.x, QUEUE_FRONT.y, col); this.queuePop = 1;
        this.say(`item.${e.item}` as LocaleKey, col); this.cues.push('item'); this.pipSay('pip.yes'); // E19 ③
        if (e.item === 'rocket') this.cues.push('burn'); // E14: the sustained burn's rumble
        if (e.item === 'rocket') { if (st.rocketTicks > 0) this.rocketT = 0.9; this.boostT = BOOST_SEC; this.boostMoodT = BOOST_MOOD_SEC; this.fx.speedBurst(st.x, ty, '#ffae2e', 16); this.cam.shake = Math.max(this.cam.shake, 10); }
        else if (e.item === 'feather') { this.boostT = BOOST_SEC; this.boostMoodT = BOOST_MOOD_SEC; this.fx.gust(st.x, ty, 1, col, 22); this.fx.stardust(st.x, ty); this.cam.shake = Math.max(this.cam.shake, 7); }
        else if (e.item === 'midas') { this.fx.confettiBurst(sx, sy); this.fx.ring(sx, sy, '#fff6c8'); this.cheerT = CHEER_SEC; this.cam.shake = Math.max(this.cam.shake, 7); }
        else if (e.item === 'trisplit') { this.fx.speedBurst(st.x, ty, col, 14); this.fx.ring(sx, sy - 60, col); this.fx.ring(sx, sy + 60, col); this.cheerT = CHEER_SEC; }
        else if (e.item === 'magnet') this.fx.speedBurst(st.x, ty, col, 10);
        else this.fx.ring(this.cam.sx(TUNING.hand.x), this.cam.sy(TUNING.hand.y), col); // auto-reel: the glove lights up
      }
      if (st && e.type === 'tier' && g) { // E17 ③: a new altitude tier — the top toast, a ring, Pip cheers; a record says so
        const def = TIERS[e.tier], ty = altY(st.x, st.y);
        if (def) {
          const record = e.tier > g.save.bestTier;
          this.tierToast = { text: t(this.locale, 'tier.toast', { n: String(e.tier + 1), name: t(this.locale, def.nameKey as LocaleKey) }), tag: record ? t(this.locale, 'tier.new') : null, color: TIER_TOAST_COLOR[e.tier] ?? '#ffffff', age: 0 };
          this.tierShown = e.tier;
          this.fx.ring(this.cam.sx(st.x), this.cam.sy(ty), TIER_TOAST_COLOR[e.tier] ?? '#ffffff');
          if (e.tier >= 3) this.fx.stardust(st.x, ty);
          this.cheerT = CHEER_SEC; this.cues.push(record ? 'space' : 'item');
        }
      }
      if (st && e.type === 'itemSwap') { this.swapPop = 1; this.queuePop = 1; this.fx.ring(QUEUE_FRONT.x, QUEUE_FRONT.y, ITEM_TINT[e.front]); this.cues.push('swap'); } // E7 ⑤
      if (st && e.type === 'pad') { // E10: BOING — the pad squashes, puffs, and the blade leaps
        this.padHit = { x: e.x, age: 0 }; this.boostMoodT = BOOST_MOOD_SEC;
        this.fx.hazardPuff(st.x, 12); this.fx.gust(st.x, 20, 1, e.kind === 'cart' ? '#ffd23f' : '#ffffff', 24);
        this.fx.ring(this.cam.sx(st.x), this.cam.sy(10), '#9cf08a'); this.cam.shake = Math.max(this.cam.shake, 9); this.boostT = BOOST_SEC;
        this.say('fx.pad', '#9cf08a');
      }
      if (st && e.type === 'wall') { // E8: smash through, or bounce off with the speed it lacked
        const w = WALLS[e.index], wy = altY(st.x, st.y);
        if (w && e.broke) {
          this.fx.shatter(w.atM * 10, wy, WALL_COLORS[w.id], 28); this.fx.speedBurst(st.x, wy, '#ffffff', 16);
          this.fx.ring(this.cam.sx(st.x), this.cam.sy(wy), '#ffffff'); this.cam.shake = Math.max(this.cam.shake, 14); this.boostT = BOOST_SEC;
          this.say('wall.smash', '#ffd23f'); this.cheerT = CHEER_SEC;
        } else if (w) {
          this.fx.hazardPuff(st.x, wy); this.fx.ring(this.cam.sx(st.x), this.cam.sy(wy), '#ff9a7a'); this.cam.shake = Math.max(this.cam.shake, 8); this.boostT = BOOST_SEC;
          this.say('wall.need', '#ffb3a7', { n: String(e.needPct) });
        }
      }
      if (st && e.type === 'snag') { // E3: hits in a row grow the pop, the blade and the badge
        this.combo = this.time - this.comboAt < COMBO_SEC ? this.combo + 1 : 1; this.comboAt = this.time;
        this.fx.snagPop(st.x, altY(st.x, st.y), e.kind === 'whirlFeather' || e.kind === 'updraftRing' ? '#9fe3ff' : this.combo >= 3 ? '#ffd23f' : '#ffe066', this.combo);
        this.popT = POP_SEC;
        { const [tx, ty] = chipXY(e.kind); this.fx.itemFly(this.cam.sx(st.x), this.cam.sy(altY(st.x, st.y)), tx, ty, e.kind); this.pocketPop.set(e.kind, -0.6); } // E12: into the pocket (the chip pops when it lands)
        if (this.combo >= 3) this.say('fx.combo', '#ffd23f', { n: String(this.combo) });
        if (e.treasure) { // the first treasure: the biggest pop of the throw
          const sx = this.cam.sx(st.x), sy = this.cam.sy(altY(st.x, st.y));
          this.say('treasure.snatched', '#ffd23f'); this.fx.confettiBurst(sx, sy, 40); this.fx.ring(sx, sy, '#ffd23f');
          this.cheerT = CHEER_SEC; this.cam.shake = Math.max(this.cam.shake, 8);
        }
      }
      if (st && e.type === 'hazard' && e.kind !== 'gustZone') this.fx.hazardPuff(st.x, altY(st.x, st.y));
      if (st && e.type === 'kink') {
        this.fx.gust(st.x, altY(st.x, st.y), 1, '#8fd4ff', 16); this.fx.ring(this.cam.sx(st.x), this.cam.sy(altY(st.x, st.y)), '#8fd4ff');
        this.cam.shake = Math.max(this.cam.shake, 5); this.say('fx.kink', '#8fe3ff');
      }
      if (st && e.type === 'bounce') { this.fx.hazardPuff(st.x, 10); this.fx.ring(this.cam.sx(st.x), this.cam.sy(8), '#9cf08a'); this.cam.shake = Math.max(this.cam.shake, 6); this.say('fx.bounce', '#9cf08a'); }
      if (st && e.type === 'rocket') { this.rocketT = 0.9; this.fx.ring(this.cam.sx(st.x), this.cam.sy(altY(st.x, st.y)), '#ffae2e'); this.cam.shake = Math.max(this.cam.shake, 9); this.say('fx.rocket', '#ffae2e'); }
      if (st && e.type === 'hop') { this.fx.ring(this.cam.sx(st.x), this.cam.sy(altY(st.x, st.y)), '#9cf08a'); this.say('fx.hop', '#9cf08a'); }
      if (st && e.type === 'block') { this.fx.ring(this.cam.sx(st.x), this.cam.sy(altY(st.x, st.y)), '#8fe3ff'); this.say('fx.block', '#8fe3ff'); }
      if (st && e.type === 'obstacle') { // 1-B: a rustle or a wing gust, or the blade slipped past (the bird flies on)
        const sx = this.cam.sx(st.x), sy = this.cam.sy(altY(st.x, st.y));
        if (e.outcome === 'hit') {
          this.fx.ring(sx, sy, '#ffb3a7'); this.cam.shake = Math.max(this.cam.shake, 7);
          if (e.kind === 'branch') this.fx.hazardPuff(st.x, altY(st.x, st.y)); else this.fx.gust(st.x, altY(st.x, st.y), -1, WIND_DOWN, 14);
          this.say(e.kind === 'bird' ? 'obstacle.bird' : 'obstacle.branch', '#ffb3a7'); this.cues.push('swap');
        } else { this.fx.ring(sx, sy, '#8fe3ff'); this.say(e.outcome === 'dodge' ? 'obstacle.dodge' : 'fx.block', '#8fe3ff'); }
      }
      if (st && e.type === 'lucky') { this.fx.ring(this.cam.sx(st.x), this.cam.sy(altY(st.x, st.y)), '#ffe066'); this.say('fx.lucky', '#ffe066'); }
      if (st && e.type === 'loop') { this.fx.ring(this.cam.sx(st.x), this.cam.sy(altY(st.x, st.y)), '#c9b6ff'); this.say('fx.loop', '#d8c9ff'); }
      if (st && e.type === 'gust') {
        const gy = altY(st.x, st.y);
        this.fx.gust(st.x, gy, e.sign, e.sign > 0 ? WIND_UP : WIND_DOWN, e.sign > 0 ? 40 : 22);
        this.gusts.push({ x: e.x, sign: e.sign, age: 0 }); if (this.gusts.length > 4) this.gusts.shift();
        this.cam.shake = Math.max(this.cam.shake, e.sign > 0 ? 11 : 7);
        if (e.sign > 0) { // E2: an arcade booster — squash, a double wind ring, a callout
          this.boostT = BOOST_SEC; this.boostMoodT = BOOST_MOOD_SEC;
          this.fx.ring(this.cam.sx(st.x), this.cam.sy(gy), '#ffffff'); this.fx.ring(this.cam.sx(st.x), this.cam.sy(gy), WIND_UP);
          if (!this.callout) this.say('fx.boost', '#9fe3ff');
        }
      }
      if (st && e.type === 'caught') {
        const hx = this.cam.sx(TUNING.hand.x), hy = this.cam.sy(TUNING.hand.y);
        if (e.quality === 'perfect') { this.fx.ring(hx, hy, '#ffd23f'); this.fx.ring(hx, hy, '#ffffff'); this.fx.confettiBurst(hx, hy, 40); } // E3: + confetti (main adds a short slow-mo)
        else this.fx.ring(hx, hy, '#ffffff');
        const coins = st.haul.reduce((a, h) => a + h.coins, 0) + Math.round(st.maxX / 100);
        this.fx.coinStream(hx, hy, WALLET_XY[0], WALLET_XY[1], Math.max(4, Math.min(40, coins)));
        if (st.haul.length > 0) { const [px, py] = pocketCentre(); this.fx.coinStream(px, py, WALLET_XY[0], WALLET_XY[1], Math.min(30, 6 + st.haul.length * 2)); } // E12: the pocket pours out
        this.walletDelay = 0.55;
      }
      if (st && e.type === 'missed') {
        const n = st.haul.reduce((a, h) => a + h.coins, 0); if (n > 0) this.fx.scatter(st.x, altY(st.x, Math.max(10, st.y)), n);
        if (st.haul.length > 0) { const [px, py] = pocketCentre(); this.fx.spill(px, py, st.haul.map((h) => h.kind)); } // E12: the pocket bursts
      }
      if (e.type === 'hazard') this.cam.shake = Math.max(this.cam.shake, 3);
      else if (e.type === 'throw') {
        this.gusts.length = 0; this.rocketT = 0; this.resetJuice(); this.poseFlash = { pose: 'throw', age: 0 };
        if (e.match === 'triple') { // E13: three alike — a gold blast (777 = fever)
          this.say(e.mul !== undefined && e.mul >= 1.35 ? 'slot.fever' : 'slot.triple', '#ffd23f');
          this.fx.confettiBurst(this.cam.sx(TUNING.hand.x), this.cam.sy(TUNING.hand.y + 120));
        }
        if (st && st.queue.length > 0 && e.match) { this.fx.coinStream(this.cam.sx(TUNING.hand.x), this.cam.sy(TUNING.hand.y), QUEUE_FRONT.x, QUEUE_FRONT.y, 6); this.queuePop = 1; } // E13: starting items into the queue
        if (e.perfect) { // E3: a PERFECT launch hits hard — speed lines, a gold ring, a jolt (main adds the hit-stop)
          if (e.match !== 'triple') this.say('throw.perfect', '#ffd23f');
          this.cheerT = CHEER_SEC;
          this.fx.speedBurst(TUNING.hand.x + 20, TUNING.hand.y, '#ffd23f', 22);
          this.fx.ring(this.cam.sx(TUNING.hand.x), this.cam.sy(TUNING.hand.y), '#ffd23f');
          this.cam.shake = Math.max(this.cam.shake, 7);
        }
      }
      else if (e.type === 'caught') {
        this.say(e.clutch ? 'catch.clutch' : e.quality === 'perfect' ? 'catch.perfect' : 'catch.good', e.quality === 'perfect' ? '#ffd23f' : '#ffffff');
        const mul = g?.lastBank?.comboMul ?? 1; // the catch combo this one paid, named apart from the snack chain
        if (mul > 1 && this.callout) this.callout.sub = t(this.locale, 'catch.combo', { n: mul });
        if (g?.st?.haul.some((h) => h.treasure)) { // the treasure is home: say so, with what the catch paid
          this.say('treasure.banked', '#ffd23f');
          if (this.callout) this.callout.sub = t(this.locale, 'treasure.coins', { n: g.lastBank?.bank ?? 0 });
        }
        this.cam.shake = e.quality === 'perfect' ? 8 : 4;
      } else if (e.type === 'whiff') { this.say('catch.whiff', '#ffb3a7'); this.poseFlash = { pose: 'whiff', age: 0 }; }
      else if (e.type === 'relicSnag') { this.say('hud.relicCarried', '#ffd23f'); this.cheerT = CHEER_SEC; }
      else if (e.type === 'missed') {
        if (g?.rescued) this.say('save.callout', '#9cf08a', { n: String(g.streak) }); // B2: the free save took this one
        else this.say(`miss.${e.reason}` as LocaleKey, '#ff7a6b');
      }
    }
  }
  /** E24: the Midas shield, a pulsing gold bubble round the blade (blinks as it runs out) */
  private shield(c: CanvasRenderingContext2D, x: number, y: number, r: number, ticks: number): void {
    if (ticks < 60 && Math.sin(this.time * 18) > 0) return;
    const R = r * (1.5 + 0.08 * Math.sin(this.time * 8));
    c.save(); c.fillStyle = 'rgba(255,207,63,0.28)'; c.strokeStyle = ITEM_TINT.midas; c.lineWidth = 5;
    c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.fill(); c.stroke(); c.restore();
  }
  /** E24: the Auto-Reel armed: a ring at the glove, and on the way home a dashed line reeling the blade in */
  private reelLine(c: CanvasRenderingContext2D, x: number, y: number, returning: boolean): void {
    const hx = this.cam.sx(TUNING.hand.x), hy = this.cam.sy(TUNING.hand.y);
    c.save(); c.strokeStyle = ITEM_TINT.autoreel; c.lineWidth = 4;
    c.beginPath(); c.arc(hx, hy, 34 + 4 * Math.sin(this.time * 8), 0, Math.PI * 2); c.stroke();
    if (returning) { c.setLineDash([12, 10]); c.lineDashOffset = this.time * 80; c.beginPath(); c.moveTo(hx, hy); c.lineTo(x, y); c.stroke(); }
    c.restore();
  }
  /** E3: the blade is sagging — four thin red bars pulse at the screen edges (cheap: no full-screen fill, E24) */
  private redEdge(c: CanvasRenderingContext2D): void {
    const w = LOGICAL_W, h = LOGICAL_H, a = 0.25 + 0.25 * Math.sin(this.time * 10), b = 12;
    c.fillStyle = `rgba(255,70,60,${a.toFixed(3)})`;
    c.fillRect(0, 0, w, b); c.fillRect(0, h - b, w, b); c.fillRect(0, b, b, h - 2 * b); c.fillRect(w - b, b, b, h - 2 * b);
  }
  /** E12: the pocket panel (icon × count chips + weight bar) while the blade is out */
  private pocket(c: CanvasRenderingContext2D, g: Game, dtSec: number): void {
    for (const [k, a] of this.pocketPop) this.pocketPop.set(k, a + dtSec);
    const st = g.st;
    if (!st || g.state !== 'FLIGHT') { this.pocketShown = false; return; }
    const counts = new Map<ObjectKind, number>();
    for (const h of st.haul) counts.set(h.kind, (counts.get(h.kind) ?? 0) + 1);
    drawLootHud(c, { counts: [...counts], load: this.load, t: this.time, pop: this.pocketPop });
    this.pocketShown = true;
  }
  /** E4: Pip's reaction cam while the blade is out (FLIGHT, MISSED): pick the mood, draw it, add its box to the HUD */
  private pipCam(c: CanvasRenderingContext2D, g: Game, bladeSx: number, dtSec: number): void {
    const st = g.st;
    if (!st || (g.state !== 'FLIGHT' && g.state !== 'MISSED')) {
      this.pipMood = null; this.pipShown = 0; this.pipLabel = null;
      this.pipView = { scale: 1, alpha: 1, label: null, box: null }; return;
    }
    const saved = g.state === 'MISSED' && g.rescued; // B2: relief, not "NOOO!"
    const mood: PipMood = g.state === 'MISSED' ? (saved ? 'cheer' : 'miss') : this.cheerT > 0 ? 'cheer' : this.boostMoodT > 0 ? 'boost'
      : this.combo >= 2 && this.time - this.comboAt < COMBO_MOOD_SEC ? 'combo' : this.overload > 0 ? 'heavy' : 'fly';
    if (mood !== this.pipMood) {
      this.pipMood = mood; this.pipAge = 0;
      if (mood !== 'fly' && !(this.pipLabel && this.pipLabel.age < 0.05)) this.pipSay(saved ? 'pip.saved' : PIP_LABEL[mood]); // E19 ③: one short line a reaction
    } else this.pipAge += dtSec;
    this.pipShown += dtSec;
    if (this.pipLabel) { this.pipLabel.age += dtSec; if (this.pipLabel.age >= LABEL_SEC) this.pipLabel = null; }
    const box = pipCamBox(this.portrait ? 'portrait' : this.mobile ? 'land' : 'desktop', this.pipButtons);
    // E25: the same size, place and full opacity on every leg (no shrink or fade on the way home)
    const label = box.label && this.pipLabel ? { text: t(this.locale, this.pipLabel.key), age: this.pipLabel.age } : null;
    const drawn = drawPipCam(c, { mood, t: this.time, age: this.pipAge, shown: this.pipShown, gaze: Math.max(-1, Math.min(1, (bladeSx - (box.x + box.w / 2)) / 420)),
      box, scale: 1, alpha: box.alpha, label });
    this.pipView = { scale: 1, alpha: box.alpha, label: label?.text ?? null, box: drawn };
    hudRects.push({ id: 'pipCam', ...drawn });
  }
  /** E19 ③: Pip's speech bubble (replaces the one showing) */
  private pipSay(key: LocaleKey): void { this.pipLabel = { key, age: 0 }; }
  /** E5: breaking into space (stardust, "SPACE!", a zero-g tone, Pip cheers) and the comic burning re-entry on the way home */
  private spaceWatch(st: ThrowState, g: Game, bx: number, ay: number, dtSec: number): void {
    if (g.state !== 'FLIGHT') return;
    if (!this.inSpace && ay >= SPACE.altPx) {
      this.inSpace = true; this.spaceVisits++;
      this.fx.stardust(bx, ay); this.say('fx.space', '#c9b6ff'); this.cheerT = CHEER_SEC; this.cues.push('space'); this.pipSay('pip.space'); // E19 ③
      this.cam.shake = Math.max(this.cam.shake, 6);
    } else if (this.inSpace && ay < SPACE.altPx && st.phase !== 'OUT') {
      this.inSpace = false; this.reentryT = REENTRY_SEC;
      this.say('fx.reentry', '#ffae2e'); this.cues.push('reentry');
    }
    if (this.reentryT > 0) { this.reentryT -= dtSec; if (dtSec > 0) { this.fx.flame(bx + 20, ay + 18); this.fx.flame(bx + 6, ay + 4); } }
  }
  /** E5: sounds the renderer finds (not sim events): main hands them to the audio each frame */
  takeCues(): string[] { const q = this.cues; this.cues = []; return q; }
  /** a fresh throw's juice state: no combo, cheer, boost or squashed pad (a new throw, or a staged test scene) */
  resetJuice(): void { this.pocketPop.clear(); this.combo = 0; this.comboAt = -99; this.cheerT = 0; this.boostMoodT = 0; this.padHit = null; this.inSpace = false; this.reentryT = 0; this.tierToast = null; this.tierShown = 0; this.pipLabel = null; }
  /** the catch combo badge under the callout (test hook) */
  get comboText(): string | null { return this.callout?.sub ?? null; }
  /** the callout on screen now (test hook) */
  get calloutText(): string | null { return this.callout?.text ?? null; }
  /** E17: the tier toast on screen now (test hook) */
  get tierToastText(): string | null { return this.tierToast?.text ?? null; }
  private say(key: LocaleKey, color: string, vars?: Record<string, string>): void { this.callout = { text: t(this.locale, key, vars), color, age: 0 }; }

  onProgress(p: ProgressEvents): void {
    if (p.relic) {
      const def = RELIC_ORDER.find((r) => r.id === p.relic);
      if (def) this.banner = { text: t(this.locale, 'relic.retrieved', { name: t(this.locale, def.nameKey as LocaleKey) }), sub: t(this.locale, 'relic.power', { fx: t(this.locale, `${def.nameKey}.fx` as LocaleKey) }), age: 0 };
      this.fx.confetti(LOGICAL_W); this.cam.shake = Math.max(this.cam.shake, 8);
    } else if (p.milestones.length > 0) { // B1: the furthest marker this throw passed, with all their coins
      const last = p.milestones[p.milestones.length - 1], coins = p.milestones.reduce((a, m) => a + m.coins, 0);
      if (last) this.banner = { text: t(this.locale, 'milestone.reached', { m: last.atM }), sub: t(this.locale, 'milestone.sub', { coins }), age: 0 };
      this.fx.confetti(LOGICAL_W);
    } else if (p.pb) this.say('hud.pb', '#ffe066');
  }
  private toast: { text: string; age: number } | null = null;

  draw(c: CanvasRenderingContext2D, g: Game, alpha: number, dtSec: number, timeScale: number, _paused: boolean): void {
    this.time += dtSec;
    const gear = gearLook(g.save.upgrades); // UPU 1: bought parts show on the blade at once
    const st = g.st;
    const flying = g.state === 'FLIGHT' && !!st;
    const bx = st ? g.prevX + (st.x - g.prevX) * alpha : TUNING.hand.x;
    const by = st ? g.prevY + (st.y - g.prevY) * alpha : TUNING.hand.y;
    const bladeAltY = (x: number, y: number): number => throwAltY(st, x, y);
    const ay = bladeAltY(bx, by); // E1/E21: drawn height (the lift on the way out, the 2^x curve home)
    if (this.coverShot?.cam) this.cam.snap(this.coverShot.cam); else { this.cam.update(this.camTarget(g, alpha), dtSec); if (flying) this.cam.keepBelowTop(ay); }
    this.world.labels = !this.coverShot?.noHud;
    // idle on READY: prepare the biomes this player can reach, one every 8th frame, so flights never stall on a bake
    if (g.state === 'READY' && this.readyFrames++ % 8 === 7) this.world.warm(c, biomeAtM(g.save.bestM).id + 1);
    this.worldGoal(g);
    resetWindStats();
    this.world.draw(c, this.cam, g.save.bestM, g.save.relics.length, this.time);
    if (st && (g.state === 'FLIGHT' || g.state === 'MISSED')) drawObjects(c, this.cam, activeObjects(st, this.cam.x), this.time, st.stats.pickupRadiusPx > 0 && MODELS[g.save.models.equipped].mods.pickupMul ? { x: bx, y: returnMix(st) > 0 ? ay : by, r: st.stats.pickupRadiusPx, drawn: returnMix(st) > 0 } : null, altY, t(this.locale, 'treasure.label')); // loot stays put: the return curve is the blade's alone
    if (st && g.state !== 'READY') { if (this.padHit) this.padHit.age += dtSec; drawBouncers(c, this.cam, st.seed, this.padHit); } // E10
    drawWalls(c, this.cam, st && (g.state === 'FLIGHT' || g.state === 'MISSED' || g.state === 'CAUGHT') ? st.wallsBroken : 0, this.time); // E8
    this.wind(c, g, bx, ay, dtSec);
    this.route(c, g, bx);
    this.windDrawn = { ...windStats };
    this.forecastData(g);
    this.trail(c, g, bx, ay, dtSec);

    // Pip
    let pose: Pose = 'idle';
    if (g.state === 'WINDUP') pose = 'windup';
    else if (g.state === 'CAUGHT') pose = 'catch';
    else if (g.state === 'MISSED') pose = 'miss';
    if (this.poseFlash) { this.poseFlash.age += dtSec; if (this.poseFlash.age < 0.25 && g.state === 'FLIGHT') pose = this.poseFlash.pose; }
    if (this.coverShot?.pose) pose = this.coverShot.pose;
    const pi = { pose, p: st && g.state === 'WINDUP' ? (st.reels ? Math.min(1, st.windTicks / SLOT.stopTicks[2]) : windP(st.windTicks)) : 0, t: this.time }; // E13: the slot pulls back over its 0.4 s
    drawThrower(c, this.cam, pi);

    // boomerang: in flight, or resting in the glove while caught
    if (st && (g.state === 'FLIGHT' || g.state === 'MISSED')) {
      this.angle += dtSec * timeScale * (6 + 26 * st.s);
      // E1: the apex swing reads as a wide 3D turn: the blade grows towards the viewer while it comes round
      const tf = st.phase === 'STALL' ? 0 : turnFactor(st.vx, st.v0);
      if (this.boostT > 0) this.boostT = Math.max(0, this.boostT - dtSec);
      if (this.popT > 0) this.popT = Math.max(0, this.popT - dtSec);
      const boost = (this.boostT > 0 ? Math.sin((1 - this.boostT / BOOST_SEC) * Math.PI) * 0.4 : 0) // E2: pops up and settles
        + (this.popT > 0 ? Math.sin((1 - this.popT / POP_SEC) * Math.PI) * Math.min(0.12 + 0.03 * this.combo, 0.36) : 0); // E3: each snag swells it
      // E3: overload tell — the load against what the spin can hold (the sim's sag threshold is m = H·s)
      const load = st.m / Math.max(1e-6, st.stats.hover * Math.max(st.s, 0.05));
      this.load = load;
      this.overload = g.state === 'FLIGHT' ? Math.max(0, Math.min(1, (load - OVERLOAD_WARN) / (1 - OVERLOAD_WARN))) : 0;
      if (this.overload > 0 && dtSec > 0 && this.trailTick % Math.max(2, Math.round(9 - 6 * this.overload)) === 0) this.fx.sweat(bx, ay);
      if (st.magnetTicks > 0 && g.state === 'FLIGHT') { // E7: the magnet's reach, a pulsing dashed ring
        const rr = pickupRadius(st) * this.cam.z;
        c.save(); c.setLineDash([10, 10]); c.lineDashOffset = -this.time * 60; c.strokeStyle = `rgba(232,69,60,${0.45 + 0.25 * Math.sin(this.time * 10)})`; c.lineWidth = 4;
        c.beginPath(); c.arc(this.cam.sx(bx), this.cam.sy(ay), rr, 0, Math.PI * 2); c.stroke(); c.restore();
      }
      this.bladeR = bladeRadius(this.cam.z * (1 + 0.45 * tf + boost), 1); // E16 (test hook)
      if (st.midasTicks > 0 && g.state === 'FLIGHT') this.shield(c, this.cam.sx(bx), this.cam.sy(ay), this.bladeR, st.midasTicks);
      drawBoomerang(c, this.cam.sx(bx), this.cam.sy(ay), this.angle, { z: this.cam.z * (1 + 0.45 * tf + boost), mul: 1, s: st.s, sagPx: st.sagPx, model: g.save.models.equipped, gear, t: this.time, aura: st.haul.length > 0 ? this.load : 0 }); // E12: clean blade, the haul is in the pocket
      if (st.trisplitTicks > 0 && st.phase !== 'STALL' && g.state === 'FLIGHT') { // E24: the two clones, tinted, above and below
        for (const side of [1, -1] as const) {
          const wy = bladeAltY(bx, cloneY(st, side, st.flightTicks - 1 + alpha, by)), cx = this.cam.sx(bx), cy = this.cam.sy(wy);
          c.save(); c.globalAlpha = 0.45; c.fillStyle = ITEM_TINT.trisplit; c.beginPath(); c.arc(cx, cy, this.bladeR, 0, Math.PI * 2); c.fill(); c.restore();
          drawBoomerang(c, cx, cy, -this.angle * side, { z: this.cam.z, mul: 0.85, s: st.s, sagPx: 0, model: g.save.models.equipped, gear, t: this.time });
          if (dtSec > 0 && st.flightTicks % 4 === 0) this.fx.trail(bx, wy, 'star', ITEM_TINT.trisplit);
        }
      }
      if (st.featherTicks > 0 && g.state === 'FLIGHT' && dtSec > 0 && st.flightTicks % 4 === 0) this.fx.trail(bx, ay, 'petal', ITEM_TINT.feather);
      if (st.autoReel && g.state === 'FLIGHT') this.reelLine(c, this.cam.sx(bx), this.cam.sy(ay), st.phase === 'RETURN');
      if (st.stats.twinPx > 0 && st.phase !== 'STALL' && g.state === 'FLIGHT') { // the twin weaves round the first blade
        c.globalAlpha = 0.85;
        drawBoomerang(c, this.cam.sx(bx), this.cam.sy(bladeAltY(bx, twinY(st,st.flightTicks - 1 + alpha, by))), -this.angle, { z: this.cam.z, mul: 0.85, s: st.s, sagPx: 0, model: g.save.models.equipped, gear, t: this.time });
        c.globalAlpha = 1;
      }
      this.spaceWatch(st, g, bx, ay, dtSec);
      if (st.rocketTicks > 0 && g.state === 'FLIGHT') this.rocketT = Math.max(this.rocketT, 0.12); // E14: the burn keeps the flame lit
      if (this.rocketT > 0) { this.rocketT -= dtSec; if (dtSec > 0) { this.fx.flame(bx, ay); if (st.rocketTicks > 0 && this.trailTick % 3 === 0) this.fx.flame(bx, ay); } }
      if (st.phase === 'STALL' && (this.trailTick++ % 4 === 0)) this.fx.sputter(bx, ay);
    } else {
      // resting in the glove (READY, WINDUP pull-back, CAUGHT)
      const [ox, oy] = gloveOffset(pi);
      const caughtHaul: ObjectKind[] = []; // E12: the haul lives in the pocket, never on the blade
      drawBoomerang(c, this.cam.sx(TUNING.hand.x + ox + 14 - 30 * pi.p), this.cam.sy(TUNING.hand.y + oy + 16 - 10 * pi.p), -0.5 - pi.p * 0.8, { z: this.cam.z, mul: GLOVE_BLADE_MUL, s: 0, sagPx: 0, model: g.save.models.equipped, gear, t: this.time, haul: caughtHaul });
    }

    // arrival ghost + reach band during RETURN only
    this.ghostDrawn = false;
    if (flying && st && st.phase === 'RETURN' && g.ghost && g.ghost.arrived && !this.coverShot?.noHud) {
      drawGhost(c, this.cam, TUNING.hand.y, st.stats.reachPx, g.ghost.arrivalY, g.ghost.willReach);
      this.ghostDrawn = true;
    }

    if (!this.modalOpen && !this.coverShot) {
      const hx = this.cam.sx(TUNING.hand.x), hy = this.cam.sy(TUNING.hand.y);
      if (g.state === 'WINDUP' && st?.reels) { // E13: the power slot over Pip's head (stays a moment after the launch, fading)
        // right of the coach bubble over Pip's head
        const b = drawSlotReels(c, this.cam.sx(350), this.cam.sy(330), { reels: st.reels, ticks: st.windTicks, t: this.time });
        this.slotShown = { reels: st.reels, x: b.x + b.w / 2, y: b.y, age: 0 }; this.slotBox = b;
      } else if (g.state === 'WINDUP') drawPowerGauge(c, this.cam.sx(-70), this.cam.sy(250), pi.p);
      else if (this.slotShown && this.slotShown.age < SLOT_LINGER_SEC) {
        const s = this.slotShown; s.age += dtSec;
        this.slotBox = drawSlotReels(c, s.x, s.y, { reels: s.reels, ticks: 99, t: this.time, alpha: 1 - s.age / SLOT_LINGER_SEC });
      } else this.slotBox = null;
      if (g.state === 'READY' && g.pullTip) drawPressHand(c, hx + 190, hy + 70, this.time);
      // 2026-12-30 feedback: the GOOD / PERFECT window on the glove for every way home (not just the coach's throws)
      this.catchZone = null;
      if (flying && st && st.phase === 'RETURN' && !st.autoReel) {
        const w = catchWindow(st), tt = ticksToHand(st);
        const zone: CatchZone = { goodTicks: w.goodTicks, perfectTicks: w.perfectTicks, perfectAllowed: w.perfectAllowed, passTicks: TUNING.passTicks, reach: inReach(st) };
        drawCatchRing(c, hx, hy, tt, zone, t(this.locale, 'catch.zone'), this.time);
        if (tt <= 75 && tt >= -6) this.catchZone = { ...zone, ticks: tt, at: catchZoneAt(tt, zone) };
      }
    }

    this.fx.update(dtSec);
    this.fx.draw(c, (x) => this.cam.sx(x), (y) => this.cam.sy(y), this.cam.z);
    if (this.overload >= 1 && flying && !this.coverShot) this.redEdge(c); else this.overload = flying ? this.overload : 0;
    if (this.banner) { this.banner.age += dtSec; if (this.banner.age > 3.6) this.banner = null; }
    if (this.tierToast) { this.tierToast.age += dtSec; if (this.tierToast.age > TIER_TOAST_SEC) this.tierToast = null; }
    if (this.callout) { this.callout.age += dtSec; if (this.callout.age > 2.2) this.callout = null; }
    if (this.toast) { this.toast.age += dtSec; if (this.toast.age > 3) this.toast = null; }
    this.cheerT = Math.max(0, this.cheerT - dtSec); this.boostMoodT = Math.max(0, this.boostMoodT - dtSec); // E4: tick even under a modal
    if (this.coverShot?.noHud) return;
    if (this.modalOpen) { hudRects.length = 0; this.hintText = null; if (g.state === 'RUN_SUMMARY') this.journey(c, g); return; }
    const hk = g.hint ? HINT_KEYS[g.hint] : undefined;
    // Comet and Froggy: the boomerangs with a tap of their own — say so while it is loaded
    const rocket = flying && st && st.phase === 'OUT' && st.stats.rocketV0 > 0 && !st.rocketed;
    const hops = flying && st && st.phase === 'OUT' ? st.stats.hops - st.hopped : 0;
    this.hintText = hops > 0 ? t(this.locale, 'hint.hop', { n: hops }) : rocket ? t(this.locale, 'hint.rocket') : hk ? t(this.locale, hk) : null;
    const coach = this.coachView(g);
    drawHud(c, {
      distanceM: st ? Math.max(0, (flying ? st.x : st.maxX) / 10) : (g.lastResult?.distanceM ?? 0),
      bestM: g.save.bestM, bestLabel: t(this.locale, 'hud.best'), coins: this.wallet(g.save.coins, dtSec),
      // in flight the pocket takes this corner; level and XP only move when a throw ends
      growth: g.state === 'FLIGHT' ? undefined : { label: t(this.locale, 'growth.level', { n: g.save.growth.level }), frac: g.save.growth.xp / xpToNext(g.save.growth.level), gems: g.save.growth.gems },
      haulCoins: st && (g.state === 'FLIGHT' || g.state === 'WINDUP') ? haulValue(perBiomeMetres(st.maxX), st.haul.reduce((a, h) => a + h.coins, 0), g.save.relics.length, g.bankCombo, g.windOfDay, relicBonus(g.save.relics, 'coins') * incomeMul(g.save)) : 0,
      spin: st && g.state !== 'WINDUP' ? st.s : null, combo: comboMul(g.bankCombo),
      hint: coach ? null : this.hintText ?? (this.toast ? this.toast.text : null), callout: this.callout,
      banner: this.banner, tierToast: this.tierToast,
      bestTail: g.save.bestTier > 0 && !coach ? t(this.locale, TIERS[g.save.bestTier]?.nameKey as LocaleKey) : null,
      paused: null, // the PAUSED overlay is DOM (ui/Pause.ts)
      // B2: shown while armed (a streak to protect), once the auto-catch throws are over
      save: g.state === 'READY' && g.saveReady && g.save.throwsTotal >= TUNING.assist.autoCatchThrows ? t(this.locale, 'save.ready') : null,
      event: g.state === 'READY' && !coach ? this.eventLine(g) : null,
    });
    this.journey(c, g);
    hudRects.push({ id: 'journey', ...JOURNEY_BOX });
    if (coach) { const b = drawCoach(c, coach, this.time); hudRects.push({ id: 'coach', ...b }); }
    this.pipCam(c, g, st ? this.cam.sx(bx) : LOGICAL_W, dtSec);
    this.pocket(c, g, dtSec);
    if (this.queuePop > 0) this.queuePop = Math.max(0, this.queuePop - dtSec * 4);
    if (this.swapPop > 0) this.swapPop = Math.max(0, this.swapPop - dtSec * 4);
    const buffs = st && g.state === 'FLIGHT' ? this.buffs(st) : [];
    this.buffsShown = buffs.length;
    this.queueShown = !!st && g.state === 'FLIGHT' && (st.queue.length > 0 || buffs.length > 0);
    if (st && this.queueShown) drawItemQueue(c, { queue: st.queue, t: this.time, key: t(this.locale, this.mobile ? 'item.key.mobile' : 'item.key.desktop'), pop: this.queuePop, swapKey: st.canSwap ? t(this.locale, this.mobile ? 'item.swap.mobile' : 'item.swap.desktop') : null, swapPop: this.swapPop, buffs }); // E7 (+ E14 gauges)
    this.pullTip(c, g, dtSec);
    if (g.coach && flying && st && st.haul.length > 0) drawKeepBubble(c, t(this.locale, 'coach.keep'), this.time);
  }

  /** UPU 2: the journey bar — filled to the longest throw (the one in the air counts), a dot where the blade is now */
  journeyLabel = '';
  private journey(c: CanvasRenderingContext2D, g: Game): void {
    const st = g.st, nowM = st && (g.state === 'FLIGHT' || g.state === 'MISSED') ? Math.max(0, st.x / 10) : null;
    const best = journeyAt(Math.max(g.save.bestM, g.save.quest.bestM, st ? st.maxX / 10 : 0));
    const at = nowM === null ? null : journeyAt(nowM);
    this.journeyLabel = t(this.locale, 'journey.label', { s: best.stage + 1, p: best.pct.toFixed(1) });
    drawJourney(c, { fill: best.pct / 100, now: at ? at.pct / 100 : null, label: this.journeyLabel });
  }

  /** the event in one short line for the top row; the full two-part banner text stays in eventBanner */
  private eventLine(g: Game): string | null {
    const b = this.eventBanner(g), e = g.events.current;
    if (!b || !e) return null;
    const fx = t(this.locale, `event.${e.id}.short` as LocaleKey, { n: e.id === 'chain' ? chainCoins(g.save) : EVENT.gold.coinMul });
    return `${b.title}${e.id === 'gold' ? ' ' : ' · '}${fx} · ${t(this.locale, 'event.left', { n: e.left })}`;
  }

  /** the orders panel's "today's goals": the four lines, or only today's record while the coach is still teaching */
  panelGoals(g: Game): { text: string; frac: number; done: boolean }[] {
    return g.save.throwsTotal > 0 ? (this.coached(g) ? this.todayRows(g) : this.goalLines(g)) : [];
  }
  coached(g: Game): boolean { return this.coachView(g) !== null; }

  /** today's distance record, a goal row: what today reached, and what there is to beat now or tomorrow */
  todayRows(g: Game): { text: string; frac: number; done: boolean }[] {
    const v = distanceView(g.save.daily.distance, g.day);
    if (v.todayM <= 0 && v.prevM <= 0) return [];
    const when = t(this.locale, v.yesterday ? 'dist.yesterday' : 'dist.lastDay');
    const note = v.prevM <= 0 ? t(this.locale, 'dist.tomorrow')
      : v.beaten ? t(this.locale, 'dist.record', { d: Math.max(1, Math.round(v.todayM - v.prevM)), when })
        : t(this.locale, 'dist.short', { d: Math.max(1, Math.ceil(v.prevM - v.todayM)), when });
    return [{ text: t(this.locale, 'dist.today', { m: Math.round(v.todayM), note }), frac: v.prevM > 0 ? v.todayM / v.prevM : 1, done: v.beaten }];
  }

  /** E9: the PB flag's label and the next distance marker planted in the field (a relic already stands there itself) */
  private worldGoal(g: Game): void {
    const s = g.save, r = readyGoals(s);
    this.world.nextText = t(this.locale, 'space.next'); // E6
    this.world.bestText = s.bestM > 0 ? t(this.locale, 'world.best', { m: Math.round(s.bestM) }) : null;
    this.world.goal = r.milestone ? { m: r.milestone.atM, text: t(this.locale, 'world.marker', { coins: r.milestone.coins }) } : null;
  }

  /** E28: the READY banner of this run's event: what it is, what it does, throws left */
  eventBanner(g: Game): { title: string; sub: string } | null {
    const e = g.events.current;
    if (!e || g.dailyRun !== null) return null;
    const vars = { n: e.id === 'chain' ? chainCoins(g.save) : EVENT.gold.coinMul };
    return {
      title: t(this.locale, 'event.head', { name: t(this.locale, `event.${e.id}` as LocaleKey) }),
      sub: `${t(this.locale, `event.${e.id}.desc` as LocaleKey, vars)} · ${t(this.locale, 'event.left', { n: e.left })}`,
    };
  }

  /** A2: today's goals — next relic (metres) and next Arm Power level (coins) */
  goalLines(g: Game): { text: string; frac: number; done: boolean }[] {
    const tr = (k: LocaleKey, p?: Record<string, string | number>): string => t(this.locale, k, p), r = readyGoals(g.save), out = [];
    if (g.dailyRun !== null) out.push({ text: tr('goal.daily', { n: g.run.bank }), frac: 1, done: true }); // C3: this run is the Daily Run
    if (r.milestone) out.push({ text: tr('goal.milestone', { m: r.milestone.atM, left: r.milestone.toGoM, coins: r.milestone.coins }), frac: r.milestone.frac, done: false });
    else out.push(r.relic
      ? { text: tr('goal.relic', { name: tr(r.relic.nameKey as LocaleKey), left: r.relic.leftM }), frac: r.relic.frac, done: false }
      : { text: tr('goal.best', { m: Math.round(r.bestM) }), frac: 1, done: false });
    if (r.upgrade) {
      const name = tr(`upgrade.${r.upgrade.id}` as LocaleKey), ready = r.upgrade.left === 0;
      out.push({ text: tr(ready ? 'goal.upgradeReady' : 'goal.upgrade', { name, lv: r.upgrade.toLevel, n: r.upgrade.left }), frac: r.upgrade.frac, done: ready });
    }
    // C3: today's wind goal (paid once a day)
    const w = windGoalView(g.save, g.windOfDay, g.day), what = tr(w.def.textKey as LocaleKey, { n: w.def.target });
    out.push(w.done ? { text: tr('goal.windDone', { goal: what }), frac: 1, done: true }
      : { text: tr('goal.wind', { goal: what, p: w.progress, t: w.def.target, n: w.coins }), frac: w.progress / w.def.target, done: false });
    out.push(...this.todayRows(g));
    return out;
  }

  /** "pull back and let go" beside Pip: first thing a player sees, gold when the gauge is in the PERFECT zone */
  private pullTip(c: CanvasRenderingContext2D, g: Game, dt: number): void {
    if (!g.pullTip || this.banner || this.quietTip) { this.tip.text = ''; return; }
    const tr = (k: LocaleKey): string => t(this.locale, k), p = g.state === 'WINDUP' && g.st ? windP(g.st.windTicks) : null, hot = p !== null && !g.st?.reels && p >= TUNING.perfectThreshold; // E13: the slot has no gold zone
    const title = tr(p === null ? 'coach.pull' : hot ? 'hint.releaseToThrow' : 'coach.keepHolding');
    const sub = tr(p !== null ? 'coach.releaseSub' : this.mobile ? 'coach.holdSub.mobile' : 'coach.holdSub.desktop');
    const id = p === null ? 'hold' : 'release';
    if (this.tip.text !== id) this.tip = { text: id, age: 0 }; else this.tip.age += dt;
    // above Pip's head; the power gauge takes the gap while winding up
    const b = drawTip(c, this.cam.sx(-50), this.cam.sy(p === null ? 222 : 262), title, sub, this.time, this.tip.age, hot);
    hudRects.push({ id: 'pullTip', ...b });
  }

  private coachView(g: Game): CoachView | null {
    const s = g.coach;
    // in the air a first-time hint (relic ahead, hold to stretch …) takes the line; the steps are known by then
    if (!s || (s === 'fly' && this.hintText)) return null;
    const tr = (k: LocaleKey): string => t(this.locale, k);
    const steps = [tr('coach.step.hold'), tr('coach.step.release'), tr('coach.step.catch')] as const;
    switch (s) {
      case 'hold': return { steps, active: 0, done: 0, stepsOnly: true, title: tr('hint.holdToThrow'), sub: tr(this.mobile ? 'coach.holdSub.mobile' : 'coach.holdSub.desktop') };
      case 'release': return { steps, active: 1, done: 1, stepsOnly: true, title: tr(g.st && !g.st.reels && windP(g.st.windTicks) >= TUNING.perfectThreshold ? 'hint.releaseToThrow' : 'coach.keepHolding'), sub: tr('coach.releaseSub') };
      case 'fly': return { steps, active: -1, done: 2, title: tr('coach.fly'), sub: tr('coach.flySub') };
      case 'catch': return { steps, active: 2, done: 2, title: tr('hint.tapToCatch'), sub: tr('coach.catchSub') };
    }
  }

  /** the drawn wallet trails the real one while coins fly in; spending snaps it down */
  private wallet(coins: number, dt: number): number {
    if (this.shownCoins === null || coins < this.shownCoins) this.shownCoins = coins;
    if (this.walletDelay > 0) { this.walletDelay -= dt; return Math.round(this.shownCoins); }
    this.shownCoins += (coins - this.shownCoins) * Math.min(1, dt * 6);
    if (coins - this.shownCoins < 0.5) this.shownCoins = coins;
    return Math.round(this.shownCoins);
  }

  private camTarget(g: Game, alpha: number): CamTarget {
    const st = g.st, flying = g.state === 'FLIGHT' && !!st;
    const bx = st ? g.prevX + (st.x - g.prevX) * alpha : TUNING.hand.x;
    const by = throwAltY(st, bx, st ? g.prevY + (st.y - g.prevY) * alpha : TUNING.hand.y);
    const tth = st && st.phase === 'RETURN' ? ticksToHand(st) : null;
    return cameraTarget({ flying, returning: st?.phase === 'RETURN', bx, by, maxX: st?.maxX ?? 0, ticksToHand: tth });
  }
  /** jump the camera to its target (tests and staged screenshots) */
  snapCamera(g: Game): void { this.cam.snap(this.camTarget(g, 1)); }

  /** Canyon updraft columns, gusts still blowing after they fired, and streaks off a boomerang being carried */
  private wind(c: CanvasRenderingContext2D, g: Game, bx: number, by: number, dt: number): void {
    const st = g.st;
    if (!st || (g.state !== 'FLIGHT' && g.state !== 'MISSED')) { this.gusts.length = 0; return; }
    if (st.world) {
      const ci = Math.floor(this.cam.x / TUNING.chunkLengthPx);
      for (let i = ci - 2; i <= ci + 2; i++) { const x = updraftColumnX(st.seed, i); if (x !== null) drawWindColumn(c, this.cam.sx(x), UPDRAFT_COLUMN_HALF_PX * this.cam.z, 1, this.time); }
    }
    for (const u of this.gusts) {
      u.age += dt;
      const f = 1 - u.age / GUST_AFTER_SEC;
      if (f > 0) drawWindColumn(c, this.cam.sx(u.x), OBJECTS.gustZone.radiusPx * this.cam.z, u.sign, this.time, f, 1 + f);
    }
    this.gusts = this.gusts.filter((u) => u.age < GUST_AFTER_SEC);
    if (dt > 0 && Math.abs(st.gustVy) > GUST_TRAIL_VY && this.gustTick++ % 2 === 0) this.fx.gust(bx, by, st.gustVy > 0 ? 1 : -1, st.gustVy > 0 ? WIND_UP : WIND_DOWN, 2);
  }

  /** what the route card lists and the obstacles the world shows (test hook) */
  forecast: { marks: RouteMark[]; obstacles: Obstacle[] } = { marks: [], obstacles: [] };

  /** wind arrows and obstacles along the route: the next throw's on READY, this one's afterwards */
  private route(c: CanvasRenderingContext2D, g: Game, bx: number): void {
    const st = g.st;
    this.forecast = { marks: [], obstacles: [] };
    if (this.coverShot || (st && !st.world)) return;
    const seed = st?.seed ?? g.nextSeed, throwIndex = st?.throwIndex ?? g.save.throwsTotal;
    const before = g.state === 'READY' || g.state === 'WINDUP';
    const bladeX = st && !before ? bx : 0;
    drawWindArrows(c, this.cam, seed, before, this.time);
    const half = LOGICAL_W / 2 / this.cam.z;
    const obs = obstaclesBetween(seed, throwIndex, this.cam.x - half - 200, this.cam.x + half + 200);
    this.forecast.obstacles = obs;
    drawObstacles(c, this.cam, obs, st?.flightTicks ?? 0, bladeX, this.time);
    if (g.state === 'FLIGHT' && st?.phase === 'OUT') { // the next one still off screen, 70 m ahead at most
      const next = obstaclesBetween(seed, throwIndex, bladeX, bladeX + EDGE_WARN_PX).find((o) => this.cam.sx(o.x) > LOGICAL_W + 20);
      if (next) drawEdgeWarning(c, this.cam, next, bladeX, this.time);
    }
  }

  /** before the throw: today's wind and what waits along the way, up to a bit past the best distance */
  private forecastData(g: Game): void {
    this.windView = null;
    if (g.state !== 'READY' && g.state !== 'WINDUP') return;
    const st = g.st, wind = dayWind(g.windOfDay, g.save.tailwindThrowsLeft > 0);
    const reach = Math.max(FORECAST_MIN_M, g.save.bestM * 1.2) * TUNING.pxPerM;
    const marks = pickMarks(routeAhead({ seed: st?.seed ?? g.nextSeed, throwIndex: st?.throwIndex ?? g.save.throwsTotal, relicsRetrieved: g.save.relics.length, event: st ? st.event : g.loadout().event }, 0, reach));
    if (!this.coached(g)) this.forecast.marks = marks;
    const name = t(this.locale, WIND_OF_DAY[g.windOfDay].nameKey as LocaleKey);
    this.windView = {
      title: t(this.locale, 'forecast.today', { name }),
      effect: t(this.locale, `forecast.${wind.dir}` as LocaleKey, { n: wind.pct }),
      tip: t(this.locale, marks.some((m) => m.type === 'bird' || m.type === 'branch') ? 'forecast.hold' : 'forecast.clear'),
      wind, marks,
    };
  }

  /** equipped trail (PRD §14): petals / sparkle particles, rainbow ribbon from recent positions */
  private trail(c: CanvasRenderingContext2D, g: Game, bx: number, by: number, dt: number): void {
    const kind = g.save.trails.equipped;
    const flying = g.state === 'FLIGHT' && g.st && g.st.phase !== 'WINDUP';
    if (!flying) { this.trailPts.length = 0; return; }
    if (dt > 0) { this.trailPts.push([bx, by]); if (this.trailPts.length > TRAIL_LEN) this.trailPts.shift(); }
    // E1: every blade draws a wide swoosh ribbon through the apex turn
    const st = g.st, tf = st && st.phase !== 'STALL' ? turnFactor(st.vx, st.v0) : 0;
    if (tf > 0.05 && this.trailPts.length > 2) {
      c.lineCap = 'round'; c.lineJoin = 'round';
      for (const [w, col, a] of [[26, '#ffffff', 0.22], [11, '#eaf7ff', 0.55]] as const) {
        c.strokeStyle = col; c.globalAlpha = a * tf; c.lineWidth = w * Math.max(0.6, this.cam.z);
        c.beginPath();
        this.trailPts.forEach(([x, y], i) => { const sx = this.cam.sx(x), sy = this.cam.sy(y); if (i === 0) c.moveTo(sx, sy); else c.lineTo(sx, sy); });
        c.stroke();
      }
      c.globalAlpha = 1;
    }
    // UPU 1: an evolved blade (stage 3+) leaves a gold ribbon of its own, under any equipped trail
    const total = Object.values(g.save.upgrades).reduce((a, b) => a + b, 0);
    if (total >= (EVOLUTION_AT[2] ?? Infinity) && this.trailPts.length > 2) {
      c.strokeStyle = '#ffd23f'; c.globalAlpha = 0.5; c.lineWidth = 9 * Math.max(0.6, this.cam.z); c.lineCap = 'round';
      c.beginPath();
      this.trailPts.forEach(([x, y], i) => { const sx = this.cam.sx(x), sy = this.cam.sy(y); if (i === 0) c.moveTo(sx, sy); else c.lineTo(sx, sy); });
      c.stroke(); c.globalAlpha = 1;
    }
    if (kind === 'none') return;
    if (kind === 'petals' && dt > 0 && (this.trailTick++ % 3 === 0)) this.fx.trail(bx, by, 'petal', '#ffb7d0');
    if (kind === 'sparkle' && dt > 0 && (this.trailTick++ % 2 === 0)) this.fx.trail(bx, by, 'star', '#fff3a0');
    if (kind === 'rainbow' && this.trailPts.length > 2) {
      const cols = TRAILS.rainbow.colors;
      cols.forEach((col, k) => {
        c.strokeStyle = col; c.globalAlpha = 0.75; c.lineWidth = 5 * Math.max(0.6, this.cam.z); c.lineCap = 'round';
        c.beginPath();
        this.trailPts.forEach(([x, y], i) => { const sx = this.cam.sx(x), sy = this.cam.sy(y) + (k - 2.5) * 5; if (i === 0) c.moveTo(sx, sy); else c.lineTo(sx, sy); });
        c.stroke();
      });
      c.globalAlpha = 1;
    }
  }
}


export function windP(k: number): number { const half = TUNING.windPeriodTicks / 2, m = k % TUNING.windPeriodTicks; return m <= half ? m / half : (TUNING.windPeriodTicks - m) / half; }
