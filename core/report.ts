// A paragraph for a methods section, preregistration or ethics application, in APA style.
import type { Result } from './power.ts';
import { twoGroup } from './power.ts';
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
  chisq: ['χ² test', 'χ² 检验'],
  prop_one: ['exact binomial test of one proportion', '单样本比例的精确二项检验'],
  prop_two: ['z test of two independent proportions', '两独立样本比例的 z 检验'],
};

function designText(r: Result, zh: boolean): string {
  const i = r.inputs;
  const tails = i.test === 'chisq' || i.test.startsWith('anova') || i.test.startsWith('rm_') || i.test.startsWith('reg_') ? '' : zh ? (i.tails === 2 ? '双侧' : '单侧') : i.tails === 2 ? 'two-tailed ' : 'one-tailed ';
  const name = NAMES[i.test][zh ? 1 : 0];
  const extra: string[] = [];
  if (i.test === 'anova1' || i.test === 'anova_fixed' || i.test.startsWith('rm_')) extra.push(zh ? `${i.groups} 组` : `${i.groups} group${i.groups > 1 ? 's' : ''}`);
  if (i.test === 'anova_fixed') extra.push(zh ? `分子自由度 ${i.df}` : `numerator df = ${i.df}`);
  if (i.test.startsWith('rm_')) {
    extra.push(zh ? `${i.measurements} 次测量` : `${i.measurements} measurements`);
    extra.push(zh ? `测量间相关 ${p(i.corr)}` : `correlation among measures = ${p(i.corr)}`);
    if (i.test !== 'rm_between') extra.push(zh ? `非球形校正 ε = ${p(i.epsilon)}` : `nonsphericity correction ε = ${p(i.epsilon)}`);
  }
  if (i.test.startsWith('reg_')) extra.push(zh ? `共 ${i.predictors} 个预测变量${i.test === 'reg_increase' ? `，检验其中 ${i.tested} 个` : ''}` : `${i.predictors} predictors${i.test === 'reg_increase' ? `, ${i.tested} tested` : ''}`);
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

export function reportText(r: Result, lang: 'en' | 'zh', version: string): string {
  const zh = lang === 'zh';
  const i = r.inputs;
  const tool = `Powersmith ${version}`;
  const design = designText(r, zh);
  if (i.analysis === 'apriori') {
    return zh
      ? `使用 ${tool} 对${design}进行先验功效分析。设 α = ${p(i.alpha)}、目标功效为 ${p(i.power)}、预期效应量 ${effectText(r)}，所需${sizeText(r, true)}，实际功效为 ${p(r.power, 3)}。`
      : `An a priori power analysis was conducted in ${tool} for a ${design}. With α = ${p(i.alpha)}, a target power of ${p(i.power)} and an expected effect size of ${effectText(r)}, ${sizeText(r, false)} is required, giving an actual power of ${p(r.power, 3)}.`;
  }
  if (i.analysis === 'posthoc') {
    return zh
      ? `使用 ${tool} 对${design}进行事后功效分析。在${sizeText(r, true)}、α = ${p(i.alpha)} 的条件下，检测效应量 ${effectText(r)} 的功效为 ${p(r.power, 3)}。`
      : `A post hoc power analysis in ${tool} for a ${design} showed that, with ${sizeText(r, false)} and α = ${p(i.alpha)}, the power to detect an effect of ${effectText(r)} was ${p(r.power, 3)}.`;
  }
  return zh
    ? `使用 ${tool} 对${design}进行敏感性分析。在${sizeText(r, true)}、α = ${p(i.alpha)} 的条件下，以 ${p(i.power)} 的功效可检测到的最小效应量为 ${effectText(r)}。`
    : `A sensitivity analysis in ${tool} for a ${design} showed that, with ${sizeText(r, false)} and α = ${p(i.alpha)}, the smallest effect detectable with a power of ${p(i.power)} is ${effectText(r)}.`;
}
