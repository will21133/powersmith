// A paragraph for a methods section, preregistration or ethics application, in APA style.
import type { Inputs, Result } from './power.ts';
import { calculate, powerCurve, twoGroup } from './power.ts';
import { asUserError } from './model.ts';
import { testInfo } from './tests.ts';
export { NAMES as TEST_SENTENCE_NAMES };

/** APA: no leading zero for values that cannot exceed 1 (α, power, r, proportions). */
const p = (v: number, d = 2) => {
  const s = v.toFixed(d);
  return s.replace(/^0\./, '.').replace(/^-0\./, '−.');
};
const num = (v: number, d = 2) => v.toFixed(d).replace(/^-/, '−');
const effectText = (r: Result) => {
  const info = testInfo(r.inputs.test);
  const e = r.effect;
  switch (r.inputs.test) {
    case 'corr':
      return `ρ = ${p(e)}${r.inputs.rho0 ? ` (H0: ρ = ${p(r.inputs.rho0)})` : ''}`;
    case 'prop_one':
      return `p₁ = ${p(e, 3)} vs p₀ = ${p(r.inputs.p0, 3)}`;
    case 'prop_two':
      return `p₁ = ${p(e, 3)} vs p₂ = ${p(r.inputs.p0, 3)}`;
    case 'reg_r2':
    case 'reg_increase':
    case 'reg_coef':
      return `f² = ${num(e, 3)}`;
    default:
      return `${info.effect.symbol} = ${num(e)}`;
  }
};

/** How each test is named in a sentence. */
const NAMES: Record<Result['inputs']['test'], [string, string]> = {
  t_ind: ['independent-samples t test', '独立样本 t 检验'],
  t_paired: ['paired-samples t test', '配对样本 t 检验'],
  t_one: ['one-sample t test', '单样本 t 检验'],
  wmw: ['Mann–Whitney U test', 'Mann–Whitney U 检验'],
  wsr: ['Wilcoxon signed-rank test', 'Wilcoxon 符号秩检验'],
  corr: ['test of a Pearson correlation (exact, bivariate normal model)', 'Pearson 相关检验（精确，二元正态模型）'],
  anova1: ['one-way between-groups ANOVA', '单因素组间方差分析'],
  anova_fixed: ['factorial ANOVA (main effect or interaction)', '多因素方差分析（主效应或交互作用）'],
  rm_within: ['repeated measures ANOVA (within-subjects factor)', '重复测量方差分析（组内因素）'],
  rm_between: ['repeated measures ANOVA (between-subjects factor)', '重复测量方差分析（组间因素）'],
  rm_interaction: ['repeated measures ANOVA (within × between interaction)', '重复测量方差分析（组内 × 组间交互）'],
  reg_r2: ['multiple regression (test of R² = 0)', '多元回归（检验 R² = 0）'],
  reg_increase: ['multiple regression (test of an R² increase)', '多元回归（检验 R² 增量）'],
  reg_coef: ['multiple regression (t test of a single coefficient)', '多元回归（单个回归系数的 t 检验）'],
  ancova: ['ANCOVA (main effect or interaction)', '协方差分析（主效应或交互作用）'],
  chisq: ['χ² test', 'χ² 检验'],
  prop_one: ['exact binomial test of one proportion', '单样本比例的精确二项检验'],
  logistic: ['Wald test of one coefficient in a logistic regression', '逻辑回归单个系数的 Wald 检验'],
  prop_two: ['z test of two independent proportions', '两独立样本比例的 z 检验'],
};

function designText(r: Result, zh: boolean): string {
  const i = r.inputs;
  const noTails = i.test === 'chisq' || i.test === 'ancova' || i.test.startsWith('anova') || i.test.startsWith('rm_') || i.test === 'reg_r2' || i.test === 'reg_increase';
  // Chinese: a space between Chinese and a following Latin or Greek word (双侧 Pearson)
  const tails = noTails ? '' : zh ? (i.tails === 2 ? '双侧' : '单侧') + (/^[A-Za-zχα-ω]/.test(NAMES[i.test][1]) ? ' ' : '') : i.tails === 2 ? 'two-tailed ' : 'one-tailed ';
  const name = NAMES[i.test][zh ? 1 : 0];
  const extra: string[] = [];
  if (i.test === 'anova1' || i.test === 'anova_fixed' || i.test.startsWith('rm_')) extra.push(zh ? `${i.groups} 组` : `${i.groups} group${i.groups > 1 ? 's' : ''}`);
  if (i.test === 'anova_fixed') extra.push(zh ? `分子自由度 ${i.df}` : `numerator df = ${i.df}`);
  if (i.test.startsWith('rm_')) {
    extra.push(zh ? `${i.measurements} 次测量` : `${i.measurements} measurements`);
    extra.push(zh ? `测量间相关 ${p(i.corr)}` : `correlation among measures = ${p(i.corr)}`);
    if (i.test !== 'rm_between') extra.push(zh ? `非球形校正 ε = ${p(i.epsilon)}` : `nonsphericity correction ε = ${p(i.epsilon)}`);
  }
  if (i.test === 'ancova') extra.push(zh ? `${i.groups} 组，分子自由度 ${i.df}，${i.covariates} 个协变量` : `${i.groups} groups, numerator df = ${i.df}, ${i.covariates} covariate${i.covariates > 1 ? 's' : ''}`);
  if (i.test.startsWith('reg_')) extra.push(zh ? `共 ${i.predictors} 个预测变量${i.test === 'reg_increase' ? `，检验其中 ${i.tested} 个` : ''}` : `${i.predictors} predictors${i.test === 'reg_increase' ? `, ${i.tested} tested` : ''}`);
  if (i.test === 'logistic') {
    if (i.xdist === 'normal') extra.push(zh ? `X 服从正态分布，X 取均值时事件概率 ${p(i.p0)}` : `normally distributed X, event probability ${p(i.p0)} at its mean`);
    else extra.push(zh ? `X 为二分类，X = 1 占 ${p(i.xshare)}，X = 0 时事件概率 ${p(i.p0)}` : `binary X with ${p(i.xshare)} at X = 1, event probability ${p(i.p0)} at X = 0`);
    if (i.xr2) extra.push(zh ? `X 与其他预测变量的 R² = ${p(i.xr2)}` : `R² of X with the other predictors = ${p(i.xr2)}`);
  }
  if (i.test === 'chisq') extra.push(`df = ${i.df}`);
  if (twoGroup(i.test) && i.ratio !== 1) extra.push(zh ? `分配比例 n₂/n₁ = ${i.ratio}` : `allocation ratio n₂/n₁ = ${i.ratio}`);
  if (i.test === 'wmw' || i.test === 'wsr') extra.push(zh ? `A.R.E. 方法，${i.parent === 'min_are' ? '最小 A.R.E.' : `${i.parent} 分布`}` : `A.R.E. method, ${i.parent === 'min_are' ? 'minimum A.R.E.' : `${i.parent} parent distribution`}`);
  if (!extra.length) return `${tails}${name}`;
  const list = extra.join(zh ? '，' : ', ');
  // Put the details inside a closing bracket the name already has, instead of a second pair
  if (name.endsWith(')')) return `${tails}${name.slice(0, -1)}; ${list})`;
  if (name.endsWith('）')) return `${tails}${name.slice(0, -1)}；${list}）`;
  return zh ? `${tails}${name}（${list}）` : `${tails}${name} (${list})`;
}

function sizeText(r: Result, zh: boolean): string {
  const s = r.sizes;
  const info = testInfo(r.inputs.test);
  if (s.n2 !== undefined) return zh ? `总样本量 N = ${s.total}（第 1 组 ${s.n1} 人，第 2 组 ${s.n2} 人）` : `a total sample size of N = ${s.total} (n₁ = ${s.n1}, n₂ = ${s.n2})`;
  if (info.unit === 'pairs') return zh ? `样本量 N = ${s.total}${r.inputs.test === 'corr' ? '' : ' 对'}` : `a sample size of N = ${s.total}${r.inputs.test === 'corr' ? '' : ' pairs'}`;
  if ((r.inputs.test === 'anova1' || r.inputs.test === 'anova_fixed' || r.inputs.test.startsWith('rm_')) && r.inputs.groups > 1 && s.total % r.inputs.groups === 0)
    return zh ? `总样本量 N = ${s.total}（每组 ${s.total / r.inputs.groups} 人）` : `a total sample size of N = ${s.total} (${s.total / r.inputs.groups} per group)`;
  return zh ? `样本量 N = ${s.total}` : `a sample size of N = ${s.total}`;
}

/** "a" or "an" before the design name. */
const art = (s: string) => (/^(ANCOVA|ANOVA|[aei])/.test(s) ? 'an' : 'a');

/** A space after 对 when the design name starts with a Latin or Greek letter. */
const zs = (s: string) => (/^[A-Za-zχα-ω]/.test(s) ? ` ${s}` : s);

/** All inputs and outputs, like G*Power's protocol, for an appendix or a lab notebook. */
export function protocolText(r: Result, lang: 'en' | 'zh', version: string): string {
  const zh = lang === 'zh';
  const i = r.inputs;
  const info = testInfo(i.test);
  const L = (en: string, cn: string) => (zh ? cn : en);
  const kind = { apriori: L('A priori: compute required sample size', '先验：计算所需样本量'), posthoc: L('Post hoc: compute achieved power', '事后：计算功效'), sensitivity: L('Sensitivity: compute required effect size', '敏感性：计算可检测的效应量') }[i.analysis];
  const rows: [string, string][] = [];
  rows.push([L('Test', '检验'), `${zh ? info.zh : info.en}`]);
  rows.push([L('Analysis', '分析'), kind]);
  const inputs: [string, string][] = [];
  if (info.params.includes('tails')) inputs.push([L('Tails', '尾数'), i.tails === 2 ? L('Two', '双侧') : L('One', '单侧')]);
  if (i.analysis !== 'sensitivity') inputs.push([`${L('Effect size', '效应量')} ${info.effect.symbol}`, String(i.effect)]);
  inputs.push(['α', String(i.alpha)]);
  if (i.analysis !== 'posthoc') inputs.push([L('Power (1 − β)', '功效（1 − β）'), String(i.power)]);
  if (i.analysis !== 'apriori') inputs.push([twoGroup(i.test) ? 'n₁' : 'N', String(i.n)]);
  const P: Record<string, [string, string, number | string]> = {
    ratio: ['Allocation ratio n₂/n₁', '分配比例 n₂/n₁', i.ratio],
    groups: ['Number of groups', '组数', i.groups],
    df: [i.test === 'chisq' ? 'df' : 'Numerator df', i.test === 'chisq' ? '自由度' : '分子自由度', i.df],
    measurements: ['Number of measurements', '测量次数', i.measurements],
    corr: ['Correlation among measures', '测量间相关', i.corr],
    epsilon: ['Nonsphericity correction ε', '非球形校正 ε', i.epsilon],
    predictors: ['Number of predictors', '预测变量个数', i.predictors],
    tested: ['Predictors tested', '被检验的预测变量', i.tested],
    covariates: ['Number of covariates', '协变量个数', i.covariates],
    p0: i.test === 'logistic' ? [i.xdist === 'normal' ? 'Event probability at the mean of X' : 'Event probability at X = 0', i.xdist === 'normal' ? 'X 取均值时的事件概率' : 'X = 0 时的事件概率', i.p0] : [i.test === 'prop_one' ? 'p₀' : 'p₂', i.test === 'prop_one' ? 'p₀' : 'p₂', i.p0],
    xdist: ['Distribution of X', 'X 的分布', i.xdist === 'normal' ? L('normal', '正态') : L('binary', '二分类')],
    xshare: ['Share with X = 1', 'X = 1 的比例', i.xshare],
    xr2: ['R² of X with other predictors', 'X 与其他预测变量的 R²', i.xr2],
    parent: ['Parent distribution', '母体分布', i.parent],
    rho0: ['ρ₀ (H0)', 'ρ₀（H0）', i.rho0],
  };
  for (const k of info.params) if (k !== 'tails' && !(k === 'xshare' && i.xdist === 'normal') && P[k]) inputs.push([zh ? P[k][1] : P[k][0], String(P[k][2])]);
  const pt = r.point;
  const out: [string, string][] = [];
  if (pt.ncp !== undefined) out.push([L(pt.stat === 't' ? 'Noncentrality parameter δ' : 'Noncentrality parameter λ', pt.stat === 't' ? '非中心参数 δ' : '非中心参数 λ'), pt.ncp.toFixed(6)]);
  out.push([L(`Critical ${pt.stat}`, `临界 ${pt.stat}`), pt.critical.map((c) => (pt.stat === 'x' ? String(c) : c.toFixed(6))).join(', ')]);
  if (pt.df) out.push([L('Degrees of freedom', '自由度'), pt.df.filter((v) => v !== undefined).map((v) => (Number.isInteger(v) ? String(v) : v!.toFixed(4))).join(', ')]);
  if (i.analysis === 'sensitivity') out.push([`${L('Effect size', '效应量')} ${info.effect.symbol}`, r.effect.toFixed(6)]);
  if (r.sizes.n2 !== undefined) {
    out.push(['n₁', String(r.sizes.n1)]);
    out.push(['n₂', String(r.sizes.n2)]);
  }
  out.push([L('Total sample size', '总样本量'), String(r.sizes.total)]);
  out.push([i.analysis === 'apriori' ? L('Actual power', '实际功效') : L('Power (1 − β)', '功效（1 − β）'), r.power.toFixed(7)]);
  if (r.recruit) out.push([L(`To recruit (dropout ${Math.round(i.dropout * 100)}%)`, `需招募（流失率 ${Math.round(i.dropout * 100)}%）`), r.recruit.n2 !== undefined ? `${r.recruit.n1} + ${r.recruit.n2} = ${r.recruit.total}` : String(r.recruit.total)]);
  const w = Math.max(...[...rows, ...inputs, ...out].map(([k]) => k.length));
  const fmtRows = (xs: [string, string][]) => xs.map(([k, v]) => `  ${k.padEnd(w)}  ${v}`).join('\n');
  return [
    `Powersmith ${version}`,
    ...rows.map(([k, v]) => `${k}: ${v}`),
    L('Input:', '输入：'),
    fmtRows(inputs),
    L('Output:', '输出：'),
    fmtRows(out),
  ].join('\n');
}

function dropoutText(r: Result, zh: boolean): string {
  const rc = r.recruit;
  if (!rc) return '';
  const pct = Math.round(r.inputs.dropout * 100);
  if (rc.n2 !== undefined) return zh ? `考虑到约 ${pct}% 的流失，计划招募 ${rc.total} 人（第 1 组 ${rc.n1} 人，第 2 组 ${rc.n2} 人）。` : ` Allowing for ${pct}% dropout, ${rc.total} participants will be recruited (n₁ = ${rc.n1}, n₂ = ${rc.n2}).`;
  const per = (r.inputs.test === 'anova1' || r.inputs.test === 'anova_fixed' || r.inputs.test.startsWith('rm_')) && r.inputs.groups > 1 ? rc.total / r.inputs.groups : 0;
  return zh ? `考虑到约 ${pct}% 的流失，计划招募 ${rc.total} 人${per ? `（每组 ${per} 人）` : ''}。` : ` Allowing for ${pct}% dropout, ${rc.total} participants will be recruited${per ? ` (${per} per group)` : ''}.`;
}

export function reportText(r: Result, lang: 'en' | 'zh', version: string): string {
  const zh = lang === 'zh';
  const i = r.inputs;
  const tool = `Powersmith ${version}`;
  const design = designText(r, zh);
  if (i.analysis === 'apriori') {
    return zh
      ? `使用 ${tool} 对${zs(design)}进行先验功效分析。设 α = ${p(i.alpha)}、目标功效为 ${p(i.power)}、预期效应量 ${effectText(r)}，所需${sizeText(r, true)}，实际功效为 ${p(r.power, 3)}。${dropoutText(r, true)}`
      : `An a priori power analysis was conducted in ${tool} for ${art(design)} ${design}. With α = ${p(i.alpha)}, a target power of ${p(i.power)} and an expected effect size of ${effectText(r)}, ${sizeText(r, false)} is required, giving an actual power of ${p(r.power, 3)}.${dropoutText(r, false)}`;
  }
  if (i.analysis === 'posthoc') {
    return zh
      ? `使用 ${tool} 对${zs(design)}进行功效分析。在${sizeText(r, true)}、α = ${p(i.alpha)} 的条件下，检测效应量 ${effectText(r)} 的功效为 ${p(r.power, 3)}。`
      : `A power analysis in ${tool} for ${art(design)} ${design} showed that, with ${sizeText(r, false)} and α = ${p(i.alpha)}, the power to detect an effect of ${effectText(r)} is ${p(r.power, 3)}.`;
  }
  return zh
    ? `使用 ${tool} 对${zs(design)}进行敏感性分析。在${sizeText(r, true)}、α = ${p(i.alpha)} 的条件下，以 ${p(i.power)} 的功效可检测到的最小效应量为 ${effectText(r)}。`
    : `A sensitivity analysis in ${tool} for ${art(design)} ${design} showed that, with ${sizeText(r, false)} and α = ${p(i.alpha)}, the smallest effect detectable with a power of ${p(i.power)} is ${effectText(r)}.`;
}

/** The result as a CSV table of power against sample size. */
export function curveCsv(inputs: Inputs): string {
  let r;
  try {
    r = calculate(inputs);
  } catch (e) {
    throw asUserError(e);
  }
  const n = r.sizes.n1;
  const rows = powerCurve({ ...inputs, effect: r.effect }, Math.max(2, Math.floor(n / 4)), Math.ceil(n * 2), 80);
  const two = twoGroup(inputs.test);
  const head = two ? 'n1,n2,total_N,power' : 'total_N,power';
  return [head, ...rows.map((p) => (two ? `${p.n},${p.total - p.n},${p.total},${p.power.toFixed(6)}` : `${p.total},${p.power.toFixed(6)}`))].join('\r\n') + '\r\n';
}
