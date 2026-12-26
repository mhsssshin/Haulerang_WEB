// Login-strip gifts (IMPROVEMENTS C2, PRD §10): fixed rewards on days 3 and 7 of the 7-cell strip, on top of the basket
// coins — the order trails, so a returning player has something certain to come back for. An owned trail adds nothing.
import type { TrailId } from './ids';

export const STRIP_GIFTS: Readonly<Record<number, TrailId>> = { 3: 'petals', 7: 'sparkle' };
