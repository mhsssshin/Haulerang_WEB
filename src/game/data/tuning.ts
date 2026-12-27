// Global flight model constants (BALANCE §1, §2, §4; DATA_SCHEMAS Tuning). No magic numbers in sim code.
import type { Tuning } from './types';

export const TUNING: Tuning = {
  pxPerM: 10,
  hand: { x: 0, y: 120 },
  windPeriodTicks: 72,
  perfectThreshold: 0.92, perfectMul: 1.15,
  s0Base: 0.90, s0PerPower: 0.10,
  minPowerFrac: 0.45,
  streakV0Step: 0.03, streakV0Cap: 0.15,
  stretchTurnMul: 0.35, stretchDecayMul: 3.0,
  stallSpin: 0.12, stallFallVy: -300, stallDragMul: 3.0,
  arcK: 0.18, arcCapPx: 900, returnArcMul: 0.6, returnPullMul: 2.0,
  sagK: 180, outSagMul: 0.3,
  // IMPROVEMENTS E18: the way home is a loop — from the turn it falls on a quarter ellipse to returnDipPx near the
  // ground (bottom at returnBottomFrac of the way from the rise point to the turn), then climbs back to the hand over
  // the last returnRiseFrac·maxX (300…1,600 px: the catch window opens well after); never below returnFloorPx there.
  // Short throws keep the old glide (loop weight 0 below loopFromPx of maxX, full from loopFromPx + loopFullPx).
  returnLoop: { dipPx: 54, floorPx: 40, bottomFrac: 0.45, riseFrac: 0.35, riseMinPx: 300, riseMaxPx: 1600, loopFromPx: 400, loopFullPx: 800 },
  kTrack: 4.0,
  maxVy: 900, maxVx: 2550,
  passMarginPx: 60, passTicks: 3, whiffLockTicks: 15,
  catchCamTicks: 24, catchCamScale: 0.6,
  assist: { autoCatchThrows: 3, autoCatchTicks: 2, wideThrows: 15, wideMul: 2, settingMul: 1.5 },
  throwCapTicks: 5400,
  chunkLengthPx: 1000,
  maxActiveObjects: 120,
  noHazardBeforeM: 40,
  kinkLiftVy: 900, kinkMinSpin: 0.3,
  bounceVy: 1500, windRideMax: 6, windRideLiftMul: 6, loopPx: 420, loopSpin: 0.5, twinRate: 0.11,
  hopVy: 1100, hopV0: 0.06, luckyOneIn: 5, snowMax: 12,
  gustFarMul: 1.2, gustFarPx: 2500, gustMaxVy: 4500, gustReturnDecayMul: 3, gustCushionPx: [40, 120],
  slowMo: { relicScale: 0.3, relicRealSec: 0.8 },
};
