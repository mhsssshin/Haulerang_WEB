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
  kTrack: 4.0,
  maxVy: 900, maxVx: 2550,
  passMarginPx: 60, passTicks: 3, whiffLockTicks: 15,
  catchCamTicks: 24, catchCamScale: 0.6,
  assist: { autoCatchThrows: 3, autoCatchTicks: 2, wideThrows: 15, wideMul: 2, settingMul: 1.5 },
  throwCapTicks: 5400,
  chunkLengthPx: 1000,
  maxActiveObjects: 120,
  noHazardBeforeM: 40,
  slowMo: { relicScale: 0.3, relicRealSec: 0.8 },
};
