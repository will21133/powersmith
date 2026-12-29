import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculate, DEFAULTS, powerAt, type Inputs } from '../core/power.ts';
import { protocolText, reportText } from '../core/report.ts';

const base = { test: 'logistic' as const, effect: 1.5, p0: 0.3 };
const power = (o: Partial<Inputs>, n: number) => powerAt({ ...DEFAULTS, ...base, ...o }, n).power;

test('agrees with WebPower (R): p0 = .15, p1 = .1, normal X needs n = 298.9207 for power .8', () => {
  const odds = (p: number) => p / (1 - p);
  const o = { effect: odds(0.1) / odds(0.15), p0: 0.15 };
  assert.equal(calculate({ ...base, ...o }).sizes.total, 299);
  assert.ok(Math.abs(power(o, 298.9207) - 0.8) < 1e-5);
});
test('agrees with simulated studies (20,000 each, Wald test at 5 %); never promises more than 1 point too much', () => {
  // [inputs, n, share of significant results], from a separate program that draws data and fits the model
  const sims: [Partial<Inputs>, number, number][] = [
    [{ p0: 0.5 }, 199, 0.791],
    [{ p0: 0.1, effect: 2 }, 190, 0.824],
    [{ p0: 0.1, effect: 2.5, xdist: 'binary' }, 300, 0.798],
    [{ p0: 0.3, effect: 2, xdist: 'binary', xshare: 0.2 }, 350, 0.721],
    [{ p0: 0.2, effect: 0.5 }, 130, 0.859],
    [{ p0: 0.05, effect: 1.8 }, 400, 0.758],
  ];
  for (const [o, n, share] of sims) {
    const p = power(o, n);
    assert.ok(p < share + 0.01 && p > share - 0.035, `${JSON.stringify(o)}: ${p} against ${share}`);
  }
});
test('symmetry, other predictors, sensitivity and checks', () => {
  // Swapping event and non-event, or the direction, changes nothing
  assert.ok(Math.abs(power({ effect: 2, p0: 0.2 }, 100) - power({ effect: 0.5, p0: 0.8 }, 100)) < 1e-12);
  assert.ok(Math.abs(power({ effect: 2, p0: 0.2 }, 100) - power({ effect: 0.5, p0: 0.2 }, 100)) < 1e-12);
  const n = calculate(base).sizes.total;
  assert.ok(Math.abs(calculate({ ...base, xr2: 0.2 }).sizes.total - n / 0.8) <= 1.5);
  for (const xdist of ['normal', 'binary'] as const) {
    const s = calculate({ ...base, xdist, analysis: 'sensitivity', n: 200 });
    assert.ok(s.effect > 1 && Math.abs(power({ xdist, effect: s.effect }, 200) - 0.8) < 1e-5);
  }
  assert.throws(() => calculate({ ...base, effect: 1 }), /no effect/);
  assert.throws(() => calculate({ ...base, effect: -2 }), /above 0/);
  assert.throws(() => calculate({ ...base, p0: 0 }), /between 0 and 1/);
  assert.throws(() => calculate({ ...base, xr2: 1 }), /below 1/);
  assert.ok(calculate({ ...base, effect: 5, p0: 0.02 }).notes.some((x) => /rarer outcome/.test(x.en)));
});
test('texts name the odds ratio and the predictor', () => {
  const r = calculate({ ...base, xdist: 'binary', xshare: 0.4, xr2: 0.1 });
  assert.match(reportText(r, 'en', '1'), /two-tailed Wald test of one coefficient in a logistic regression \(binary X with \.40 at X = 1, event probability \.30 at X = 0, R² of X with the other predictors = \.10\).*OR = 1\.50/);
  assert.match(reportText(r, 'zh', '1'), /逻辑回归单个系数的 Wald 检验（X 为二分类/);
  assert.match(protocolText(r, 'en', '1'), /Share with X = 1\s+0\.4/);
});
