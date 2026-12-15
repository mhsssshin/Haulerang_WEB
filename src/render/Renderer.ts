// Frame composition for the M1 slice: world → Pip → boomerang → ghost → HUD. Reads Game state, never writes it.
import { TUNING } from '../game/data/tuning';
import { ticksToHand } from '../game/sim/Catch';
import { t, type LocaleKey } from '../game/data/locales';
import type { LocaleId, HintId } from '../game/data/ids';
import type { Game } from '../game/Game';
import type { SimEvent } from '../game/sim/types';
import type { ProgressEvents } from '../game/meta/Progress';
import { WIND_OF_DAY } from '../game/data/windOfDay';
import { RELIC_ORDER } from '../game/data/biomes';
import { MODELS } from '../game/data/models';
import { Camera, cameraTarget } from './Camera';
import { WorldRenderer } from './WorldRenderer';
import { drawThrower, gloveOffset, type Pose } from './ThrowerRenderer';
import { drawBoomerang } from './BoomerangRenderer';
import { drawHud, drawGhost } from './Hud';
import { drawObjects } from './ObjectRenderer';
import { activeObjects } from '../game/sim/Pickup';

const HINT_KEYS: Partial<Record<HintId, LocaleKey>> = { holdToWind: 'hint.holdToThrow', releaseToThrow: 'hint.releaseToThrow', tapToCatch: 'hint.tapToCatch' };

export class Renderer {
  readonly cam = new Camera();
  readonly world = new WorldRenderer();
  locale: LocaleId = 'en';
  private angle = 0;
  private time = 0;
  private callout: { text: string; color: string; age: number } | null = null;
  private poseFlash: { pose: Pose; age: number } | null = null;
  /** last hint text drawn (test hook) */
  hintText: string | null = null;
  ghostDrawn = false;

  onEvents(ev: SimEvent[]): void {
    for (const e of ev) {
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
      if (def) this.say('relic.retrieved', '#ffd23f', { name: t(this.locale, def.nameKey as LocaleKey) });
      for (const m of p.models) this.toast = { text: t(this.locale, 'model.unlocked', { name: t(this.locale, MODELS[m].nameKey as LocaleKey) }), age: 0 };
    } else if (p.pb) this.say('hud.pb', '#ffe066');
  }
  private toast: { text: string; age: number } | null = null;

  draw(c: CanvasRenderingContext2D, g: Game, alpha: number, dtSec: number, timeScale: number, paused: boolean): void {
    this.time += dtSec;
    const st = g.st;
    const flying = g.state === 'FLIGHT' && !!st;
    const bx = st ? g.prevX + (st.x - g.prevX) * alpha : TUNING.hand.x;
    const by = st ? g.prevY + (st.y - g.prevY) * alpha : TUNING.hand.y;
    const tth = st && st.phase === 'RETURN' ? ticksToHand(st) : null;
    this.cam.update(cameraTarget({ flying, returning: st?.phase === 'RETURN', bx, by, maxX: st?.maxX ?? 0, ticksToHand: tth }), dtSec);
    this.world.draw(c, this.cam, g.save.bestM, g.save.relics.length);
    if (st && (g.state === 'FLIGHT' || g.state === 'MISSED')) drawObjects(c, this.cam, activeObjects(st, this.cam.x), this.time);

    // Pip
    let pose: Pose = 'idle';
    if (g.state === 'WINDUP') pose = 'windup';
    else if (g.state === 'CAUGHT') pose = 'catch';
    else if (g.state === 'MISSED') pose = 'miss';
    if (this.poseFlash) { this.poseFlash.age += dtSec; if (this.poseFlash.age < 0.25 && g.state === 'FLIGHT') pose = this.poseFlash.pose; }
    const pi = { pose, p: st && g.state === 'WINDUP' ? windP(st.windTicks) : 0, t: this.time };
    drawThrower(c, this.cam, pi);

    // boomerang: in flight, or resting in the glove while caught
    if (st && (g.state === 'FLIGHT' || g.state === 'MISSED')) {
      this.angle += dtSec * timeScale * (6 + 26 * st.s);
      drawBoomerang(c, this.cam.sx(bx), this.cam.sy(by), this.angle, { z: this.cam.z, s: st.s, sagPx: st.sagPx, model: g.save.models.equipped, t: this.time });
    } else {
      // resting in the glove (READY, WINDUP pull-back, CAUGHT)
      const [ox, oy] = gloveOffset(pi);
      drawBoomerang(c, this.cam.sx(TUNING.hand.x + ox + 14), this.cam.sy(TUNING.hand.y + oy + 16), -0.5 - pi.p * 0.8, { z: this.cam.z, s: 0, sagPx: 0, model: g.save.models.equipped, t: this.time });
    }

    // arrival ghost + reach band during RETURN only
    this.ghostDrawn = false;
    if (flying && st && st.phase === 'RETURN' && g.ghost && g.ghost.arrived) {
      drawGhost(c, this.cam, TUNING.hand.y, st.stats.reachPx, g.ghost.arrivalY, g.ghost.willReach);
      this.ghostDrawn = true;
    }

    if (this.callout) { this.callout.age += dtSec; if (this.callout.age > 2.2) this.callout = null; }
    if (this.toast) { this.toast.age += dtSec; if (this.toast.age > 3) this.toast = null; }
    const hk = g.hint ? HINT_KEYS[g.hint] : undefined;
    this.hintText = hk ? t(this.locale, hk) : null;
    drawHud(c, {
      distanceM: st ? Math.max(0, (flying ? st.x : st.maxX) / 10) : (g.lastResult?.distanceM ?? 0),
      bestM: g.save.bestM, bestLabel: t(this.locale, 'hud.best'), coins: g.save.coins, haulCoins: st ? st.haul.reduce((a, h) => a + h.coins, 0) : 0,
      spin: st && g.state !== 'WINDUP' ? st.s : null, streak: g.streak,
      hint: this.hintText ?? (this.toast ? this.toast.text : null), callout: this.callout,
      footer: g.state === 'READY' ? t(this.locale, 'hud.wind', { name: t(this.locale, WIND_OF_DAY[g.windOfDay].nameKey as LocaleKey) }) : null, paused: paused ? t(this.locale, 'hud.paused') : null,
    });
  }
}

function windP(k: number): number { const half = TUNING.windPeriodTicks / 2, m = k % TUNING.windPeriodTicks; return m <= half ? m / half : (TUNING.windPeriodTicks - m) / half; }
