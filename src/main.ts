// Boot (ARCHITECTURE §1): loadingStart → SDK.init → Save.load (read before write) → Engine.start → loadingStop.
// The title is the live READY screen: one press-and-release throws (PRD §11).
import { CodexPanel } from './ui/Codex';
import { CODEX, CODEX_MIN_THROWS } from './game/data/codex';
import { FIXED_DT, LOGICAL_W, LOGICAL_H } from './config';
import { CrazyGamesAdapter, browserHost, type HappyReason } from './sdk/CrazyGamesAdapter';
import { SaveManager, pickBackend } from './core/SaveManager';
import { resolveDayKey } from './core/dayKey';
import { hash32 } from './core/rng';
import { Engine, type TickScale } from './core/Engine';
import { Stage } from './core/Stage';
import { InputManager, type TickInput, type UiAction } from './core/InputManager';
import { Game } from './game/Game';
import { pickLocale } from './game/data/locales';
import { windOfDayFor, WIND_OF_DAY } from './game/data/windOfDay';
import { TUNING } from './game/data/tuning';
import { onQueueFront, onQueueNext } from './render/ItemQueueHud';
import { Renderer, windP } from './render/Renderer';
import { AudioManager } from './core/AudioManager';
import { Sfx } from './audio/Sfx';
import { MuteButton } from './ui/MuteButton';
import { Panels } from './ui/Panels';
import { Workshop } from './ui/Workshop';
import { BuyCues } from './game/meta/BuyCue';
import { affordablePerk, buyPerk, costMul } from './game/meta/Progression';
import { celebrate } from './ui/BuyCueFx';
import { quipFor, type QuipFamily } from './game/data/quips';
import { Pause } from './ui/Pause';
import { AdUi } from './ui/AdUi';
import { OrdersPanel } from './ui/Orders';
import { WindBadge } from './ui/WindBadge';
import { DailyBasket } from './ui/DailyBasket';
import { visitDay, basketClaimable, claimBasketGift, dayNumber } from './game/meta/Daily';
import { basketCoins } from './game/meta/Economy';
import { offlineVisit, claimOffline } from './game/meta/Offline';
import { newSessionRewards, setSessionHidden, sessionElapsedMs, claimSessionRewards, nextSessionReward, sessionCoins } from './game/meta/Session';
import { summaryHook } from './game/meta/Goals';
import { bindQuickRetry } from './ui/QuickRetry';
import { ensureOrdersDay, rerollOrders, progressOf } from './game/meta/Orders';
import { TRAILS } from './game/data/trails';
import type { LocaleKey } from './game/data/locales';
import { AdFlow } from './sdk/AdFlow';
import { newAdSession, summaryOffer, midgameAllowed, onRunEnd, onOfferShown, onFetchAdPaid, fetchAdCooldownSec, type SummaryOffer } from './game/meta/AdRules';
import { affordable, cheapestNext, fetchPrice, fetchAdReward } from './game/meta/Economy';
import type { OfferView } from './ui/Panels';
import { TAILWIND_MAX_THROWS } from './game/data/ids';
import { Settings, type SettingKey } from './ui/Settings';
import { buyUpgrade, equipModel, buyModel, canBuyModel, equipTrail, buyTailwind, buyItem, equipItem, buySwap } from './game/meta/Shop';
import { BoomerangShop } from './ui/BoomerangShop';
import { LaunchPad } from './ui/LaunchPad';
import type { RankingUi } from './ui/Leaderboard';
import type { RankingCard } from './ui/RankingCard';
import type { Leaderboard } from './leaderboard';
import { domEl, domButton } from './ui/dom';
import type { UpgradeId } from './game/data/ids';
import type { AppState } from './game/Game';
import { t } from './game/data/locales';
import { biomeAtM } from './game/data/biomes';
import { decodeArt, installArt, type ArtSet } from './render/Art';
import { ART_LITE } from './render/artLite';
import { loadKorean, loadLatin } from './core/fonts';
import { finishBoot } from './ui/BootScreen';
import { installHooks } from './testing/hooks';


async function boot(): Promise<void> {
  const host = browserHost();
  const test = host.query.get('test') === '1';
  const manual = test && host.query.get('manual') === '1';
  const sdk = new CrazyGamesAdapter(host);
  sdk.loadingStart();
  const lite = decodeArt(ART_LITE); // decodes while the SDK starts
  // A3: the Latin font no longer holds the first frame: the boot screen still covers the game for its fill + fade
  // (420 ms, ui/BootScreen) and canvas text is drawn every frame, so it is picked up when it lands (~0.1 s at 4× CPU)
  void loadLatin();
  await sdk.init();
  installArt(await lite); // half-size art from the entry chunk: the first frame is complete at once
  const { kind, backend, firstRead } = pickBackend(sdk.env, sdk.storage(), host.localStorage);
  const save = new SaveManager(backend, kind, { setTimeout: (fn, ms) => window.setTimeout(fn, ms), clearTimeout: (h) => window.clearTimeout(h as number) });
  const data = save.load(firstRead);
  // relics already retrieved: their happytime is spent, and completion is re-reported (AGENTS §6)
  sdk.restoreHappy(data.relics.map((_, i) => `relic${i + 1}` as HappyReason));
  if (data.relics.length > 0) sdk.restoreCompletion(Math.min(5, data.relics.length) * 20);
  const day = resolveDayKey(Date.now(), host.query.get('day'), test);
  // daily systems (T16, PRD §10): the login strip and today's orders, keyed to the UTC day only
  visitDay(data.daily, day);
  // offlineProgress: what the orchard grew since the last visit, before anything stamps a new one
  offlineVisit(data, Date.now());
  ensureOrdersDay(data.orders, day, progressOf(data));
  save.save();
  // run seed: fixed with ?seed= in tests, otherwise from the boot time (the sim itself never reads a clock)
  const seedQ = Number(host.query.get('seed'));
  const runSeed = test && Number.isFinite(seedQ) && host.query.get('seed') !== null ? seedQ >>> 0 : hash32(Date.now() % 2147483647, Math.floor(performance.now()));

  const canvas = document.getElementById('stage');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('#stage missing');
  const stage = new Stage(canvas, document.getElementById('ui'), window);
  const input = new InputManager();
  input.attach({ win: window, playArea: canvas });
  const renderer = new Renderer();
  renderer.locale = pickLocale(sdk.locale, data.settings.locale);
  document.documentElement.lang = renderer.locale;
  renderer.mobile = sdk.deviceType !== 'desktop';
  // Korean: like the Latin font (A3) it no longer holds the first frame — the boot screen covers the game for its fill +
  // fade (420 ms) and canvas/DOM text picks the face up when it lands (it was a 250 ms wait on the cold-load path, E25)
  if (renderer.locale === 'ko') void loadKorean();
  // offscreen caches are rebuilt after context loss, resize and a return to the tab (AGENTS §5)
  stage.onContextRestored = () => renderer.world.invalidate();
  stage.onResize = () => { renderer.world.invalidate(); measurePipSoon(); };
  let measurePipSoon = (): void => undefined; // E19: set once the buttons exist

  // audio (T10): mute sources {sdk, user, ad}; the SDK setting always wins (AGENTS §6)
  const audio = new AudioManager<AudioContext>(() => {
    const W = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
    const C = W.AudioContext ?? W.webkitAudioContext;
    return C ? new C() : null;
  });
  let sfx: Sfx | null = null;
  audio.onContext = (ctx) => { sfx = new Sfx(ctx); };
  const uiRoot = document.getElementById('ui');
  // mobile layout from the SDK device type, never from touch support (AGENTS §6)
  if (uiRoot && sdk.deviceType !== 'desktop') uiRoot.classList.add('hr-mobile');
  const muteBtn = uiRoot ? new MuteButton(uiRoot, { mute: t(renderer.locale, 'ui.mute'), unmute: t(renderer.locale, 'ui.unmute') }, () => toggleMute()) : null;
  audio.onMuteChange = (m) => { sfx?.setMuted(m); muteBtn?.show(m); };
  audio.setSource('sdk', sdk.muteAudio);
  audio.setSource('user', data.settings.muted);
  muteBtn?.show(audio.muted);
  sdk.onSettingsChange((s) => audio.setSource('sdk', s.muteAudio));
  audio.attach(window);
  const toggleMute = (): void => { data.settings.muted = !data.settings.muted; audio.setSource('user', data.settings.muted); save.save(); };
  // IMPROVEMENTS E19: the reaction cut-in keeps clear of the round pause / sound buttons — their box in logical px,
  // measured from the DOM (mobile CSS makes them much bigger on the 16:9 canvas), and whether the viewport is portrait
  const measurePip = (): void => {
    renderer.portrait = window.innerWidth < window.innerHeight;
    const cv = canvas.getBoundingClientRect();
    if (cv.width <= 0 || cv.height <= 0) return;
    let box: { x: number; y: number; w: number; h: number } | null = null;
    for (const id of ['pauseBtn', 'muteBtn']) {
      const r = document.getElementById(id)?.getBoundingClientRect();
      if (!r || r.width <= 0) continue;
      const x = ((r.left - cv.left) / cv.width) * LOGICAL_W, y = ((r.top - cv.top) / cv.height) * LOGICAL_H;
      const b = { x, y, w: (r.width / cv.width) * LOGICAL_W, h: (r.height / cv.height) * LOGICAL_H };
      box = box ? { x: Math.min(box.x, b.x), y: Math.min(box.y, b.y), w: Math.max(box.x + box.w, b.x + b.w) - Math.min(box.x, b.x), h: Math.max(box.y + box.h, b.y + b.h) - Math.min(box.y, b.y) } : b;
    }
    renderer.pipButtons = box;
  };
  measurePipSoon = (): void => { requestAnimationFrame(measurePip); };
  measurePipSoon(); setTimeout(measurePip, 600);

  const tickLog: TickInput[] = [];
  const actions: UiAction[] = [];
  // frame timing for the QA hooks; the sample ring (fixed size, no allocation per frame) gives the soak's p95
  const perf = { frames: 0, renderMs: 0, maxRenderMs: 0, samples: new Float32Array(8192) };
  let paused = false;
  // full-size art: fetched behind the first frame, swapped in only between flights (the swap re-bakes the backdrops)
  // A3: the half-size biomes 3–6 (deepArt) also arrive behind the first frame; the full set, once in, wins over them
  let fullArt: ArtSet | null = null, deepArt: ArtSet | null = null, artSettled = false, fullIn = false;
  const swapArt = (): void => {
    if ((!fullArt && !deepArt) || game.state === 'WINDUP' || game.state === 'FLIGHT') return;
    if (fullArt) { installArt(fullArt); fullArt = null; artSettled = true; fullIn = true; } else if (deepArt && !fullIn) installArt(deepArt);
    deepArt = null;
    renderer.world.invalidate();
  };
  /** hit-stop left, in rendered frame seconds (frame time, so ?manual=1 stepping sees it too) */
  let hitStopLeft = 0;
  /** E3: real seconds of the PERFECT-catch slow-mo left (render 0.6×, after the hit-stop) */
  let catchSlowLeft = 0;
  const CATCH_SLOW_SEC = 0.4;
  /** relic slow-mo left (real seconds): render 0.3× for 0.8 s (BALANCE Tuning.slowMo) */
  let relicSlowLeft = 0;
  /** E11: this throw's codex toast, carried on by an orders / wind-goal toast of the same throw (one toast at a time) */
  let codexNote: { text: string; throwN: number } | null = null;
  /** UPU 2: the goal note of this throw, carried on the same way so a later toast cannot hide it (and it cannot hide one) */
  let questNote: { text: string; throwN: number } | null = null;
  /** the level-up of this throw, carried on like the goal note */
  let levelNote: { text: string; throwN: number } | null = null;
  const withCodex = (text: string): string => [text, ...[levelNote, questNote, codexNote].flatMap((n) => (n && n.throwN === game.save.throwsTotal ? [n.text] : []))].join(' · ');
  const game = new Game(data, runSeed, {
    onSaveDirty: () => { data.lastVisitMs = Date.now(); save.save(); }, // offlineProgress: still here
    onProgress: (p) => {
      // first retrieval of relic 1–5 only (AGENTS §6): happytime + completion; saved immediately
      if (p.relic) sfx?.fanfare();
      if (p.relic && p.relicIndex) { relicSlowLeft = TUNING.slowMo.relicRealSec; sdk.happytime(`relic${p.relicIndex}`); if (p.completionPct) sdk.reportCompletion(p.completionPct); save.flush(); }
      renderer.onProgress(p);
    },
    onStateChange: (s) => onState(s),
    onLevelUp: (gain) => { // gems are in the save already
      const text = t(renderer.locale, 'growth.levelUp', { n: game.save.growth.level, g: gain.gems });
      adUi?.toast(withCodex(text)); levelNote = { text, throwN: game.save.throwsTotal }; save.flush();
    },
    onCarry: (items) => { // E25: fired after the throw's other toasts, so it keeps the codex text
      const saved = t(renderer.locale, 'item.saved', { items: items.map((i) => t(renderer.locale, `pad.${i}` as LocaleKey)).join(', ') });
      adUi?.toast(withCodex(saved)); save.flush();
    },
    onWindGoal: (coins) => { adUi?.toast(withCodex(t(renderer.locale, 'windGoal.toast', { n: coins }))); save.flush(); },
    onEventBonus: (coins) => { adUi?.toast(withCodex(t(renderer.locale, 'event.paid', { n: coins }))); save.flush(); }, // E28
    onQuest: (coins) => { // UPU 2: saved at once, paid once; fired before the other toasts of the throw
      const text = t(renderer.locale, 'quest.paid', { n: coins });
      adUi?.toast(withCodex(text)); questNote = { text, throwN: game.save.throwsTotal }; save.flush();
    },
    onCodex: (f) => { // E11: one toast for the throw's first finds
      const names = f.found.map((id) => t(renderer.locale, (CODEX.find((e) => e.id === id)?.nameKey ?? 'codex.mystery') as LocaleKey)).join(', ');
      codexNote = { text: t(renderer.locale, 'codex.toast', { names, n: f.coins }), throwN: game.save.throwsTotal };
      adUi?.toast(codexNote.text); save.flush();
    },
    onOrders: (paid) => {
      // one toast for everything this throw finished; trails unlock in the Workshop at once
      const lines = paid.map((p) => (p.trail ? t(renderer.locale, 'orders.toastTrail', { name: t(renderer.locale, TRAILS[p.trail].nameKey as LocaleKey) }) : t(renderer.locale, 'orders.toastCoins', { n: p.coins })));
      adUi?.toast(withCodex(lines.join(' · ')));
      panels?.setOrdersDone(game.save.orders.active.filter((a) => a.done).length);
      save.flush();
    },
    onEvents: (ev, g) => {
      renderer.onEvents(ev, g);
      sfx?.onEvents(ev);
      const caught = ev.find((e) => e.type === 'caught');
      if (caught) { hitStopLeft = 4 * FIXED_DT; if (caught.type === 'caught' && caught.quality === 'perfect') catchSlowLeft = CATCH_SLOW_SEC; } // hit-stop 4 ticks (render); E3: + a short slow-mo fanfare
      else if (ev.some((e) => e.type === 'throw' && e.perfect)) hitStopLeft = 3 * FIXED_DT; // E3: the PERFECT launch lands with a beat
      else if (ev.some((e) => e.type === 'wall' && e.broke)) hitStopLeft = 5 * FIXED_DT; // E8: the smash freezes for a beat
      else if (ev.some((e) => e.type === 'gust' && e.sign > 0)) hitStopLeft = 3 * FIXED_DT; // E2: a beat before the updraft launches it
      else if (ev.some((e) => e.type === 'itemUse')) hitStopLeft = 2 * FIXED_DT; // E7: a beat as the item fires
    },
  }, windOfDayFor(day), day);
  // E7: a press on the item queue's front slot fires it (touch / mouse), and never counts as the catch
  input.useHit = (e) => {
    if (game.state !== 'FLIGHT' || !game.st || game.st.queue.length === 0) return false;
    const r = canvas.getBoundingClientRect();
    return r.width > 0 && onQueueFront(((e.clientX - r.left) / r.width) * LOGICAL_W, ((e.clientY - r.top) / r.height) * LOGICAL_H);
  };
  // E7 ⑤: with Swap unlocked, a press on the queue's next slot trades it with the front one
  input.swapHit = (e) => {
    if (game.state !== 'FLIGHT' || !game.st || !game.st.canSwap || game.st.queue.length < 2) return false;
    const r = canvas.getBoundingClientRect();
    return r.width > 0 && onQueueNext(((e.clientX - r.left) / r.width) * LOGICAL_W, ((e.clientY - r.top) / r.height) * LOGICAL_H);
  };
  const engine = new Engine(
    { raf: (cb) => window.requestAnimationFrame(cb), cancel: (h) => window.cancelAnimationFrame(h as number) },
    {
      tick: (_i, boundary) => {
        const inp = input.queue.drainForTick(boundary);
        game.step(inp);
        if (test) { tickLog.push(inp); if (tickLog.length > 600) tickLog.shift(); }
      },
      render: (alpha, dt) => {
        if (stage.contextLost) return;
        const t0 = performance.now();
        if (fullArt || deepArt) swapArt();
        sessionTick(); // B3
        // render tick scale: hit-stop 0, catch cam 0.6, else 1 (sim results never depend on it — T05 tests)
        let scale: TickScale = game.catchCamActive() ? (TUNING.catchCamScale as TickScale) : 1;
        if (catchSlowLeft > 0) { scale = 0.6; catchSlowLeft -= dt; }
        if (relicSlowLeft > 0) { scale = TUNING.slowMo.relicScale as TickScale; relicSlowLeft -= dt; }
        if (hitStopLeft > 0) { scale = 0; hitStopLeft -= dt; }
        engine.renderTickScale = scale;
        renderer.modalOpen = !!uiRoot?.querySelector('.hr-panel, .hr-ws');
        renderer.quietTip = !!windBadge?.isOpen;
        renderer.draw(stage.begin('#000'), game, alpha, dt, scale, paused);
        windBadge?.update(game.state === 'READY' && !renderer.modalOpen && overlay === null ? renderer.windView : null, t(renderer.locale, 'hud.wind', { name: t(renderer.locale, WIND_OF_DAY[game.windOfDay].nameKey as LocaleKey) }));
        ordersPanel?.update();
        for (const q of renderer.takeCues()) sfx?.cue(q); // E5: space entry / re-entry
        if (sfx) {
          const st = game.st, flying = game.state === 'FLIGHT' && st && st.phase !== 'WINDUP';
          const winding = game.state === 'WINDUP' && st;
          sfx.frame(winding ? windP(st.windTicks) : null, flying && st ? st.s : null, flying && st ? Math.min(1, Math.hypot(st.vx, st.vy) / 1800) : 0, biomeAtM(Math.max(0, renderer.cam.x) / 10).id);
        }
        const ms = performance.now() - t0;
        perf.samples[perf.frames % perf.samples.length] = ms;
        perf.frames++; perf.renderMs += ms; if (ms > perf.maxRenderMs) perf.maxRenderMs = ms;
      },
    },
  );
  // gameplayStart on READY/FLIGHT (+ resume), gameplayStop on RUN_SUMMARY / WORKSHOP / PAUSED (AGENTS §6)
  const inMenu = (s: AppState): boolean => s === 'RUN_SUMMARY' || s === 'WORKSHOP';
  /** READY overlays (T16): the orders panel and the daily basket stop gameplay like a menu */
  let overlay: 'orders' | 'basket' | 'boomerangs' | 'ranking' | 'codex' | null = null;
  /** gameplay is live (AGENTS §6: gameplayStart/Stop only on these changes) */
  const live = (s: AppState): boolean => !paused && !inMenu(s) && overlay === null;
  let ordersOpen: () => void = () => undefined, boomOpen: () => void = () => undefined, rankOpen: (postBest?: boolean) => void = () => undefined, codexOpen: () => void = () => undefined;
  // optional online ranking (ADR 0004), a lazy chunk loaded after boot (below); requests only on CrazyGames proper
  let ranking: RankingUi | null = null, leaderboard: Leaderboard | null = null, rankCard: RankingCard | null = null;
  /** UPU 2: Skip puts the goal bar away until the next visit */
  let questSkipped = false;
  const cues = new BuyCues(data); // item 1: which cards just became affordable
  let bought = 0; // this visit's purchases: Pip's lines take turns
  const cheer = (family: QuipFamily, cardId: string): void => { if (uiRoot) celebrate(uiRoot, cardId, t(renderer.locale, quipFor(family, bought++))); };
  const panels = uiRoot ? new Panels(uiRoot, renderer.locale, {
    fresh: () => cues.fresh(),
    costMul: () => costMul(data),
    questHidden: () => questSkipped,
    skipQuest: () => { questSkipped = true; },
    openRanking: () => rankOpen(),
    openCodex: () => codexOpen(),
    claimOffline: () => {
      if (overlay !== null || game.state !== 'READY') return;
      const got = claimOffline(game.save);
      if (!got) return;
      save.flush();
      adUi?.toast(t(renderer.locale, 'offline.claimed', { n: got }));
      readyButtons(true);
    },
    startDaily: () => {
      // C3: one try a day on the day's shared seeds; the run so far ends like opening the Workshop
      if (overlay !== null || !game.startDailyRun()) return;
      save.flush();
      adUi?.toast(t(renderer.locale, 'daily.on'));
      readyButtons(game.state === 'READY' && overlay === null);
    },
    summaryExtra: (s) => ranking?.summaryStrip(s) ?? null,
    sessionNote: () => summaryPaid ?? sessionCountdown(),
    hook: (s) => summaryHook(s, game.save),
    mobile: () => renderer.mobile,
    throwAgain: () => game.throwAgain(),
    openWorkshop: (focus) => { wsFocus = focus ?? null; game.openWorkshop(); },
    offer: (choice) => takeOffer(choice),
    openOrders: () => ordersOpen(),
    openBoomerangs: () => boomOpen(),
  }) : null;

  // ── ads (T14, PRD §12): one rewarded offer per summary, midgame only on summary enter, spinner + frozen sim ──
  const adUi = uiRoot ? new AdUi(uiRoot) : null;
  const windBadge = uiRoot ? new WindBadge(uiRoot) : null;
  const adFlow = new AdFlow(sdk, audio, {
    busy: (on) => {
      adUi?.setBusy(on);
      input.enabled = !on;
      if (on) input.queue.releaseAll(performance.now());
      engine.setPaused(on || paused);
      sdk.setPlaying(!on && live(game.state));
      if (!on && overlay) input.enabled = false;  // an overlay still owns the input after its ad
    },
    toast: (k) => adUi?.toast(t(renderer.locale, k)),
  });
  const adSession = newAdSession(performance.now(), data.runsTotal === 0);
  let currentOffer: SummaryOffer = null;

  // ── B3 session milestones: paid by themselves on READY or on entering the summary, told in place (no toast, no tap) ──
  const SESSION_PAID_MS = 6000;
  const sessionRewards = newSessionRewards();
  setSessionHidden(sessionRewards, document.visibilityState === 'hidden', performance.now());
  let sessionPaid: { text: string; atMs: number } | null = null;
  /** what the summary on screen paid, kept for its redraws */
  let summaryPaid: string | null = null;
  const sessionElapsed = (): number => sessionElapsedMs(sessionRewards, adSession.startMs, performance.now());
  /** pays what is due; returns the line that says so */
  function paySession(): string | null {
    const got = claimSessionRewards(sessionRewards, game.save, sessionElapsed());
    const last = got[got.length - 1];
    if (!last) return null;
    save.flush();
    const text = t(renderer.locale, 'session.paid', { m: last.min, n: got.reduce((a, g) => a + g.coins, 0) });
    sessionPaid = { text, atMs: performance.now() };
    return text;
  }
  /** `reward`: the READY chip also says what the milestone pays (the summary's title bar has no room for it) */
  function sessionCountdown(reward = false): string | null {
    const next = nextSessionReward(sessionRewards, sessionElapsed());
    if (!next) return null;
    const clock = `${Math.floor(next.leftSec / 60)}:${`${next.leftSec % 60}`.padStart(2, '0')}`;
    return t(renderer.locale, reward ? 'session.chip' : 'session.next', { m: next.min, t: clock, n: sessionCoins(game.save) });
  }
  /** every frame: pay on READY, and keep the HUD chip's line current */
  function sessionTick(): void {
    if (game.state !== 'READY') { renderer.sessionChip = null; return; }
    if (overlay === null && !adFlow.busy) paySession();
    if (sessionPaid && performance.now() - sessionPaid.atMs < SESSION_PAID_MS) { renderer.sessionChip = { text: sessionPaid.text, done: true }; return; }
    const line = sessionCountdown(true);
    renderer.sessionChip = line ? { text: line, done: false } : { text: t(renderer.locale, 'session.done'), done: true };
  }
  const offerView = (o: SummaryOffer): OfferView | null => {
    const s = game.summary;
    if (!s || !o) return null;
    if (o === 'fetch') {
      const price = fetchPrice(s.dropped);
      return { kind: 'fetch', dropped: s.dropped, adReward: fetchAdReward(s.dropped), price, canPay: game.save.coins >= price, adsOff: adFlow.unavailable,
        cooldownEndMs: performance.now() + fetchAdCooldownSec(adSession, performance.now()) * 1000 };
    }
    return { kind: 'doubleRun', runBank: s.runBank, adsOff: adFlow.unavailable };
  };
  /** summary reward paid (Fetch / Double Run): wallet, run total, best run, toast; the offer row goes away */
  const payOffer = (coins: number, toastKey: 'offer.fetched' | 'offer.doubled'): void => {
    const s = game.summary;
    game.save.coins += coins;
    if (s) { s.runBank += coins; game.save.stats.bestRunBank = Math.max(game.save.stats.bestRunBank, s.runBank); }
    save.flush();
    adUi?.toast(t(renderer.locale, toastKey, { n: coins }));
    currentOffer = null;
    if (s) panels?.showSummary(s, game.save.upgrades, null);
  };
  function takeOffer(choice: 'ad' | 'coins' | 'decline'): void {
    const s = game.summary, o = currentOffer;
    if (!s || !o || game.state !== 'RUN_SUMMARY') return;
    if (choice === 'decline') { currentOffer = null; panels?.clearOffer(); return; }
    if (o === 'fetch' && choice === 'coins') {
      const price = fetchPrice(s.dropped);
      if (game.save.coins < price) return;
      game.save.coins -= price;
      payOffer(s.dropped, 'offer.fetched');
      return;
    }
    if (choice !== 'ad' || adFlow.unavailable) return;
    if (o === 'fetch' && fetchAdCooldownSec(adSession, performance.now()) > 0) return;
    const reward = o === 'fetch' ? fetchAdReward(s.dropped) : s.runBank;
    adFlow.request('rewarded', (ok) => {
      if (!ok) { if (s === game.summary && game.state === 'RUN_SUMMARY') panels?.showSummary(s, game.save.upgrades, offerView(currentOffer)); return; }
      if (o === 'fetch') onFetchAdPaid(adSession, performance.now());
      payOffer(reward, o === 'fetch' ? 'offer.fetched' : 'offer.doubled');
    });
  }
  /** PRD §13 game context on RUN_SUMMARY / WORKSHOP */
  const gameContext = (screen: string): Record<string, string | number> => {
    const d = game.save;
    return { screen, bestM: Math.round(d.bestM), biome: biomeAtM(d.bestM).id, relics: d.relics.length, ...d.upgrades, streakBest: d.stats.bestStreak };
  };
  // Workshop: every purchase / equip is saved immediately (T12, E17)
  let wsFocus: UpgradeId | null = null;
  let workshop: Workshop | null = null;
  let padPanel: LaunchPad | null = null;
  const shopDone = (ok: boolean): void => { if (ok) { save.flush(); renderer.world.invalidate(); } workshop?.render(); };
  /** a card bought: saved and redrawn, then the pop and Pip's line on the new card */
  const afterBuy = (ok: boolean, done: (ok: boolean) => void, family: QuipFamily, cardId: string): void => { done(ok); if (ok) cheer(family, cardId); };
  let ctxSet = false;
  function canBuy(): boolean { return affordable(game.save.upgrades, game.save.coins, costMul(game.save)).length > 0; }
  /** A1: until the first upgrade is bought, an affordable Workshop pulses with a one-line "upgrade → farther" tag */
  function firstUpgradeNudge(): boolean { return canBuy() && Object.values(game.save.upgrades).every((lv) => lv === 0); }
  /** the READY bar (+ red dots, the A1 nudge) and the C3 Daily Run button */
  function readyButtons(on: boolean): void {
    const news = [...cues.fresh()];
    const evolve = news.some((c) => !c.startsWith('model:')) ? 'workshop' : news.length ? 'boom' : null;
    panels?.showReadyButton(on, canBuy() || affordablePerk(game.save) !== null,canBuyModel(game.save), firstUpgradeNudge(), game.dailyRunOffered, game.save.throwsTotal >= CODEX_MIN_THROWS, evolve);
    panels?.showOffline(on ? game.save.offlinePending : 0);
    syncRankCard();
  }
  /** the current ranking on every READY, the first visit included (the button bar waits for the first throw) */
  function syncRankCard(): void { rankCard?.show(game.state === 'READY' && overlay === null); }
  function onState(s: AppState): void {
    sdk.setPlaying(live(s));
    readyButtons(s === 'READY' && game.save.throwsTotal > 0 && overlay === null);
    if (pause) pause.button.style.display = inMenu(s) ? 'none' : '';
    if (s === 'RUN_SUMMARY' && game.summary) {
      const sm = game.summary;
      onRunEnd(adSession);
      summaryPaid = paySession(); // B3: before the offer, so its price check sees the coins
      currentOffer = summaryOffer(adSession, { dropped: sm.dropped, runBank: sm.runBank, cheapestNext: cheapestNext(game.save.upgrades) });
      onOfferShown(adSession, currentOffer);
      panels?.showSummary(sm, game.save.upgrades, offerView(currentOffer));
      sdk.setContext(gameContext('summary'));
      // midgame: summary enter only, never with Fetch on screen; the SDK paces it (adCooldown → continue)
      if (midgameAllowed(adSession, performance.now(), currentOffer)) adFlow.request('midgame', () => undefined);
    } else { currentOffer = null; panels?.hideSummary(); ranking?.dropStrip(); if (overlay !== 'ranking') ranking?.close(); }
    if (s === 'WORKSHOP' && uiRoot) {
      workshop?.remove();
      workshop = new Workshop(uiRoot, renderer.locale, game.save, {
        fresh: () => cues.fresh(),
        buy: (id) => afterBuy(buyUpgrade(game.save, id).ok, shopDone, 'upgrade', `card_${id}`),
        equipTrail: (id) => shopDone(equipTrail(game.save, id)),
        buyTailwind: () => shopDone(buyTailwind(game.save).ok),
        tailwindAd: () => { if (game.save.tailwindThrowsLeft > 0 || adFlow.unavailable) return; adFlow.request('rewarded', (ok) => { if (ok) { game.save.tailwindThrowsLeft = TAILWIND_MAX_THROWS; adUi?.toast(t(renderer.locale, 'ws.tailwindOn', { n: TAILWIND_MAX_THROWS })); } shopDone(ok); }); },
        adsOff: () => adFlow.unavailable,
        buyPerk: (id) => afterBuy(buyPerk(game.save, id), shopDone, 'perk', `perk_${id}`),
        back: () => { cues.markSeen('up:', 'perk:');padPanel?.remove(); padPanel = null; game.closeWorkshop(); },
        openPad: () => {
          if (!uiRoot || padPanel) return;
          const done = (ok: boolean): void => { if (ok) save.flush(); padPanel?.render(); workshop?.render(); };
          padPanel = new LaunchPad(uiRoot, renderer.locale, game.save, {
            fresh: () => cues.fresh(),
            buy: (id) => afterBuy(buyItem(game.save, id).ok, done, 'item', `pad_${id}`),
            equip: (id) => done(equipItem(game.save, id)),
            buySwap: () => afterBuy(buySwap(game.save).ok, done, 'item', 'pad_swap'),
            back: () => { cues.markSeen('item:', 'swap'); padPanel?.remove(); padPanel = null; workshop?.render(); },
          });
        },
      }, wsFocus);
      wsFocus = null;
      sdk.setContext(gameContext('workshop'));
    } else { workshop?.remove(); workshop = null; padPanel?.remove(); padPanel = null; }
    if (inMenu(s)) ctxSet = true;
    else if (ctxSet) { sdk.clearContext(); ctxSet = false; }
    save.save();
  }
  const setPaused = (p: boolean): void => {
    paused = p; engine.setPaused(p); audio.setSuspended(p); sdk.setPlaying(live(game.state));
    if (p) { input.queue.releaseAll(performance.now()); pause?.show(); engine.frame(performance.now()); }
    else { pause?.hide(); settings?.hide(); }
  };
  // pause works in play states only; menus (summary, workshop) are already stopped
  const togglePause = (): void => { if (overlay === null && (!inMenu(game.state) || paused)) setPaused(!paused); };
  const pause = uiRoot ? new Pause(uiRoot, renderer.locale, { toggle: togglePause, resume: () => setPaused(false), settings: () => { pause?.hide(); settings?.show(); } }, sdk.deviceType !== 'desktop') : null;
  const settings = uiRoot ? new Settings(uiRoot, renderer.locale, game.save, {
    toggle: (k: SettingKey) => {
      if (k === 'muted') { toggleMute(); save.flush(); }
      else { game.save.settings[k] = !game.save.settings[k]; save.flush(); }
    },
    language: (l) => { game.save.settings.locale = l; save.flush(); applyLocale(); settings?.show(); },
    back: () => { settings?.hide(); pause?.show(); },
  }) : null;
  // language: every label is rebuilt from the locale table
  function applyLocale(): void {
    const loc = pickLocale(sdk.locale, game.save.settings.locale);
    renderer.locale = loc;
    document.documentElement.lang = loc;
    if (loc === 'ko') void loadKorean();
    if (panels) { panels.locale = loc; panels.relabel(); }
    if (pause) { pause.locale = loc; pause.label(); }
    if (settings) settings.locale = loc;
    muteBtn?.setLabels({ mute: t(loc, 'ui.mute'), unmute: t(loc, 'ui.unmute') });
    syncRankCard();
    if (game.state === 'RUN_SUMMARY' && game.summary) panels?.showSummary(game.summary, game.save.upgrades);
  }
  // E27: one press on the summary (Space, a click or a tap off the controls) starts the next run's throw
  bindQuickRetry({
    win: window, canvas, queue: input.queue,
    ready: () => game.state === 'RUN_SUMMARY' && overlay === null && !adFlow.busy && !paused && input.enabled,
    retry: () => game.throwAgain(),
  });
  input.onAction = (a) => {
    actions.push(a);
    if (a === 'pause') togglePause();
    if (a === 'mute') toggleMute();
  };
  // hidden tab: freeze the loop (the platform reports the blur itself, so no gameplayStop here — AGENTS §6)
  document.addEventListener('visibilitychange', () => {
    // no gameplayStop here: the platform reports the blur itself; held buttons are released so nothing sticks
    setSessionHidden(sessionRewards, document.visibilityState === 'hidden', performance.now()); // B3
    if (document.visibilityState === 'hidden') { data.lastVisitMs = Date.now(); save.flush(); input.queue.releaseAll(performance.now()); engine.setPaused(true); audio.setSuspended(true); }
    else {
      renderer.world.invalidate(); engine.setPaused(paused); audio.setSuspended(paused);
      offlineVisit(data, Date.now()); save.save(); // offlineProgress: a tab left open overnight is a return too
      readyButtons(game.state === 'READY' && game.save.throwsTotal > 0 && overlay === null);
    }
  });

  // ?manual=1: a virtual clock that only moves when the test steps it (input events are stamped in real time,
  // so the virtual clock never runs behind the real one)
  let vclock = performance.now();
  const manualFrame = (n: number): void => {
    for (let i = 0; i < n; i++) { vclock = Math.max(vclock, performance.now()) + FIXED_DT * 1000; engine.frame(vclock); }
  };
  /** exactly n ticks in n frames, however long the caller paused in between (store recording, T19) */
  const manualExact = (n: number): void => {
    vclock = Math.max(vclock, performance.now()); engine.resync(vclock);
    for (let i = 0; i < n; i++) { vclock += FIXED_DT * 1000; engine.frame(vclock); }
  };
  // ── READY overlays (T16): orders panel, daily basket ──
  /** gameplay events only after boot: a basket shown at boot sends nothing until it is claimed (then gameplayStart) */
  let booted = false;
  let ordersPanel: OrdersPanel | null = null;
  let basket: DailyBasket | null = null;
  const setOverlay = (o: typeof overlay): void => {
    overlay = o;
    input.enabled = o === null && !adFlow.busy;
    if (o) input.queue.releaseAll(performance.now());
    if (pause) pause.button.style.display = o || inMenu(game.state) ? 'none' : '';
    readyButtons(o === null && game.state === 'READY' && game.save.throwsTotal > 0);
    if (booted || live(game.state)) sdk.setPlaying(live(game.state));
  };
  const showOrders = (): void => {
    if (!uiRoot || game.state !== 'READY' || overlay) return;
    ensureOrdersDay(game.save.orders, day, progressOf(game.save));
    ordersPanel?.remove();
    ordersPanel = new OrdersPanel(uiRoot, renderer.locale, game.save, {
      reroll: () => { if (rerollOrders(game.save.orders, day, progressOf(game.save))) { save.flush(); ordersPanel?.remove(); ordersPanel = null; overlay = null; showOrders(); } },
      back: () => { ordersPanel?.remove(); ordersPanel = null; setOverlay(null); },
      today: () => ({ goals: renderer.panelGoals(game), session: renderer.coached(game) ? null : renderer.sessionChip }),
    });
    setOverlay('orders');
  };
  ordersOpen = showOrders;
  // E11: the codex from READY (a menu: gameplayStop while open)
  let codexPanel: CodexPanel | null = null;
  codexOpen = (): void => {
    if (!uiRoot || game.state !== 'READY' || overlay) return;
    codexPanel = new CodexPanel(uiRoot, renderer.locale, game.save, { back: () => { codexPanel?.remove(); codexPanel = null; setOverlay(null); } });
    setOverlay('codex');
  };
  // boomerang shop: bought = equipped, saved at once
  let boomShop: BoomerangShop | null = null;
  boomOpen = (): void => {
    if (!uiRoot || game.state !== 'READY' || overlay) return;
    const done = (ok: boolean): void => { if (ok) save.flush(); boomShop?.render(); };
    boomShop = new BoomerangShop(uiRoot, renderer.locale, game.save, {
      fresh: () => cues.fresh(),
      buy: (id) => afterBuy(buyModel(game.save, id).ok, done, 'model', `boom_${id}`),
      equip: (id) => done(equipModel(game.save, id)),
      back: () => { cues.markSeen('model:'); boomShop?.remove(); boomShop = null; setOverlay(null); },
    });
    setOverlay('boomerangs');
  };
  // ranking from READY: a menu like the orders panel (gameplayStop while open)
  rankOpen = (postBest = false): void => {
    if (!ranking || game.state !== 'READY' || overlay) return;
    ranking.open(() => setOverlay(null), undefined, postBest);
    setOverlay('ranking');
  };
  const showBasket = (): void => {
    if (!uiRoot || !basketClaimable(game.save.daily, day)) return;
    const coins = basketCoins(game.save.upgrades, game.save.daily.loginStreak);
    const done = (mul: 1 | 2): void => {
      const { coins: got, gift } = claimBasketGift(game.save, day, mul);
      save.flush();
      basket?.remove(); basket = null; setOverlay(null);
      const lines = got ? [t(renderer.locale, 'basket.claimed', { n: got })] : [];
      if (gift) lines.push(t(renderer.locale, 'basket.giftToast', { name: t(renderer.locale, TRAILS[gift].nameKey as LocaleKey) })); // C2
      if (lines.length) adUi?.toast(lines.join(' · '));
    };
    basket = new DailyBasket(uiRoot, renderer.locale, coins, game.save.daily.loginStreak, adFlow.unavailable, {
      // 2× only after adFinished; an adError keeps the basket open (Claim 1× still there)
      claim: (mul) => { if (mul === 1) done(1); else if (!adFlow.unavailable) adFlow.request('rewarded', (ok) => { if (ok) done(2); }); },
    });
    setOverlay('basket');
  };
  panels?.setOrdersDone(game.save.orders.active.filter((a) => a.done).length);

  if (!manual) engine.start(); else engine.frame(vclock);
  sdk.loadingStop();
  finishBoot();
  // the ranking arrives after the first frame; its READY button shows once it can open (a failed load just hides it)
  if (uiRoot && panels) {
    panels.rankBtn.style.display = 'none';
    import('./ui/rankingEntry').then((m) => {
      const r = m.default({
        root: uiRoot, tr: (k, p) => t(renderer.locale, k, p), el: domEl, button: domButton,
        myBest: (metric) => (metric === 'dist' ? Math.round(game.save.bestM) : game.save.stats.bestThrowCoins),isCurrent: (s) => game.summary === s && game.state === 'RUN_SUMMARY', today: () => dayNumber(day),
        sdk, force: test && host.query.get('lb') === 'on', openRanking: (postBest) => rankOpen(postBest),
      });
      ranking = r.ui; leaderboard = r.lb; rankCard = r.card;
      panels.rankBtn.style.display = '';
      syncRankCard();
    }, () => undefined);
  }
  import('./render/artLiteDeep').then((m) => decodeArt(m.default)).then((set) => { if (!fullIn) { deepArt = set; swapArt(); } }, () => undefined);
  // offline or blocked: the half-size set simply stays
  import('./render/artFull').then((m) => decodeArt(m.default)).then((set) => { fullArt = set; swapArt(); }, () => { artSettled = true; });
  // the title is the live READY screen (AGENTS §6); a returning player's daily basket comes first (gameplay stopped)
  if (game.save.throwsTotal > 0 && basketClaimable(game.save.daily, day)) showBasket();
  if (live(game.state)) sdk.setPlaying(true);
  booted = true;
  readyButtons(game.save.throwsTotal > 0 && overlay === null);
  const redraw = (): void => { engine.frame(vclock); };
  if (test) installHooks({ ranking: () => ranking, leaderboard: () => leaderboard, artSettled: () => artSettled && !document.getElementById('boot'), adFlow, adSession, audio, getSfx: () => sfx, sdk, save, day, engine, input, tickLog, actions, manualFrame, manualExact, redraw, game, renderer, stage, perf });
}

void boot();
