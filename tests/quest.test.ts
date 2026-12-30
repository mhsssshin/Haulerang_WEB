// UPU benchmark 2 (player feedback 2026-12-30): the nine-stage journey bar, the big goal bar and the summary's end line.
import { test, eq, assert, near } from './lib/t';
import { journeyAt } from '../src/game/meta/Journey';
import { JOURNEY_MARKS_M, JOURNEY_STAGES } from '../src/game/data/journey';
import { QUESTS } from '../src/game/data/quests';
import { applyQuestThrow, questView } from '../src/game/meta/Quest';
import { endLine } from '../src/game/meta/Run';
import { defaultSave, parseSave, SAVE_MAX_BYTES } from '../src/core/saveSchema';
import { Game, MISSED_TICKS } from '../src/game/Game';
import { IDLE, PRESS } from './lib/loadout';

test('journey: nine stages from the game’s own marks, ascending, 0 → 2450 m', () => {
  eq(JOURNEY_STAGES, 9);
  eq(JOURNEY_MARKS_M, [0, 95, 150, 290, 500, 680, 1000, 1380, 1900, 2450]);
});

test('journey: each stage is a ninth of the bar; the % is rounded down and capped at 100', () => {
  eq(journeyAt(0), { stage: 0, frac: 0, pct: 0 });
  eq([journeyAt(1).stage, journeyAt(1).pct], [0, 0.1]);
  eq([journeyAt(95).stage, journeyAt(95).frac, journeyAt(95).pct], [1, 0, 11.1]);
  near(journeyAt(220).frac, 0.5, 1e-9); eq([journeyAt(220).stage, journeyAt(220).pct], [2, 27.7]);
  eq([journeyAt(2449).stage, journeyAt(2449).pct < 100], [8, true]);
  eq([journeyAt(2450).pct, journeyAt(99999).pct, journeyAt(-5).pct, journeyAt(NaN).pct], [100, 100, 0, 0]);
  let last = -1;
  for (let m = 0; m <= 2600; m += 7) { const p = journeyAt(m).pct; assert(p >= last, `monotone at ${m}`); last = p; }
});

test('quest: progress is the best throw, a reached goal pays once, and a save round-trip cannot pay it again', () => {
  const s = defaultSave();
  eq(applyQuestThrow(s, 3.7), 0);
  eq(questView(s), { distanceM: 200, coins: 350, progressM: 3, frac: 3 / 200 });
  eq(applyQuestThrow(s, 2), 0, 'a shorter throw keeps the best'); eq(s.quest.bestM, 3);
  eq([applyQuestThrow(s, 199.9), s.coins], [0, 0]);
  eq([applyQuestThrow(s, 201), s.coins, s.quest.done], [350, 350, 1]);
  eq([applyQuestThrow(s, 201), s.coins], [0, 350], 'once');
  const again = parseSave(JSON.stringify(s));
  eq([again.quest, applyQuestThrow(again, 201), again.coins], [{ done: 1, bestM: 201 }, 0, 350]);
  eq(questView(again)?.distanceM, 500);
});

test('quest: one long throw pays every goal it passes, then there is nothing left', () => {
  const s = defaultSave();
  eq(applyQuestThrow(s, 5000), QUESTS.reduce((a, q) => a + q.coins, 0));
  eq([s.quest.done, questView(s), applyQuestThrow(s, 9000)], [QUESTS.length, null, 0]);
});

test('quest: an old or broken save starts at the first goal, inside the size limit', () => {
  eq(parseSave(JSON.stringify({ v: 1, coins: 5, bestM: 900 })).quest, { done: 0, bestM: 0 });
  eq(parseSave(JSON.stringify({ v: 1, quest: { done: 99, bestM: -4 } })).quest, { done: QUESTS.length, bestM: 0 });
  eq(parseSave(JSON.stringify({ v: 1, quest: 'x' })).quest, { done: 0, bestM: 0 });
  assert(JSON.stringify(defaultSave()).length < SAVE_MAX_BYTES, 'size');
});

test('end line: one line per way a run ends, with the distance and what was lost', () => {
  eq(endLine('ground', 42.4, 12), { key: 'end.ground', params: { m: 42, n: 12 } });
  eq(endLine('stall', 30, 3).key, 'end.stall');
  eq(endLine('passed', 30, 3).key, 'end.passed');
  eq(endLine('cap', 30, 3).key, 'end.cap');
  eq(endLine('ground', 30, 0).key, 'end.ground.none', 'nothing carried: no "dropped 0"');
});

test('quest in the game: the miss that ends a run records the flight, and the summary carries the goal and the end line', () => {
  const s = defaultSave();
  const g = new Game(s, 3, { onSaveDirty: () => undefined, onEvents: () => undefined });
  g.step(PRESS); for (let i = 0; i < 60 && g.state !== 'FLIGHT'; i++) g.step(IDLE);
  g.st!.maxX = 2100; g.st!.phase = 'MISSED'; g.st!.endReason = 'ground'; g.step(IDLE);
  for (let i = 0; i <= MISSED_TICKS; i++) g.step(IDLE);
  const sm = g.summary!;
  eq([g.state, s.quest.done, sm.questPaid, sm.quest?.distanceM], ['RUN_SUMMARY', 1, 350, 500]);
  assert(s.coins >= 350, `paid into the wallet (${s.coins})`);
  eq(sm.end?.params['m'], 210);
});
