// Every Node test module registers its cases on import (tests/lib/t.ts).
import './smoke.test';
import './core.test';
import './save.test';
import './adapter.test';
import './engine.test';
import './flight.test';
export { cases } from './lib/t';
