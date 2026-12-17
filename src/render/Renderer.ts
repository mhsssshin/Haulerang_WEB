// Frame composition for the M1 slice: world → Pip → boomerang → ghost → HUD. Reads Game state, never writes it.
import { TUNING } from '../game/data/tuning';
import { ticksToHand } from '../game/sim/Catch';
import { t, type LocaleKey } from '../game/data/locales';
import { drawCatchRing, drawCoach, drawKeepBubble, drawPowerGauge, drawPressHand, type CoachView } from './Coach';
import { catchWindow } from '../game/sim/Catch';
import type { LocaleId, HintId } from '../game/data/ids';
import type { Game } from '../game/Game';
import type { SimEvent } from '../game/sim/types';
import type { ProgressEvents } from '../game/meta/Progress';
import { WIND_OF_DAY } from '../game/data/windOfDay';
import { RELIC_ORDER, biomeAtM } from '../game/data/biomes';
import { MODELS } from '../game/data/models';
import { Camera, cameraTarget, type CamTarget } from './Camera';
import { Fx } from './Fx';
import { TRAILS } from '../game/data/trails';
import { haulValue } from '../game/meta/Economy';
import { perBiomeMetres } from '../game/sim/Flight';
import { LOGICAL_W } from '../config';
import { WorldRenderer } from './WorldRenderer';
import { drawThrower, gloveOffset, type Pose } from './ThrowerRenderer';
import { drawBoomerang } from './BoomerangRenderer';
import { drawHud, drawGhost, hudRects } from './Hud';
import { drawObjects } from './ObjectRenderer';
import { activeObjects } from '../game/sim/Pickup';

const HINT_KEYS: Record<HintId, LocaleKey> = {
  holdToWind: 'hint.holdToThrow', releaseToThrow: 'hint.releaseToThrow', tapToCatch: 'hint.tapToCatch',
  holdToStretch: 'hint.holdToStretch', heavyHaul: 'hint.heavyHaul', relic: 'hint.relic', misty: 'hint.misty',
};

/** where the wallet coin sits on screen (coin stream target) */
const WALLET_XY: [number, number] = [LOGICAL_W - 120, 60];
const TRAIL_LEN = 26;

export class Renderer {
  readonly cam = new Camera();
  readonly fx = new Fx();
  /** big ribbon banner (relic retrieved) */
  private banner: { text: string; age: number } | null = null;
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
  private callout: { text: string; color: string; age: number } | null = null;
  private poseFlash: { pose: Pose; age: number } | null = null;
  /** last hint text drawn (test hook) */
  hintText: string | null = null;
  ghostDrawn = false;
  /** test-only (store covers, T19): fixed camera, forced pose, no HUD/ghost. Never set by the game. */
  coverShot: { cam?: CamTarget; pose?: Pose; noHud?: boolean } | null = null;
  /** a DOM modal (Summary, Workshop, Orders, Basket, Pause, Settings) is open: the canvas HUD is not drawn, so its
   *  wallet/haul numbers never show through or beside the card (set by main each frame) */
  modalOpen = false;
  private readyFrames = 0;

  onEvents(ev: SimEvent[], g?: Game): void {
    const st = g?.st;
    for (const e of ev) {
      if (st && e.type === 'snag') this.fx.snagPop(st.x, st.y, e.kind === 'whirlFeather' || e.kind === 'updraftRing' ? '#9fe3ff' : '#ffe066');
      if (st && e.type === 'hazard') this.fx.hazardPuff(st.x, st.y);
      if (st && e.type === 'caught') {
        const hx = this.cam.sx(TUNING.hand.x), hy = this.cam.sy(TUNING.hand.y);
        if (e.quality === 'perfect') this.fx.ring(hx, hy, '#ffd23f'); else this.fx.ring(hx, hy, '#ffffff');
        const coins = st.haul.reduce((a, h) => a + h.coins, 0) + Math.round(st.maxX / 100);
        this.fx.coinStream(hx, hy, WALLET_XY[0], WALLET_XY[1], Math.max(4, Math.min(40, coins)));
        this.walletDelay = 0.55;
      }
      if (st && e.type === 'missed') { const n = st.haul.reduce((a, h) => a + h.coins, 0); if (n > 0) this.fx.scatter(st.x, Math.max(10, st.y), n); }
      if (e.type === 'hazard') this.cam.shake = Math.max(this.cam.shake, 3);
      else if (e.type === 'throw') { this.poseFlash = { pose: 'throw', age: 0 }; if (e.perfect) this.say('throw.perfect', '#ffd23f'); }
      else if (e.type === 'caught') {
        this.say(e.clutch ? 'catch.clutch' : e.quality === 'perfect' ? 'catch.perfect' : 'catch.good', e.quality === 'perfect' ? '#ffd23f' : '#ffffff');
        this.cam.shake = e.quality === 'perfect' ? 8 : 4;
      } else if (e.type === 'whiff') { this.say('catch.whiff', '#ffb3a7'); this.poseFlash = { pose: 'whiff', age: 0 }; }
      else if (e.type === 'relicSnag') this.say('hud.relicCarried', '#ffd23f');
      else if (e.type === 'missed') this.say(`miss.${e.reason}` as LocaleKey, '#ff7a6b');
    }
  }
  private say(key: LocaleKey, color: string, vars?: Record<string, string>): void { this.callout = { text: t(this.locale, key, vars), color, age: 0 }; }

  onProgress(p: ProgressEvents): void {
    if (p.relic) {
      const def = RELIC_ORDER.find((r) => r.id === p.relic);
      if (def) this.banner = { text: t(this.locale, 'relic.retrieved', { name: t(this.locale, def.nameKey as LocaleKey) }), age: 0 };
      for (const m of p.models) this.toast = { text: t(this.locale, 'model.unlocked', { name: t(this.locale, MODELS[m].nameKey as LocaleKey) }), age: 0 };
    } else if (p.pb) this.say('hud.pb', '#ffe066');
  }
  private toast: { text: string; age: number } | null = null;

  draw(c: CanvasRenderingContext2D, g: Game, alpha: number, dtSec: number, timeScale: number, _paused: boolean): void {
    this.time += dtSec;
    const st = g.st;
    const flying = g.state === 'FLIGHT' && !!st;
    const bx = st ? g.prevX + (st.x - g.prevX) * alpha : TUNING.hand.x;
    const by = st ? g.prevY + (st.y - g.prevY) * alpha : TUNING.hand.y;
    if (this.coverShot?.cam) this.cam.snap(this.coverShot.cam); else this.cam.update(this.camTarget(g, alpha), dtSec);
    this.world.labels = !this.coverShot?.noHud;
    // idle on READY: prepare the biomes this player can reach, one every 8th frame, so flights never stall on a bake
    if (g.state === 'READY' && this.readyFrames++ % 8 === 7) this.world.warm(c, biomeAtM(g.save.bestM).id + 1);
    this.world.draw(c, this.cam, g.save.bestM, g.save.relics.length, this.time);
    if (st && (g.state === 'FLIGHT' || g.state === 'MISSED')) drawObjects(c, this.cam, activeObjects(st, this.cam.x), this.time);
    this.trail(c, g, bx, by, dtSec);

    // Pip
    let pose: Pose = 'idle';
    if (g.state === 'WINDUP') pose = 'windup';
    else if (g.state === 'CAUGHT') pose = 'catch';
    else if (g.state === 'MISSED') pose = 'miss';
    if (this.poseFlash) { this.poseFlash.age += dtSec; if (this.poseFlash.age < 0.25 && g.state === 'FLIGHT') pose = this.poseFlash.pose; }
    if (this.coverShot?.pose) pose = this.coverShot.pose;
    const pi = { pose, p: st && g.state === 'WINDUP' ? windP(st.windTicks) : 0, t: this.time };
    drawThrower(c, this.cam, pi);

    // boomerang: in flight, or resting in the glove while caught
    if (st && (g.state === 'FLIGHT' || g.state === 'MISSED')) {
      this.angle += dtSec * timeScale * (6 + 26 * st.s);
      drawBoomerang(c, this.cam.sx(bx), this.cam.sy(by), this.angle, { z: this.cam.z, s: st.s, sagPx: st.sagPx, model: g.save.models.equipped, t: this.time, haul: st.haul.map((h) => h.kind) });
      if (st.phase === 'STALL' && (this.trailTick++ % 4 === 0)) this.fx.sputter(bx, by);
    } else {
      // resting in the glove (READY, WINDUP pull-back, CAUGHT)
      const [ox, oy] = gloveOffset(pi);
      const caughtHaul = g.state === 'CAUGHT' && st ? st.haul.map((h) => h.kind) : [];
      drawBoomerang(c, this.cam.sx(TUNING.hand.x + ox + 14 - 30 * pi.p), this.cam.sy(TUNING.hand.y + oy + 16 - 10 * pi.p), -0.5 - pi.p * 0.8, { z: this.cam.z, s: 0, sagPx: 0, model: g.save.models.equipped, t: this.time, haul: caughtHaul });
    }

    // arrival ghost + reach band during RETURN only
    this.ghostDrawn = false;
    if (flying && st && st.phase === 'RETURN' && g.ghost && g.ghost.arrived && !this.coverShot?.noHud) {
      drawGhost(c, this.cam, TUNING.hand.y, st.stats.reachPx, g.ghost.arrivalY, g.ghost.willReach);
      this.ghostDrawn = true;
    }

    if (!this.modalOpen && !this.coverShot) {
      const hx = this.cam.sx(TUNING.hand.x), hy = this.cam.sy(TUNING.hand.y);
      if (g.state === 'WINDUP') drawPowerGauge(c, this.cam.sx(-70), this.cam.sy(250), pi.p);
      if (g.coach === 'hold') drawPressHand(c, hx + 120, hy + 70, this.time);
      if (g.coach === 'catch' && st) { const tt = ticksToHand(st); drawCatchRing(c, hx, hy, tt, tt <= catchWindow(st).goodTicks); }
    }

    this.fx.update(dtSec);
    this.fx.draw(c, (x) => this.cam.sx(x), (y) => this.cam.sy(y), this.cam.z);
    if (this.banner) { this.banner.age += dtSec; if (this.banner.age > 2.6) this.banner = null; }
    if (this.callout) { this.callout.age += dtSec; if (this.callout.age > 2.2) this.callout = null; }
    if (this.toast) { this.toast.age += dtSec; if (this.toast.age > 3) this.toast = null; }
    if (this.coverShot?.noHud) return;
    if (this.modalOpen) { hudRects.length = 0; this.hintText = null; return; }
    const hk = g.hint ? HINT_KEYS[g.hint] : undefined;
    this.hintText = hk ? t(this.locale, hk) : null;
    const coach = this.coachView(g);
    drawHud(c, {
      distanceM: st ? Math.max(0, (flying ? st.x : st.maxX) / 10) : (g.lastResult?.distanceM ?? 0),
      bestM: g.save.bestM, bestLabel: t(this.locale, 'hud.best'), coins: this.wallet(g.save.coins, dtSec),
      haulCoins: st && (g.state === 'FLIGHT' || g.state === 'WINDUP') ? haulValue(perBiomeMetres(st.maxX), st.haul.reduce((a, h) => a + h.coins, 0), g.save.relics.length, g.streak, g.windOfDay) : 0,
      spin: st && g.state !== 'WINDUP' ? st.s : null, streak: g.streak,
      hint: coach ? null : this.hintText ?? (this.toast ? this.toast.text : null), callout: this.callout,
      banner: this.banner,
      footer: g.state === 'READY' ? t(this.locale, 'hud.wind', { name: t(this.locale, WIND_OF_DAY[g.windOfDay].nameKey as LocaleKey) }) : null, paused: null, // the PAUSED overlay is DOM (ui/Pause.ts)
    });
    if (coach) { const b = drawCoach(c, coach, this.time); hudRects.push({ id: 'coach', ...b }); }
    if (g.coach && flying && st && st.haul.length > 0) drawKeepBubble(c, t(this.locale, 'coach.keep'), this.time);
  }

  private coachView(g: Game): CoachView | null {
    const s = g.coach;
    // in the air a first-time hint (relic ahead, hold to stretch …) takes the line; the steps are known by then
    if (!s || (s === 'fly' && this.hintText)) return null;
    const tr = (k: LocaleKey): string => t(this.locale, k);
    const steps = [tr('coach.step.hold'), tr('coach.step.release'), tr('coach.step.catch')] as const;
    switch (s) {
      case 'hold': return { steps, active: 0, done: 0, title: tr('hint.holdToThrow'), sub: tr(this.mobile ? 'coach.holdSub.mobile' : 'coach.holdSub.desktop') };
      case 'release': return { steps, active: 1, done: 1, title: tr(g.st && windP(g.st.windTicks) >= TUNING.perfectThreshold ? 'hint.releaseToThrow' : 'coach.keepHolding'), sub: tr('coach.releaseSub') };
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
    const by = st ? g.prevY + (st.y - g.prevY) * alpha : TUNING.hand.y;
    const tth = st && st.phase === 'RETURN' ? ticksToHand(st) : null;
    return cameraTarget({ flying, returning: st?.phase === 'RETURN', bx, by, maxX: st?.maxX ?? 0, ticksToHand: tth });
  }
  /** jump the camera to its target (tests and staged screenshots) */
  snapCamera(g: Game): void { this.cam.snap(this.camTarget(g, 1)); }

  /** equipped trail (PRD §14): petals / sparkle particles, rainbow ribbon from recent positions */
  private trail(c: CanvasRenderingContext2D, g: Game, bx: number, by: number, dt: number): void {
    const kind = g.save.trails.equipped;
    const flying = g.state === 'FLIGHT' && g.st && g.st.phase !== 'WINDUP';
    if (!flying || kind === 'none') { this.trailPts.length = 0; return; }
    if (dt > 0) { this.trailPts.push([bx, by]); if (this.trailPts.length > TRAIL_LEN) this.trailPts.shift(); }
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
