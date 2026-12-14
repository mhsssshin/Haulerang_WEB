// Minimal test harness for the Node suite (bundled by esbuild in tests/run_sim_tests.mjs).
export interface TestCase { name: string; fn: () => void | Promise<void> }
export const cases: TestCase[] = [];

export function test(name: string, fn: () => void | Promise<void>): void { cases.push({ name, fn }); }

export class AssertionError extends Error {}
export function assert(cond: unknown, msg = 'assertion failed'): asserts cond {
  if (!cond) throw new AssertionError(msg);
}
export function eq<T>(actual: T, expected: T, msg = ''): void {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a !== e) throw new AssertionError(`${msg ? msg + ': ' : ''}expected ${e}, got ${a}`);
}
export function near(actual: number, expected: number, tol: number, msg = ''): void {
  if (!(Math.abs(actual - expected) <= tol)) throw new AssertionError(`${msg ? msg + ': ' : ''}expected ${expected} ± ${tol}, got ${actual}`);
}
