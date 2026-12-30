// UPU benchmark 3, item 4: FIRST FLIGHT! on the player's first ever summary, and the share of the journey on each one.
import { test, eq, assert } from './lib/t';
import { Game } from '../src/game/Game';
import { defaultSave, parseSave, sanitize } from '../src/core/saveSchema';
import { journeyAt } from '../src/game/meta/Journey';
import { IDLE, PRESS } from './lib/loadout';

const hooks = { onSaveDirty: () => undefined, onEvents: () => undefined };

/** throw and never tap to catch, until the summary is up */
function missOnce(g: Game): void {
  g.step(PRESS);
  for (let i = 0; i < 20000 && g.state !== 'RUN_SUMMARY'; i++) g.step(IDLE);
  assert(g.state === 'RUN_SUMMARY' && g.summary !== null, `no summary: ${g.state}`);
}

test('first flight: the first summary ever carries the badge, later ones do not; every one carries the journey %', () => {
  const s = defaultSave(); s.throwsTotal = 20; s.quest.bestM = 60; // past the assisted first throws
  const g = new Game(s, 7, hooks);
  missOnce(g);
  eq([g.summary?.first, s.summarySeen], [true, true]);
  eq(g.summary?.wayPct, journeyAt(Math.max(s.bestM, s.quest.bestM)).pct);
  assert((g.summary?.wayPct ?? 0) > 0, 'a flown distance is some of the way');
  g.throwAgain(); missOnce(g);
  eq(g.summary?.first, false);
  const reload = new Game(parseSave(JSON.stringify(s)), 7, hooks);
  missOnce(reload);
  eq(reload.summary?.first, false, 'kept over a reload');
});

test('first flight: a run closed from the Workshop does not use the badge up; an older save with runs has had its flight', () => {
  eq(sanitize({ v: 2, runsTotal: 1, summarySeen: false }).summarySeen, false);
  eq(sanitize({ v: 1, runsTotal: 4 }).summarySeen, true);
  eq(sanitize({ v: 1 }).summarySeen, false);
  eq(sanitize({ v: 2, runsTotal: 0, summarySeen: 'yes' }).summarySeen, false);
});
