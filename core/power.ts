// Power and sample size for the tests people use most, following the definitions in
// Faul, Erdfelder, Lang & Buchner (2007), "G*Power 3", so results can be compared directly.
import { dnorm, pbinom, pbinomUpper, pchisqUpper, pcorrUpper, pfUpper, pnchisqUpper, pnfUpper, pnorm, pnt, qchisqUpper, qfUpper, qnorm, qt, solveIncreasing } from './dist.ts';

export class InputError extends Error {
  zh: string;
  constructor(en: string, zh?: string) {
    super(en);
    this.name = 'InputError';
    this.zh = zh ?? en;
  }
}

export const TEST_IDS = [
  't_ind',
  't_paired',
  't_one',
  'wmw',
  'wsr',
  'corr',
  'anova1',
  'anova_fixed',
  'rm_within',
  'rm_between',
  'rm_interaction',
  'reg_r2',
  'reg_increase',
  'reg_coef',
  'ancova',
  'chisq',
  'prop_one',
  'prop_two',
  'logistic',
] as const;
export type TestId = (typeof TEST_IDS)[number];
export type Analysis = 'apriori' | 'posthoc' | 'sensitivity';
export type Parent = 'normal' | 'logistic' | 'laplace' | 'min_are';

export interface Inputs {
  test: TestId;
  analysis: Analysis;
  /** Effect size: d, dz, ρ, f, f², w, or (proportions) p1 */
  effect: number;
  alpha: number;
  /** Target power (a priori, sensitivity) */
  power: number;
  tails: 1 | 2;
  /** Sample size for post hoc and sensitivity: n1 for two-group tests, total N otherwise */
  n: number;
  /** n2 / n1 for two-group tests */
  ratio: number;
  /** Number of groups (ANOVA, repeated measures) */
  groups: number;
  /** Numerator df (ANOVA fixed effects, special), df of the χ² test */
  df: number;
  /** Repeated measures: number of measurements, correlation among them, nonsphericity ε */
  measurements: number;
  corr: number;
  epsilon: number;
  /** Regression: total predictors and predictors tested */
  predictors: number;
  tested: number;
  /** ANCOVA: number of covariates */
  covariates: number;
  /** Proportions: constant p0 (one sample) or p2 (two samples). Logistic regression: probability of the event at the mean of X, or in the group with X = 0 */
  p0: number;
  /** Logistic regression: X is normal (the odds ratio is per standard deviation) or 0/1 */
  xdist: 'normal' | 'binary';
  /** Share of people with X = 1 */
  xshare: number;
  /** R² of X on the other predictors */
  xr2: number;
  /** Rank tests: parent distribution for the A.R.E. method */
  parent: Parent;
  /** Correlation: ρ under H0 */
  rho0: number;
  /** Expected dropout (0–0.9): how many more to recruit */
  dropout: number;
}

export const DEFAULTS: Inputs = {
  test: 't_ind',
  analysis: 'apriori',
  effect: 0.5,
  alpha: 0.05,
  power: 0.8,
  tails: 2,
  n: 50,
  ratio: 1,
  groups: 3,
  df: 1,
  measurements: 3,
  corr: 0.5,
  epsilon: 1,
  predictors: 3,
  tested: 1,
  covariates: 1,
  p0: 0.5,
  xdist: 'normal',
  xshare: 0.5,
  xr2: 0,
  parent: 'normal',
  rho0: 0,
  dropout: 0,
};

export interface Point {
  power: number;
  /** Critical value(s) of the test statistic */
  critical: number[];
  /** Name of the test statistic: t, F, χ², r, z, x (successes) */
  stat: string;
  df?: [number, number?];
  /** Expected value of z under H1 (logistic regression) */
  shift?: number;
  /** Noncentrality parameter (δ for t, λ for F and χ²) */
  ncp?: number;
}

export interface Sizes {
  n1: number;
  n2?: number;
  total: number;
}

export interface Result {
  inputs: Inputs;
  sizes: Sizes;
  /** Sizes to recruit so that enough remain after the expected dropout */
  recruit?: Sizes;
  power: number;
  effect: number;
  point: Point;
  notes: { en: string; zh: string }[];
}

const ARE: Record<Parent, number> = { normal: 3 / Math.PI, logistic: (Math.PI * Math.PI) / 9, laplace: 1.5, min_are: 0.864 };

/** Is this a two-group test where n is per group? */
export const twoGroup = (t: TestId) => t === 't_ind' || t === 'wmw' || t === 'prop_two';

/** Smallest sample that makes the test computable. */
function minN(inp: Inputs): number {
  switch (inp.test) {
    case 't_ind':
    case 'wmw':
      return 2;
    case 't_paired':
    case 't_one':
    case 'wsr':
      return 2;
    case 'corr':
      return 4;
    case 'anova1':
    case 'anova_fixed':
    case 'rm_between':
    case 'rm_within':
    case 'rm_interaction':
      return inp.groups + 1;
    case 'reg_r2':
    case 'reg_increase':
    case 'reg_coef':
      return inp.predictors + 2;
    case 'ancova':
      return inp.groups + inp.covariates + 1;
    case 'chisq':
      return 2;
    case 'prop_one':
      return 1;
    case 'prop_two':
      return 2;
    case 'logistic':
      return 10;
  }
}

export function sizesFor(inp: Inputs, n: number): Sizes {
  if (twoGroup(inp.test)) {
    const n2 = Math.max(1, Math.ceil(n * inp.ratio - 1e-9));
    return { n1: n, n2, total: n + n2 };
  }
  return { n1: n, total: n };
}

function tPower(df: number, delta: number, alpha: number, tails: 1 | 2): Point {
  if (tails === 2) {
    const c = qt(1 - alpha / 2, df);
    return { power: 1 - pnt(c, df, delta) + pnt(-c, df, delta), critical: [-c, c], stat: 't', df: [df], ncp: delta };
  }
  const c = qt(1 - alpha, df);
  return { power: 1 - pnt(c, df, delta), critical: [c], stat: 't', df: [df], ncp: delta };
}

function fPower(d1: number, d2: number, lambda: number, alpha: number): Point {
  const c = qfUpper(alpha, d1, d2);
  return { power: pnfUpper(c, d1, d2, lambda), critical: [c], stat: 'F', df: [d1, d2], ncp: lambda };
}

/** Power at sample size n (per group for two-group tests). Effect is used as given. */
export function powerAt(inp: Inputs, n: number, effect = inp.effect): Point {
  const a = inp.alpha;
  switch (inp.test) {
    case 't_ind': {
      const { n1, n2 } = sizesFor(inp, n);
      return tPower(n1 + n2! - 2, Math.abs(effect) * Math.sqrt((n1 * n2!) / (n1 + n2!)), a, inp.tails);
    }
    case 't_paired':
    case 't_one':
      return tPower(n - 1, Math.abs(effect) * Math.sqrt(n), a, inp.tails);
    case 'wmw': {
      // A.R.E. method: the t test with the sample sizes scaled by the asymptotic relative efficiency
      const { n1, n2 } = sizesFor(inp, n);
      const k = ARE[inp.parent];
      return tPower((n1 + n2!) * k - 2, Math.abs(effect) * Math.sqrt((k * n1 * n2!) / (n1 + n2!)), a, inp.tails);
    }
    case 'wsr': {
      const k = ARE[inp.parent];
      return tPower(n * k - 1, Math.abs(effect) * Math.sqrt(n * k), a, inp.tails);
    }
    case 'corr': {
      // Exact distribution of r under the bivariate normal model; H0: ρ = ρ0
      const rho = Math.max(-0.999999, Math.min(0.999999, effect));
      const r0 = inp.rho0;
      const crit = (p: number) => corrQuantile(n, r0, 1 - p);
      if (inp.tails === 2) {
        const hi = crit(a / 2);
        const lo = corrQuantile(n, r0, a / 2);
        return { power: pcorrUpper(hi, n, rho) + (1 - pcorrUpper(lo, n, rho)), critical: [lo, hi], stat: 'r', df: [n - 2] };
      }
      if (rho >= r0) {
        const hi = crit(a);
        return { power: pcorrUpper(hi, n, rho), critical: [hi], stat: 'r', df: [n - 2] };
      }
      const lo = corrQuantile(n, r0, a);
      return { power: 1 - pcorrUpper(lo, n, rho), critical: [lo], stat: 'r', df: [n - 2] };
    }
    case 'anova1':
      return fPower(inp.groups - 1, n - inp.groups, effect * effect * n, a);
    case 'anova_fixed':
      return fPower(inp.df, n - inp.groups, effect * effect * n, a);
    case 'rm_within': {
      const m = inp.measurements;
      const e = inp.epsilon;
      return fPower((m - 1) * e, (n - inp.groups) * (m - 1) * e, (effect * effect * n * m * e) / (1 - inp.corr), a);
    }
    case 'rm_between': {
      const m = inp.measurements;
      return fPower(inp.groups - 1, n - inp.groups, (effect * effect * n * m) / (1 + (m - 1) * inp.corr), a);
    }
    case 'rm_interaction': {
      const m = inp.measurements;
      const e = inp.epsilon;
      return fPower((inp.groups - 1) * (m - 1) * e, (n - inp.groups) * (m - 1) * e, (effect * effect * n * m * e) / (1 - inp.corr), a);
    }
    case 'reg_r2':
      return fPower(inp.predictors, n - inp.predictors - 1, effect * n, a);
    case 'reg_increase':
      return fPower(inp.tested, n - inp.predictors - 1, effect * n, a);
    case 'reg_coef':
      // t test of one coefficient: δ = √(f² · N), df = N − p − 1
      return tPower(n - inp.predictors - 1, Math.sqrt(Math.abs(effect) * n), a, inp.tails);
    case 'ancova':
      return fPower(inp.df, n - inp.groups - inp.covariates, effect * effect * n, a);
    case 'chisq': {
      const c = qchisqUpper(a, inp.df);
      const lambda = effect * effect * n;
      return { power: pnchisqUpper(c, inp.df, lambda), critical: [c], stat: 'χ²', df: [inp.df], ncp: lambda };
    }
    case 'prop_one':
      return binomialPower(n, inp.p0, effect, a, inp.tails);
    case 'prop_two': {
      // z test of two independent proportions (pooled variance under H0), as in Fleiss
      const { n1, n2 } = sizesFor(inp, n);
      const p1 = effect;
      const p2 = inp.p0;
      const pbar = (n1 * p1 + n2! * p2) / (n1 + n2!);
      const se0 = Math.sqrt(pbar * (1 - pbar) * (1 / n1 + 1 / n2!));
      const se1 = Math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2!);
      const diff = Math.abs(p1 - p2);
      const z = qnorm(1 - (inp.tails === 2 ? a / 2 : a));
      const power = inp.tails === 2 ? pnorm((diff - z * se0) / se1) + pnorm((-diff - z * se0) / se1) : pnorm((diff - z * se0) / se1);
      return { power, critical: inp.tails === 2 ? [-z, z] : [z], stat: 'z' };
    }
    case 'logistic': {
      // Wald test of one coefficient, large samples: Demidenko (2007), without his variance correction
      const b = Math.sqrt((n * (1 - inp.xr2)) / slopeVariance(inp, effect)) * Math.abs(Math.log(effect));
      const z = qnorm(1 - (inp.tails === 2 ? a / 2 : a));
      return { power: pnorm(b - z) + (inp.tails === 2 ? pnorm(-b - z) : 0), critical: inp.tails === 2 ? [-z, z] : [z], stat: 'z', shift: b };
    }
  }
}

/** Quantile of the sample correlation under H0 (cached: the same n is asked for many times). */
const corrQ = new Map<string, number>();
function corrQuantile(n: number, rho0: number, p: number): number {
  const key = `${n}|${rho0}|${p}`;
  let v = corrQ.get(key);
  if (v === undefined) {
    // Under ρ0 = 0 the quantile follows from t: r = t / √(t² + n − 2)
    if (rho0 === 0) {
      const t = qt(p, n - 2);
      v = t / Math.sqrt(t * t + n - 2);
    } else v = solveIncreasing((c) => 1 - pcorrUpper(c, n, rho0), p, -0.999999, 0.999999, 1e-10);
    if (corrQ.size > 5000) corrQ.clear();
    corrQ.set(key, v);
  }
  return v;
}

/** Exact binomial test of one proportion against p0, α split equally in two-tailed tests. */
function binomialPower(n: number, p0: number, p1: number, alpha: number, tails: 1 | 2): Point {
  // Rejection region: smallest upper k with P(X ≥ k | p0) ≤ α (or α/2), largest lower k with P(X ≤ k | p0) ≤ α (or α/2)
  const a = tails === 2 ? alpha / 2 : alpha;
  let up = n + 1;
  while (up > 0 && pbinomUpper(up - 1, n, p0) <= a) up--;
  let lo = -1;
  while (lo < n && pbinom(lo + 1, n, p0) <= a) lo++;
  let power = 0;
  const crit: number[] = [];
  const upper = tails === 2 || p1 > p0;
  const lower = tails === 2 || p1 < p0;
  if (upper && up <= n) {
    power += pbinomUpper(up, n, p1);
    crit.push(up);
  }
  if (lower && lo >= 0) {
    power += pbinom(lo, n, p1);
    crit.unshift(lo);
  }
  return { power, critical: crit, stat: 'x' };
}

/** Variance of the estimated slope for a single observation: from the information matrix, averaged over X. */
function slopeVariance(inp: Inputs, or: number): number {
  const b0 = Math.log(inp.p0 / (1 - inp.p0));
  const b1 = Math.log(or);
  let [a, b, c] = [0, 0, 0];
  const add = (x: number, weight: number) => {
    const e = Math.exp(-Math.abs(b0 + b1 * x));
    const w = (weight * e) / (1 + e) ** 2;
    a += w;
    b += w * x;
    c += w * x * x;
  };
  if (inp.xdist === 'binary') {
    add(0, 1 - inp.xshare);
    add(1, inp.xshare);
  } else for (let k = -160; k <= 160; k++) add(k / 20, dnorm(k / 20) / 20);
  return a / (a * c - b * b);
}

// ---------- Effect size limits ----------

export function effectRange(t: TestId, inp: Inputs): [number, number] {
  switch (t) {
    case 'corr':
      return inp.rho0 >= 0 ? [inp.rho0 + 1e-6, 0.9999] : [-0.9999, 0.9999];
    case 'reg_r2':
    case 'reg_increase':
    case 'reg_coef':
      return [1e-6, 50];
    case 'prop_one':
      return [inp.p0, 0.999999];
    case 'prop_two':
      return [inp.p0, 0.999999];
    case 'logistic':
      return [1 + 1e-6, 50];
    default:
      return [1e-6, 20];
  }
}

// ---------- Checks ----------

export function check(inp: Inputs) {
  const bad = (en: string, zh: string) => {
    throw new InputError(en, zh);
  };
  if (!(inp.alpha > 0 && inp.alpha < 1)) bad('α must be between 0 and 1.', 'α 必须在 0 和 1 之间。');
  if (inp.analysis !== 'posthoc' && !(inp.power > inp.alpha && inp.power < 1)) bad('The target power must be above α and below 1.', '目标功效必须大于 α 且小于 1。');
  if (inp.analysis !== 'apriori' && !(Number.isInteger(inp.n) && inp.n >= minN(inp))) bad(`The sample size must be a whole number of at least ${minN(inp)}.`, `样本量必须是不小于 ${minN(inp)} 的整数。`);
  if (twoGroup(inp.test) && !(inp.ratio > 0 && inp.ratio <= 100)) bad('The allocation ratio n2/n1 must be between 0 and 100.', '分配比例 n2/n1 必须在 0 到 100 之间。');
  const minGroups = inp.test === 'anova1' || inp.test === 'rm_between' || inp.test === 'rm_interaction' ? 2 : 1;
  if (['anova1', 'anova_fixed', 'rm_within', 'rm_between', 'rm_interaction'].includes(inp.test) && !(Number.isInteger(inp.groups) && inp.groups >= minGroups))
    bad(
      minGroups === 2 ? `This design needs at least 2 groups${inp.test === 'rm_within' ? '' : inp.test === 'anova1' ? '' : ' (a between factor or an interaction with one group does not exist)'}.` : 'The number of groups must be a whole number of at least 1.',
      minGroups === 2 ? '这个设计至少需要 2 组。' : '组数必须是不小于 1 的整数。',
    );
  if (inp.test === 'ancova') {
    if (!(Number.isInteger(inp.groups) && inp.groups >= 2)) bad('ANCOVA needs at least 2 groups.', '协方差分析至少需要 2 组。');
    if (!(Number.isInteger(inp.df) && inp.df >= 1 && inp.df <= inp.groups - 1)) bad(`The numerator df must be between 1 and ${inp.groups - 1} (groups − 1).`, `分子自由度必须在 1 和 ${inp.groups - 1}（组数 − 1）之间。`);
    if (!(Number.isInteger(inp.covariates) && inp.covariates >= 1)) bad('Give the number of covariates (at least 1).', '请填写协变量个数（至少 1 个）。');
  }
  if (inp.test === 'anova_fixed' && inp.groups < inp.df + 1) bad(`With numerator df = ${inp.df} the design needs at least ${inp.df + 1} cells (groups).`, `分子自由度为 ${inp.df} 时，至少需要 ${inp.df + 1} 个单元（组）。`);
  if (!(inp.dropout >= 0 && inp.dropout <= 0.9)) bad('The dropout rate must be between 0 and 0.9 (for 20 %, enter 0.2).', '流失率必须在 0 和 0.9 之间（20% 请填 0.2）。');
  if (inp.test === 'anova_fixed' && !(Number.isInteger(inp.df) && inp.df >= 1)) bad('The numerator df must be a whole number of at least 1.', '分子自由度必须是不小于 1 的整数。');
  if (inp.test === 'chisq' && !(Number.isInteger(inp.df) && inp.df >= 1)) bad('The df of the χ² test must be a whole number of at least 1.', 'χ² 检验的自由度必须是不小于 1 的整数。');
  if (inp.test.startsWith('rm_')) {
    if (!(Number.isInteger(inp.measurements) && inp.measurements >= 2)) bad('The number of measurements must be a whole number of at least 2.', '测量次数必须是不小于 2 的整数。');
    if (!(inp.corr > -1 && inp.corr < 1)) bad('The correlation among measures must be between −1 and 1.', '重复测量之间的相关必须在 −1 和 1 之间。');
    const lo = 1 / (inp.measurements - 1);
    if (!(inp.epsilon >= lo - 1e-9 && inp.epsilon <= 1)) bad(`The nonsphericity correction ε must be between ${lo.toFixed(3)} and 1.`, `非球形校正 ε 必须在 ${lo.toFixed(3)} 和 1 之间。`);
  }
  if (inp.test === 'reg_r2' || inp.test === 'reg_increase' || inp.test === 'reg_coef') {
    if (!(Number.isInteger(inp.predictors) && inp.predictors >= 1)) bad('The number of predictors must be a whole number of at least 1.', '预测变量个数必须是不小于 1 的整数。');
    if (inp.test === 'reg_increase' && !(Number.isInteger(inp.tested) && inp.tested >= 1 && inp.tested <= inp.predictors)) bad('The predictors tested must be between 1 and the total number of predictors.', '被检验的预测变量个数必须在 1 和预测变量总数之间。');
  }
  if (inp.test === 'prop_one' || inp.test === 'prop_two') {
    if (!(inp.p0 > 0 && inp.p0 < 1)) bad('The proportion must be between 0 and 1.', '比例必须在 0 和 1 之间。');
  }
  if (inp.test === 'logistic') {
    if (!(inp.p0 > 0 && inp.p0 < 1)) bad('The probability of the event must be between 0 and 1.', '事件发生的概率必须在 0 和 1 之间。');
    if (inp.xdist === 'binary' && !(inp.xshare > 0 && inp.xshare < 1)) bad('The share of people with X = 1 must be between 0 and 1.', 'X = 1 的人所占比例必须在 0 和 1 之间。');
    if (!(inp.xr2 >= 0 && inp.xr2 < 1)) bad('R² with the other predictors must be at least 0 and below 1.', '与其他预测变量的 R² 必须不小于 0 且小于 1。');
    if (inp.analysis !== 'sensitivity' && !(inp.effect > 0)) bad('The odds ratio must be above 0.', '比值比（OR）必须大于 0。');
    if (inp.analysis !== 'sensitivity' && Math.abs(inp.effect - 1) < 1e-9) bad('An odds ratio of 1 means no effect, so no sample size can reach the target power.', '比值比为 1 表示没有效应，任何样本量都达不到目标功效。');
  }
  if (inp.test === 'corr' && !(inp.rho0 > -1 && inp.rho0 < 1)) bad('ρ under H0 must be between −1 and 1.', 'H0 下的 ρ 必须在 −1 和 1 之间。');
  if (inp.analysis !== 'sensitivity') {
    const e = inp.effect;
    if (!Number.isFinite(e)) bad('Give an effect size.', '请填写效应量。');
    if (inp.test === 'corr' && !(e > -1 && e < 1)) bad('ρ must be between −1 and 1.', 'ρ 必须在 −1 和 1 之间。');
    if ((inp.test === 'prop_one' || inp.test === 'prop_two') && !(e > 0 && e < 1)) bad('The proportion must be between 0 and 1.', '比例必须在 0 和 1 之间。');
    const zero = inp.test === 'corr' ? Math.abs(e - inp.rho0) < 1e-12 : inp.test === 'prop_one' || inp.test === 'prop_two' ? Math.abs(e - inp.p0) < 1e-12 : Math.abs(e) < 1e-12;
    if (zero && (inp.test === 'prop_one' || inp.test === 'prop_two'))
      bad(`p₁ equals ${inp.test === 'prop_one' ? 'p₀' : 'p₂'} (${inp.p0}): there is no difference to detect. Give both proportions.`, `p₁ 与 ${inp.test === 'prop_one' ? 'p₀' : 'p₂'}（${inp.p0}）相同，没有差异可检测。请填写两个比例。`);
    if (zero && inp.test === 'corr') bad(`ρ equals ρ₀ (${inp.rho0}): there is no effect to detect.`, `ρ 与 ρ₀（${inp.rho0}）相同，没有效应可检测。`);
    if (zero) bad('The effect size is zero, so no sample size can reach the target power.', '效应量为 0，任何样本量都达不到目标功效。');
    if (!['corr', 'prop_one', 'prop_two', 'logistic', 't_ind', 't_paired', 't_one', 'wmw', 'wsr'].includes(inp.test) && e < 0) bad('This effect size cannot be negative.', '这个效应量不能为负。');
  }
}

// ---------- Analyses ----------

const MAX_N = 1e7;

/** Designs with k groups of equal size: the total is searched in steps of k, as G*Power does. */
export const equalGroups = (t: TestId) => ['anova1', 'rm_within', 'rm_between', 'rm_interaction'].includes(t);

/** Smallest n (per group for two-group tests; total, a multiple of k, for k-group designs) whose power reaches the target. */
function solveN(inp: Inputs): number {
  const k = equalGroups(inp.test) ? inp.groups : 1;
  // Search the size of one unit: a group of k-group designs, else the n itself
  const toN = (m: number) => m * k;
  const ok = (m: number) => powerAt(inp, toN(m)).power >= inp.power;
  const mmin = Math.max(1, Math.ceil(minN(inp) / k));
  if (inp.test === 'prop_one') {
    // Exact binomial power is not monotone in n (a saw-tooth): take the first n that reaches it
    for (let m = mmin; m <= 100000; m++) if (ok(m)) return m;
    throw new InputError('No sample size up to 100,000 reaches the target power.', '样本量到 100,000 仍达不到目标功效。');
  }
  if (ok(mmin)) return toN(mmin);
  let lo = mmin;
  let hi = mmin * 2;
  while (!ok(hi)) {
    lo = hi;
    hi *= 2;
    if (toN(hi) > MAX_N) throw new InputError('The required sample size is larger than 10 million; the effect is too small for this power.', '所需样本量超过一千万，效应量太小，达不到这个功效。');
  }
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if (ok(mid)) hi = mid;
    else lo = mid;
  }
  return toN(hi);
}

/** Smallest effect size detectable with the target power at the given n. */
function solveEffect(inp: Inputs): number {
  let [lo, hi] = effectRange(inp.test, inp);
  const f = (e: number) => powerAt(inp, inp.n, e).power;
  if (inp.test === 'logistic') {
    // Power falls again for extreme odds ratios: look for the first one that is enough
    let e = 1.02;
    while (e < hi && f(e) < inp.power) e *= 1.02;
    hi = Math.min(e, hi);
    lo = Math.max(lo, hi / 1.02 / 1.02);
  }
  if (f(hi) < inp.power) throw new InputError('Even a very large effect does not reach the target power with this sample size.', '在这个样本量下，即使效应很大也达不到目标功效。');
  let a = lo;
  let b = hi;
  for (let i = 0; i < 60 && b - a > 1e-8 * Math.max(1, Math.abs(b)); i++) {
    const m = (a + b) / 2;
    if (f(m) >= inp.power) b = m;
    else a = m;
  }
  return b;
}

export function calculate(raw: Partial<Inputs> & { test: TestId }): Result {
  const inp: Inputs = { ...DEFAULTS, ...raw };
  check(inp);
  const notes: Result['notes'] = [];
  let n: number;
  let effect = inp.effect;
  if (inp.analysis === 'apriori') n = solveN(inp);
  else n = inp.n;
  if (inp.analysis === 'sensitivity') effect = solveEffect(inp);
  const point = powerAt(inp, n, effect);
  const sizes = sizesFor(inp, n);
  if (inp.analysis === 'posthoc')
    notes.push({
      en: 'If the effect size comes from the same study, this "observed power" only restates the p value. To describe what a finished study could detect, report a sensitivity analysis instead.',
      zh: '如果效应量取自同一项研究，这种“观察功效”只是 p 值的另一种说法。要说明已完成的研究能检测到多大的效应，请改报敏感性分析。',
    });
  if (inp.test === 'prop_one') notes.push({ en: 'With an exact binomial test, power goes up and down as n grows (a saw-tooth): a slightly larger n can have lower power.', zh: '精确二项检验的功效随 n 呈锯齿状变化：稍大的 n 功效可能反而略低。' });
  if (inp.test === 'wmw' || inp.test === 'wsr') notes.push({ en: `Computed with the A.R.E. method (${inp.parent === 'min_are' ? 'minimum A.R.E. 0.864' : `${inp.parent} parent distribution`}).`, zh: `按渐近相对效率（A.R.E.）方法计算（${inp.parent === 'min_are' ? '最小 A.R.E. 0.864' : `母体分布：${inp.parent}`}）。` });
  if (inp.test === 'logistic') {
    notes.push({ en: "Large-sample Wald test (Demidenko, 2007) without variance correction. In our simulations the real power was the same or up to 3 points higher. G*Power's default adds the correction and gives a slightly different N.", zh: '大样本 Wald 检验（Demidenko，2007），未作方差校正。我们的模拟中，实际功效与此相同或最多高 3 个百分点。G*Power 默认带校正，得到的 N 会略有不同。' });
    const b0 = Math.log(inp.p0 / (1 - inp.p0));
    const rate = inp.xdist === 'binary' ? (1 - inp.xshare) * inp.p0 + inp.xshare / (1 + Math.exp(-b0 - Math.log(effect))) : 0;
    const p = rate || Array.from({ length: 321 }, (_, i) => (i - 160) / 20).reduce((q, x) => q + dnorm(x) / 20 / (1 + Math.exp(-b0 - Math.log(effect) * x)), 0);
    const rarer = Math.round(sizes.total * Math.min(p, 1 - p));
    if (rarer < 20) notes.push({ en: `Only about ${rarer} people would be in the rarer outcome. That is too few for this approximation; plan for more.`, zh: `较少见的那种结果预计只有约 ${rarer} 人，太少，这种近似不可靠，请增加样本量。` });
    if (inp.analysis === 'sensitivity') notes.push({ en: 'This is the smallest odds ratio above 1. For a protective effect (below 1), enter it and compute the power at this N.', zh: '这是大于 1 的最小比值比。若是保护性效应（小于 1），请填入该值，计算这个样本量下的功效。' });
  }
  if (inp.test === 'prop_two') notes.push({ en: 'Normal approximation (z test with pooled variance), no continuity correction.', zh: '正态近似（合并方差的 z 检验），未作连续性校正。' });
  if (equalGroups(inp.test) && inp.groups > 1 && sizes.total % inp.groups !== 0)
    notes.push({ en: `${sizes.total} is not a multiple of ${inp.groups}; groups will be unequal.`, zh: `${sizes.total} 不是 ${inp.groups} 的倍数，各组人数会不相等。` });
  if (inp.tails === 1 && ['t_ind', 't_paired', 't_one', 'wmw', 'wsr'].includes(inp.test) && effect < 0)
    notes.push({ en: 'One-tailed: the test is in the predicted direction, so the sign of the effect size is not used.', zh: '单侧检验按预测方向进行，效应量的正负号不影响结果。' });
  if (twoGroup(inp.test) && inp.ratio !== 1) notes.push({ en: `Unequal groups: n₂ = ${inp.ratio} × n₁.`, zh: `两组人数不等：n₂ = ${inp.ratio} × n₁。` });
  return { inputs: inp, sizes, recruit: recruitFor(inp, sizes), power: point.power, effect, point, notes };
}

/** Sizes to recruit for the expected dropout; groups stay equal where the design needs it. */
export function recruitFor(inp: Inputs, s: Sizes): Sizes | undefined {
  const d = inp.dropout;
  if (!(d > 0)) return undefined;
  const up = (n: number) => Math.ceil(n / (1 - d) - 1e-9);
  if (s.n2 !== undefined) {
    const n1 = up(s.n1);
    const n2 = up(s.n2);
    return { n1, n2, total: n1 + n2 };
  }
  if (equalGroups(inp.test) && inp.groups > 1) {
    const per = up(Math.ceil(s.total / inp.groups));
    return { n1: per * inp.groups, total: per * inp.groups };
  }
  return { n1: up(s.total), total: up(s.total) };
}

/** Power across sample sizes (for a power curve). */
export function powerCurve(inp: Inputs, from: number, to: number, points = 60): { n: number; total: number; power: number }[] {
  const out: { n: number; total: number; power: number }[] = [];
  const a = Math.max(minN(inp), Math.floor(from));
  const b = Math.max(a + 1, Math.ceil(to));
  // Evenly spaced whole numbers from a to b; fewer when the range is short
  const seen = new Set<number>();
  for (let i = 0; i < points; i++) {
    const n = points === 1 ? a : Math.round(a + ((b - a) * i) / (points - 1));
    if (seen.has(n)) continue;
    seen.add(n);
    out.push({ n, total: sizesFor(inp, n).total, power: powerAt(inp, n).power });
  }
  return out;
}

/** Power across effect sizes at a fixed n. */
export function effectCurve(inp: Inputs, n: number, from: number, to: number, points = 60): { effect: number; power: number }[] {
  const out: { effect: number; power: number }[] = [];
  for (let i = 0; i <= points; i++) {
    const e = from + ((to - from) * i) / points;
    out.push({ effect: e, power: powerAt(inp, n, e).power });
  }
  return out;
}
