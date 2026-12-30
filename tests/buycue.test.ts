// UPU benchmark 3, item 1: the "just became affordable" signal and Pip's purchase lines.
import { test, eq, assert } from './lib/t';
import { BuyCues, buyable } from '../src/game/meta/BuyCue';
import { QUIPS, quipFor } from '../src/game/data/quips';
import { LOCALES } from '../src/game/data/locales';
import { MODELS } from '../src/game/data/models';
import { ITEM_PRICE } from '../src/game/data/items';
import { buyUpgrade } from '../src/game/meta/Shop';
import { defaultSave } from '../src/core/saveSchema';

test('buy cue: only the crossing into "can pay" is fresh — not what was already affordable, locked or maxed', () => {
  const s = defaultSave(); s.coins = 5; // the starter price: Arm is affordable at boot
  const cues = new BuyCues(s);
  eq([...buyable(s)], ['up:arm']);
  eq([...cues.fresh()], [], 'already affordable at boot');
  s.coins = 0; eq([...cues.fresh()], []);
  s.coins = 5; eq([...cues.fresh()], ['up:arm'], 'out of reach, then in reach again');
  cues.markSeen('up:'); eq([...cues.fresh()], [], 'looked at');
  s.coins = 100000;
  const f = cues.fresh();
  assert(!f.has('up:twist') && !f.has('up:grip'), 'locked cards never announce themselves');
  assert(f.has('model:featherlight') && f.has('item:rocket') && f.has('swap'), 'every shop card can');
  cues.markSeen('up:', 'model:', 'item:', 'swap');
  buyUpgrade(s, 'arm'); // the first buy opens Twist
  assert(cues.fresh().has('up:twist'), 'a card unlocked into an affordable state is news');
  s.upgrades.arm = 16; assert(!cues.fresh().has('up:arm'), 'maxed');
});

test('buy cue: each shop keeps its own "seen" — leaving the Workshop does not silence the boomerang shop', () => {
  const s = defaultSave(); s.upgrades.arm = 1;
  const cues = new BuyCues(s);
  s.coins = Math.max(MODELS.featherlight.price, ITEM_PRICE.rocket);
  cues.markSeen('up:');
  assert(cues.fresh().has('model:featherlight'), 'still fresh in the boomerang shop');
  cues.markSeen('model:'); assert(!cues.fresh().has('model:featherlight'), 'seen there');
});

test('buy cue: tag and Pip lines exist in EN and KO, two per card family, taken in turn', () => {
  for (const loc of ['en', 'ko'] as const) {
    assert(LOCALES[loc]['cue.tap'].length > 0, `${loc} tag`);
    for (const list of Object.values(QUIPS)) { eq(list.length, 2); for (const k of list) assert(!!LOCALES[loc][k], `${loc} ${k}`); }
  }
  eq(LOCALES.en['cue.tap'], 'TAP TO EVOLVE!');
  eq([quipFor('model', 0), quipFor('model', 1), quipFor('model', 2)], ['quip.model1', 'quip.model2', 'quip.model1']);
});
