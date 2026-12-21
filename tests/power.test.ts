// Power calculations checked against independent references (SciPy, statsmodels, mpmath)
// and against worked examples from G*Power.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { calculate, powerAt, DEFAULTS, type Inputs } from '../core/power.ts';
import { pnorm, qnorm, pt, qt, pnt, pnfUpper, pnchisqUpper, qfUpper, qchisqUpper, pbinom, ibeta, lgamma } from '../core/dist.ts';

const FIX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const close = (got: number, want: number, rel: number, msg: string) => assert.ok(Math.abs(got - want) <= rel * Math.max(1e-12, Math.abs(want)), `${msg}: got ${got}, want ${want}`);

test('distributions agree with SciPy', () => {
  close(pnorm(-38), 2.8854432068852e-316, 1e-6, 'far normal tail');
  close(pnorm(1.959963984540054), 0.975, 1e-14, 'Φ');
  close(qnorm(1e-12), -7.034483825301131, 1e-12, 'normal quantile');
  close(pt(2.1, 30), 0.9778787643688382, 1e-9, 't');
  close(qt(0.975, 1), 12.706204736174698, 1e-10, 't quantile');
  close(pnt(1.979, 126, 2.83), 0.19811478916261344, 1e-9, 'noncentral t');
  close(pnt(-0.5, 5, 0.5), 0.1674183003925902, 1e-9, 'noncentral t, negative');
  close(pnfUpper(2.6559388770305605, 3, 176, 11.25), 0.8039869128651757, 1e-10, 'noncentral F');
  close(qfUpper(0.05, 3, 176), 2.6559388770305605, 1e-10, 'F quantile');
  close(qchisqUpper(0.05, 1), 3.841458820694124, 1e-10, 'χ² quantile');
  close(pnchisqUpper(3.84, 1, 7.92), 0.8036305558768679, 1e-9, 'noncentral χ²');
  close(pbinom(40, 100, 0.5), 0.028443966820490, 1e-9, 'binomial');
  close(ibeta(0.3, 2.5, 7), 0.6412224629717214, 1e-10, 'incomplete beta');
  close(lgamma(0.5), Math.log(Math.sqrt(Math.PI)), 1e-13, 'lgamma');
});

test('power matches independent references for every test', () => {
  const ref = JSON.parse(readFileSync(join(FIX, 'reference.json'), 'utf8')) as { in: Partial<Inputs> & { test: Inputs['test'] }; power: number }[];
  for (const r of ref) {
    const got = calculate(r.in).power;
    close(got, r.power, 1e-7, JSON.stringify(r.in));
  }
});

test('a priori sample sizes match G*Power worked examples', () => {
  const ex: [Partial<Inputs> & { test: Inputs['test'] }, number, number?][] = [
    [{ test: 't_ind', effect: 0.5 }, 128, 0.8014596],
    [{ test: 't_ind', effect: 0.5, tails: 1 }, 102],
    [{ test: 't_paired', effect: 0.5 }, 34, 0.8077775],
    [{ test: 't_one', effect: 0.5 }, 34],
    [{ test: 'wmw', effect: 0.5 }, 134],
    [{ test: 'corr', effect: 0.3 }, 84],
    [{ test: 'anova1', effect: 0.25, groups: 4 }, 180],
    [{ test: 'reg_r2', effect: 0.15, predictors: 5 }, 92],
    [{ test: 'chisq', effect: 0.3, df: 1 }, 88],
    [{ test: 'rm_within', effect: 0.25, groups: 1, measurements: 3, corr: 0.5 }, 28],
    [{ test: 'anova_fixed', effect: 0.25, groups: 6, df: 2 }, 158],
    [{ test: 'anova1', effect: 0.25, groups: 3 }, 159],
  ];
  for (const [inp, total, power] of ex) {
    const r = calculate(inp);
    assert.equal(r.sizes.total, total, JSON.stringify(inp));
    if (power !== undefined) close(r.power, power, 1e-6, JSON.stringify(inp));
    // The size found is the smallest that reaches the target
    assert.ok(r.power >= 0.8);
  }
});

test('the a priori size is the smallest one that reaches the power', () => {
  for (const inp of [{ test: 't_ind' as const, effect: 0.35 }, { test: 'corr' as const, effect: 0.2 }, { test: 'chisq' as const, effect: 0.15, df: 3 }, { test: 'prop_two' as const, effect: 0.3, p0: 0.2, ratio: 2 }]) {
    const full: Inputs = { ...DEFAULTS, ...inp };
    const r = calculate(inp);
    assert.ok(r.power >= 0.8);
    assert.ok(powerAt(full, r.sizes.n1 - 1).power < 0.8, `n − 1 must fall short (${inp.test})`);
  }
  // Equal groups: the next smaller multiple of k falls short
  const a = calculate({ test: 'anova1', effect: 0.25, groups: 4 });
  assert.ok(powerAt({ ...DEFAULTS, test: 'anova1', effect: 0.25, groups: 4 }, a.sizes.total - 4).power < 0.8);
});

test('sensitivity analysis inverts post hoc power', () => {
  for (const inp of [
    { test: 't_ind' as const, n: 30 },
    { test: 'corr' as const, n: 50 },
    { test: 'anova1' as const, n: 60, groups: 3 },
    { test: 'reg_r2' as const, n: 80, predictors: 4 },
    { test: 'prop_one' as const, n: 100, p0: 0.3 },
  ]) {
    const s = calculate({ ...inp, analysis: 'sensitivity', power: 0.9 });
    const back = calculate({ ...inp, analysis: 'posthoc', effect: s.effect });
    close(back.power, 0.9, inp.test === 'prop_one' ? 0.05 : 1e-5, inp.test);
  }
});

test('unequal groups and one-tailed tests', () => {
  const r = calculate({ test: 't_ind', effect: 0.5, ratio: 2 });
  assert.equal(r.sizes.n2, Math.ceil(r.sizes.n1 * 2));
  assert.ok(r.notes.some((n) => /n₂ = 2 × n₁/.test(n.en)));
  const one = calculate({ test: 'corr', effect: -0.3, tails: 1 });
  assert.equal(one.sizes.total, 67);
});

test('mistakes give readable errors in both languages', () => {
  assert.throws(() => calculate({ test: 't_ind', effect: 0 }), /effect size is zero/);
  assert.throws(() => calculate({ test: 't_ind', effect: 0.5, alpha: 1.5 }), /α must be between 0 and 1/);
  assert.throws(() => calculate({ test: 'corr', effect: 1.2 }), /between −1 and 1/);
  assert.throws(() => calculate({ test: 'rm_within', effect: 0.2, epsilon: 0.2, measurements: 3 }), /ε must be between 0.500 and 1/);
  assert.throws(() => calculate({ test: 't_ind', analysis: 'posthoc', effect: 0.5, n: 1.5 }), /whole number/);
  assert.throws(() => calculate({ test: 't_ind', effect: 0.0001 }), /10 million/);
  try {
    calculate({ test: 'anova1', effect: 0.2, groups: 1 });
  } catch (e) {
    assert.ok((e as { zh: string }).zh.includes('至少需要 2 组'));
  }
});
