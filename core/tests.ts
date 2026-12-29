// What each test is called, which inputs it needs, and its effect size conventions.
import type { TestId } from './power.ts';

export type Param = 'tails' | 'ratio' | 'groups' | 'df' | 'measurements' | 'corr' | 'epsilon' | 'predictors' | 'tested' | 'covariates' | 'p0' | 'xdist' | 'xshare' | 'xr2' | 'parent' | 'rho0';

export interface TestInfo {
  id: TestId;
  family: 't' | 'F' | 'chi2' | 'r' | 'p';
  en: string;
  zh: string;
  /** Effect size symbol and name */
  effect: { symbol: string; en: string; zh: string };
  params: Param[];
  /** Cohen's small / medium / large (null where not meaningful) */
  conventions: [number, number, number] | null;
  /** What n means for this test */
  unit: 'per_group' | 'total' | 'pairs';
}

export const TESTS: TestInfo[] = [
  { id: 't_ind', family: 't', en: 'Means: two independent groups (t test)', zh: '均值：两独立组（t 检验）', effect: { symbol: 'd', en: "Cohen's d", zh: 'Cohen d' }, params: ['tails', 'ratio'], conventions: [0.2, 0.5, 0.8], unit: 'per_group' },
  { id: 't_paired', family: 't', en: 'Means: two dependent measures (paired t test)', zh: '均值：配对样本（配对 t 检验）', effect: { symbol: 'dz', en: "Cohen's dz (mean difference / SD of differences)", zh: 'Cohen dz（差值均值 / 差值标准差）' }, params: ['tails'], conventions: [0.2, 0.5, 0.8], unit: 'pairs' },
  { id: 't_one', family: 't', en: 'Mean: one group vs a constant (one-sample t test)', zh: '均值：单样本与常数比较（单样本 t 检验）', effect: { symbol: 'd', en: "Cohen's d", zh: 'Cohen d' }, params: ['tails'], conventions: [0.2, 0.5, 0.8], unit: 'total' },
  { id: 'wmw', family: 't', en: 'Ranks: two independent groups (Mann–Whitney U)', zh: '秩：两独立组（Mann–Whitney U 检验）', effect: { symbol: 'd', en: "Cohen's d", zh: 'Cohen d' }, params: ['tails', 'ratio', 'parent'], conventions: [0.2, 0.5, 0.8], unit: 'per_group' },
  { id: 'wsr', family: 't', en: 'Ranks: two dependent measures (Wilcoxon signed-rank)', zh: '秩：配对样本（Wilcoxon 符号秩检验）', effect: { symbol: 'dz', en: "Cohen's dz", zh: 'Cohen dz' }, params: ['tails', 'parent'], conventions: [0.2, 0.5, 0.8], unit: 'pairs' },
  { id: 'corr', family: 'r', en: 'Correlation: Pearson r (bivariate normal, exact)', zh: '相关：Pearson r（二元正态，精确）', effect: { symbol: 'ρ', en: 'Correlation ρ under H1', zh: 'H1 下的相关系数 ρ' }, params: ['tails', 'rho0'], conventions: [0.1, 0.3, 0.5], unit: 'pairs' },
  { id: 'anova1', family: 'F', en: 'ANOVA: one-way, between groups', zh: '方差分析：单因素组间', effect: { symbol: 'f', en: "Cohen's f", zh: 'Cohen f' }, params: ['groups'], conventions: [0.1, 0.25, 0.4], unit: 'total' },
  { id: 'anova_fixed', family: 'F', en: 'ANOVA: main effect or interaction (factorial)', zh: '方差分析：多因素主效应或交互作用', effect: { symbol: 'f', en: "Cohen's f", zh: 'Cohen f' }, params: ['df', 'groups'], conventions: [0.1, 0.25, 0.4], unit: 'total' },
  { id: 'ancova', family: 'F', en: 'ANCOVA: main effect or interaction with covariates', zh: '协方差分析：含协变量的主效应或交互作用', effect: { symbol: 'f', en: "Cohen's f", zh: 'Cohen f' }, params: ['df', 'groups', 'covariates'], conventions: [0.1, 0.25, 0.4], unit: 'total' },
  { id: 'rm_within', family: 'F', en: 'Repeated measures ANOVA: within factor', zh: '重复测量方差分析：组内因素', effect: { symbol: 'f', en: "Cohen's f", zh: 'Cohen f' }, params: ['groups', 'measurements', 'corr', 'epsilon'], conventions: [0.1, 0.25, 0.4], unit: 'total' },
  { id: 'rm_between', family: 'F', en: 'Repeated measures ANOVA: between factor', zh: '重复测量方差分析：组间因素', effect: { symbol: 'f', en: "Cohen's f", zh: 'Cohen f' }, params: ['groups', 'measurements', 'corr'], conventions: [0.1, 0.25, 0.4], unit: 'total' },
  { id: 'rm_interaction', family: 'F', en: 'Repeated measures ANOVA: within × between interaction', zh: '重复测量方差分析：组内 × 组间交互', effect: { symbol: 'f', en: "Cohen's f", zh: 'Cohen f' }, params: ['groups', 'measurements', 'corr', 'epsilon'], conventions: [0.1, 0.25, 0.4], unit: 'total' },
  { id: 'reg_r2', family: 'F', en: 'Multiple regression: R² different from zero', zh: '多元回归：R² 是否为零', effect: { symbol: 'f²', en: "Cohen's f² = R² / (1 − R²)", zh: 'Cohen f² = R² / (1 − R²)' }, params: ['predictors'], conventions: [0.02, 0.15, 0.35], unit: 'total' },
  { id: 'reg_increase', family: 'F', en: 'Multiple regression: R² increase (added predictors)', zh: '多元回归：R² 增量（新增预测变量）', effect: { symbol: 'f²', en: "Cohen's f² = ΔR² / (1 − R²full)", zh: 'Cohen f² = ΔR² / (1 − 全模型 R²)' }, params: ['predictors', 'tested'], conventions: [0.02, 0.15, 0.35], unit: 'total' },
  { id: 'reg_coef', family: 'F', en: 'Multiple regression: one coefficient (t test)', zh: '多元回归：单个回归系数（t 检验）', effect: { symbol: 'f²', en: "Cohen's f² for the coefficient (partial R² / (1 − partial R²))", zh: '该系数的 Cohen f²（偏 R² / (1 − 偏 R²)）' }, params: ['tails', 'predictors'], conventions: [0.02, 0.15, 0.35], unit: 'total' },
  { id: 'chisq', family: 'chi2', en: 'χ² test: goodness of fit or contingency table', zh: 'χ² 检验：拟合优度或列联表', effect: { symbol: 'w', en: "Cohen's w", zh: 'Cohen w' }, params: ['df'], conventions: [0.1, 0.3, 0.5], unit: 'total' },
  { id: 'prop_one', family: 'p', en: 'Proportion: one group vs a constant (exact binomial)', zh: '比例：单组与常数比较（精确二项检验）', effect: { symbol: 'p₁', en: 'Proportion under H1', zh: 'H1 下的比例' }, params: ['tails', 'p0'], conventions: null, unit: 'total' },
  { id: 'prop_two', family: 'p', en: 'Proportions: two independent groups (z test)', zh: '比例：两独立组（z 检验）', effect: { symbol: 'p₁', en: 'Proportion in group 1', zh: '第 1 组的比例' }, params: ['tails', 'ratio', 'p0'], conventions: null, unit: 'per_group' },
  { id: 'logistic', family: 'p', en: 'Logistic regression: one predictor (Wald z test)', zh: '逻辑回归：单个预测变量（Wald z 检验）', effect: { symbol: 'OR', en: 'Odds ratio: per standard deviation of X, or X = 1 against X = 0', zh: '比值比：X 每增加一个标准差，或 X = 1 与 X = 0 相比' }, params: ['tails', 'p0', 'xdist', 'xshare', 'xr2'], conventions: null, unit: 'total' },
];

export const testInfo = (id: TestId) => TESTS.find((t) => t.id === id)!;

export const FAMILIES: { id: TestInfo['family']; en: string; zh: string }[] = [
  { id: 't', en: 'Means (t tests and rank tests)', zh: '均值（t 检验与秩检验）' },
  { id: 'F', en: 'ANOVA and regression (F tests)', zh: '方差分析与回归（F 检验）' },
  { id: 'r', en: 'Correlation', zh: '相关' },
  { id: 'chi2', en: 'Frequencies (χ² tests)', zh: '频数（χ² 检验）' },
  { id: 'p', en: 'Proportions and logistic regression', zh: '比例与逻辑回归' },
];
