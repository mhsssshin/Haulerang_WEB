// Every Node test module registers its cases on import (tests/lib/t.ts).
import './smoke.test';
import './core.test';
import './save.test';
import './adapter.test';
import './engine.test';
import './flight.test';
import './catch.test';
import './determinism.test';
import './game.test';
import './spawner.test';
import './progress.test';
import './fx.test';
import './audio.test';
import './economy.test';
import './shop.test';
import './adrules.test';
import './adflow.test';
export { cases } from './lib/t';
