// Effect sizes from the numbers people actually have: means and SDs, test statistics,
// η², R², proportions. Formulas follow Cohen (1988) and the G*Power manual.
import { InputError } from './power.ts';

const need = (ok: boolean, en: string, zh: string) => {
  if (!ok) throw new InputError(en, zh);
};

/** d from two group means and SDs (SD = √((s1² + s2²)/2), as in G*Power; weighted by n when given). */
export function dFromMeans(m1: number, m2: number, sd1: number, sd2: number, n1?: number, n2?: number): number {
  need(sd1 > 0 && sd2 > 0, 'Standard deviations must be positive.', '标准差必须为正。');
  const pooled = n1 && n2 ? Math.sqrt(((n1 - 1) * sd1 * sd1 + (n2 - 1) * sd2 * sd2) / (n1 + n2 - 2)) : Math.sqrt((sd1 * sd1 + sd2 * sd2) / 2);
  return (m2 - m1) / pooled;
}

/** dz for paired data from the mean and SD of the differences. */
export function dzFromDifferences(meanDiff: number, sdDiff: number): number {
  need(sdDiff > 0, 'The SD of the differences must be positive.', '差值的标准差必须为正。');
  return meanDiff / sdDiff;
}

/** dz from the two means, their SDs and the correlation between measures. */
export function dzFromMeans(m1: number, m2: number, sd1: number, sd2: number, r: number): number {
  need(sd1 > 0 && sd2 > 0, 'Standard deviations must be positive.', '标准差必须为正。');
  need(r > -1 && r < 1, 'The correlation must be between −1 and 1.', '相关必须在 −1 和 1 之间。');
  const sdz = Math.sqrt(sd1 * sd1 + sd2 * sd2 - 2 * r * sd1 * sd2);
  return (m2 - m1) / sdz;
}

/** d from an independent-samples t statistic. */
export function dFromT(t: number, n1: number, n2: number): number {
  return t * Math.sqrt(1 / n1 + 1 / n2);
}

/** f from group means and the common within-group SD (sizes give weights; equal when omitted). */
export function fFromMeans(means: number[], sd: number, sizes?: number[]): number {
  need(means.length >= 2, 'Give at least two group means.', '至少需要两个组的均值。');
  need(sd > 0, 'The SD must be positive.', '标准差必须为正。');
  const w = sizes && sizes.length === means.length ? sizes : means.map(() => 1);
  const W = w.reduce((a, b) => a + b, 0);
  const mu = means.reduce((s, m, i) => s + w[i] * m, 0) / W;
  const sigmaM = Math.sqrt(means.reduce((s, m, i) => s + w[i] * (m - mu) ** 2, 0) / W);
  return sigmaM / sd;
}

/**
 * f for G*Power's repeated measures definition from a partial η² reported by SPSS (or similar) for a
 * repeated measures design, where the error term already reflects the correlation ρ among the m measures:
 * within factor and interaction f² = f²_SPSS · (m − 1)(1 − ρ) / m; between factor f² = f²_SPSS · (1 + (m − 1)ρ) / m.
 */
export function fFromRepeatedEta2(eta2: number, kind: 'within' | 'between', m: number, rho: number): number {
  const fs = fFromEta2(eta2);
  need(m >= 2 && rho > -1 && rho < 1, 'Give the number of measurements (at least 2) and their correlation.', '请填写测量次数（至少 2）和测量间的相关。');
  const k = kind === 'within' ? ((m - 1) * (1 - rho)) / m : (1 + (m - 1) * rho) / m;
  return fs * Math.sqrt(k);
}

/** f from η² (or partial η²): f = √(η² / (1 − η²)). */
export function fFromEta2(eta2: number): number {
  need(eta2 >= 0 && eta2 < 1, 'η² must be at least 0 and below 1.', 'η² 必须不小于 0 且小于 1。');
  return Math.sqrt(eta2 / (1 - eta2));
}

export function eta2FromF(f: number): number {
  return (f * f) / (1 + f * f);
}

/** f² from R² (or, with a reduced model, from the increase in R²). */
export function f2FromR2(r2Full: number, r2Reduced = 0): number {
  need(r2Full >= 0 && r2Full < 1 && r2Reduced >= 0 && r2Reduced <= r2Full, 'R² values must be between 0 and 1, and the full model at least as large as the reduced one.', 'R² 必须在 0 和 1 之间，且全模型不小于简化模型。');
  return (r2Full - r2Reduced) / (1 - r2Full);
}

/** w for a goodness-of-fit test from expected (H0) and alternative (H1) proportions. */
export function wFromProportions(p0: number[], p1: number[]): number {
  need(p0.length === p1.length && p0.length >= 2, 'Give the same number (at least 2) of H0 and H1 proportions.', 'H0 与 H1 的比例个数必须相同且至少 2 个。');
  const s0 = p0.reduce((a, b) => a + b, 0);
  const s1 = p1.reduce((a, b) => a + b, 0);
  need(Math.abs(s0 - 1) < 1e-6 && Math.abs(s1 - 1) < 1e-6, 'Each set of proportions must add up to 1.', '每组比例之和必须为 1。');
  need(p0.every((p) => p > 0), 'H0 proportions must be positive.', 'H0 下的比例必须为正。');
  return Math.sqrt(p0.reduce((s, q, i) => s + (p1[i] - q) ** 2 / q, 0));
}

/** w for a contingency table from the cell proportions under H1. */
export function wFromTable(cells: number[][]): number {
  const total = cells.flat().reduce((a, b) => a + b, 0);
  need(total > 0 && cells.length >= 2 && cells.every((r) => r.length === cells[0].length && r.length >= 2), 'Give a table of at least 2 × 2 cells.', '请给出至少 2 × 2 的表格。');
  const p = cells.map((r) => r.map((v) => v / total));
  const rows = p.map((r) => r.reduce((a, b) => a + b, 0));
  const cols = p[0].map((_, j) => p.reduce((s, r) => s + r[j], 0));
  let w2 = 0;
  for (let i = 0; i < p.length; i++) for (let j = 0; j < p[0].length; j++) {
    const e = rows[i] * cols[j];
    if (e > 0) w2 += (p[i][j] - e) ** 2 / e;
  }
  return Math.sqrt(w2);
}

/** w from Cramér's V for an r × c table. */
export function wFromCramersV(v: number, rows: number, cols: number): number {
  return v * Math.sqrt(Math.min(rows, cols) - 1);
}

/** Cohen's h for two proportions. */
export function hFromProportions(p1: number, p2: number): number {
  return 2 * Math.asin(Math.sqrt(p1)) - 2 * Math.asin(Math.sqrt(p2));
}

/** r from d (equal groups) and back. */
export function rFromD(d: number): number {
  return d / Math.sqrt(d * d + 4);
}
export function dFromR(r: number): number {
  return (2 * r) / Math.sqrt(1 - r * r);
}

/** d from an odds ratio (logistic distribution: d = ln(OR)·√3/π). */
export function dFromOddsRatio(or: number): number {
  need(or > 0, 'The odds ratio must be positive.', '优势比必须为正。');
  return (Math.log(or) * Math.sqrt(3)) / Math.PI;
}

/** Words for an effect size relative to Cohen's conventions. */
export function sizeWord(value: number, conv: [number, number, number] | null): { en: string; zh: string } | null {
  if (!conv) return null;
  // The largest of Cohen's benchmarks the value reaches (d = 0.38 is "small", not "medium")
  const v = Math.abs(value) + 1e-12;
  if (v < conv[0]) return { en: 'below small', zh: '小于“小”' };
  // Clearly between two benchmarks (d = 0.40): say so
  if (v < conv[1]) return v / conv[0] < 1.5 ? { en: 'small', zh: '小' } : { en: 'small to medium', zh: '小到中等' };
  if (v < conv[2]) return v / conv[1] < 1.3 ? { en: 'medium', zh: '中等' } : { en: 'medium to large', zh: '中等到大' };
  return { en: 'large', zh: '大' };
}
