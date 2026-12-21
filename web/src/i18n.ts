// Interface strings. English and Simplified Chinese.
import { useSyncExternalStore } from 'react';

export type Lang = 'en' | 'zh';

const en = {
  appName: 'Powersmith',
  color: 'Colour',
  auto: 'Auto',
  hexColor: 'Hex',
  confirm: 'Confirm',
  saved: 'Saved',
  saving: 'Saving…',
  saveFailed: 'Not saved',
  calculations: 'Calculations',
  newCalc: 'New calculation',
  untitled: 'New calculation',
  rename: 'Rename',
  duplicate: 'Duplicate',
  delete: 'Delete',
  more: 'More',
  cancel: 'Cancel',
  close: 'Close',
  apply: 'Use',
  copy: 'Copy',
  copied: 'Copied',
  undo: 'Undo',
  redo: 'Redo',
  deleteQ: 'Delete “{name}”?',
  deleteBody: 'It moves to the trash folder inside the data folder.',
  undoHint: 'You can undo this with ⌘Z / Ctrl+Z.',
  dataFolder: 'Data folder',
  connectAI: 'Connect AI',
  changedElsewhere: 'Updated with changes made elsewhere.',
  conflict: 'This calculation was changed elsewhere. Showing the latest version.',
  savedTo: 'Saved to {path}',
  showInFolder: 'Show in folder',
  // Inputs
  input: 'Input',
  test: 'Test',
  analysis: 'Analysis',
  apriori: 'Sample size',
  posthoc: 'Power',
  sensitivity: 'Effect size',
  aprioriHint: 'A priori: how many participants are needed',
  posthocHint: 'Post hoc: the power of a given sample',
  sensitivityHint: 'Sensitivity: the smallest effect a sample can detect',
  tails: 'Tails',
  oneTail: 'One',
  twoTails: 'Two',
  effectSize: 'Effect size',
  determine: 'From data…',
  small: 'small',
  medium: 'medium',
  large: 'large',
  alpha: 'α (error probability)',
  targetPower: 'Power (1 − β)',
  nPerGroup: 'n per group (n₁)',
  nTotal: 'Total sample size N',
  nPairs: 'Number of pairs N',
  ratio: 'Allocation n₂/n₁',
  groups: 'Number of groups',
  numDf: 'Numerator df',
  chiDf: 'df',
  measurements: 'Number of measurements',
  corr: 'Correlation among measures',
  epsilon: 'Nonsphericity correction ε',
  predictors: 'Number of predictors',
  tested: 'Predictors tested',
  p0One: 'Proportion under H0 (p₀)',
  p0Two: 'Proportion in group 2 (p₂)',
  p1One: 'Proportion under H1 (p₁)',
  p1Two: 'Proportion in group 1 (p₁)',
  rho: 'Correlation ρ (H1)',
  rho0: 'Correlation ρ₀ (H0)',
  parent: 'Parent distribution',
  pNormal: 'Normal',
  pLogistic: 'Logistic',
  pLaplace: 'Laplace',
  pMin: 'Min. A.R.E.',
  notes: 'Notes',
  notesHint: 'Where the effect size comes from (a pilot study, a meta-analysis…)',
  // Results
  result: 'Result',
  requiredTotal: 'Total sample size',
  requiredN: 'Sample size',
  requiredPairs: 'Pairs',
  perGroup: '{n} per group',
  groupSizes: 'n₁ = {n1}, n₂ = {n2}',
  actualPower: 'Actual power',
  power: 'Power',
  detectable: 'Smallest detectable effect',
  critical: 'Critical {stat}',
  df: 'df',
  ncp: 'Noncentrality',
  dropout: 'Expected dropout',
  recruit: 'Recruit {n}',
  recruitGroups: 'Recruit {n1} + {n2} = {n}',
  report: 'Report text',
  reportHint: 'For a methods section, preregistration or ethics application.',
  exportReport: 'Save text',
  exportCsv: 'Power table (CSV)',
  exportSvg: 'Chart (SVG)',
  powerCurve: 'Power by sample size',
  effectCurve: 'Power by effect size',
  distributions: 'Distributions',
  h0: 'H0',
  h1: 'H1',
  targetLine: 'target',
  cannot: 'Cannot calculate',
  sizeWord: '{word} effect (Cohen)',
  // Effect dialog
  effectTitle: 'Effect size from data',
  fromMeans: 'Two group means',
  fromPaired: 'Paired measures',
  fromDiff: 'Mean and SD of the differences',
  fromGroupMeans: 'Group means',
  fromEta2: 'η² or partial η²',
  fromR2: 'R²',
  fromR2Inc: 'R² increase',
  fromProps: 'Expected proportions',
  fromTable: 'Contingency table',
  fromV: 'Cramér’s V',
  fromR: 'Correlation r',
  fromOr: 'Odds ratio',
  mean: 'Mean',
  sd: 'SD',
  group: 'Group {n}',
  commonSd: 'Common SD within groups',
  meanDiff: 'Mean of the differences',
  sdDiff: 'SD of the differences',
  corrMeasures: 'Correlation between measures',
  r2Full: 'R² of the full model',
  r2Reduced: 'R² without the tested predictors',
  h0Props: 'H0 proportions (comma-separated)',
  h1Props: 'H1 proportions (comma-separated)',
  tableHint: 'Expected counts or proportions under H1, one row per line, values separated by commas',
  rows: 'Rows',
  cols: 'Columns',
  addGroup: 'Add group',
  resultEffect: 'Effect size',
  // AI
  aiTitle: 'Connect an AI assistant',
  aiIntro: 'Powersmith includes an MCP server. Assistants such as Claude can choose the right test, work out the effect size from what you know, calculate the sample size and write the report paragraph, and save calculations here for you to check.',
  claudeDesktop: 'Claude Desktop',
  claudeDesktopHint: 'Settings → Developer → Edit Config, add:',
  claudeCode: 'Claude Code',
  tryAsking: 'Try asking',
  aiExample: '“I’m comparing two teaching methods; earlier studies found a mean difference of 5 points with SD 12. How many students do I need per group for 90% power? I expect 15% dropout.”',
  keys: '↑ ↓ change numbers · ⌘Z undo',
};

type Dict = typeof en;
export type Key = keyof Dict;

const zh: Dict = {
  appName: 'Powersmith',
  color: '颜色',
  auto: '自动',
  hexColor: '十六进制',
  confirm: '确定',
  saved: '已保存',
  saving: '正在保存…',
  saveFailed: '未保存',
  calculations: '计算',
  newCalc: '新建计算',
  untitled: '新的计算',
  rename: '重命名',
  duplicate: '复制',
  delete: '删除',
  more: '更多',
  cancel: '取消',
  close: '关闭',
  apply: '使用',
  copy: '复制',
  copied: '已复制',
  undo: '撤销',
  redo: '重做',
  deleteQ: '删除“{name}”？',
  deleteBody: '会移到数据文件夹里的回收站。',
  undoHint: '可以用 ⌘Z / Ctrl+Z 撤销。',
  dataFolder: '数据文件夹',
  connectAI: '连接 AI',
  changedElsewhere: '已同步在别处做的修改。',
  conflict: '这个计算已在别处被修改，现在显示的是最新版本。',
  savedTo: '已保存到 {path}',
  showInFolder: '在文件夹中显示',
  input: '输入',
  test: '检验',
  analysis: '分析',
  apriori: '样本量',
  posthoc: '功效',
  sensitivity: '效应量',
  aprioriHint: '先验分析：需要多少被试',
  posthocHint: '事后分析：给定样本的功效',
  sensitivityHint: '敏感性分析：给定样本能检测到的最小效应',
  tails: '尾数',
  oneTail: '单侧',
  twoTails: '双侧',
  effectSize: '效应量',
  determine: '从数据计算…',
  small: '小',
  medium: '中',
  large: '大',
  alpha: 'α（错误概率）',
  targetPower: '功效（1 − β）',
  nPerGroup: '每组人数 n₁',
  nTotal: '总样本量 N',
  nPairs: '配对数 N',
  ratio: '分配比例 n₂/n₁',
  groups: '组数',
  numDf: '分子自由度',
  chiDf: '自由度',
  measurements: '测量次数',
  corr: '重复测量间的相关',
  epsilon: '非球形校正 ε',
  predictors: '预测变量个数',
  tested: '被检验的预测变量个数',
  p0One: 'H0 下的比例 p₀',
  p0Two: '第 2 组的比例 p₂',
  p1One: 'H1 下的比例 p₁',
  p1Two: '第 1 组的比例 p₁',
  rho: '相关系数 ρ（H1）',
  rho0: '相关系数 ρ₀（H0）',
  parent: '母体分布',
  pNormal: '正态',
  pLogistic: 'Logistic',
  pLaplace: 'Laplace',
  pMin: '最小 A.R.E.',
  notes: '备注',
  notesHint: '效应量的来源（预实验、元分析……）',
  result: '结果',
  requiredTotal: '总样本量',
  requiredN: '样本量',
  requiredPairs: '配对数',
  perGroup: '每组 {n} 人',
  groupSizes: 'n₁ = {n1}，n₂ = {n2}',
  actualPower: '实际功效',
  power: '功效',
  detectable: '可检测的最小效应',
  critical: '临界 {stat}',
  df: '自由度',
  ncp: '非中心参数',
  dropout: '预计流失率',
  recruit: '需招募 {n} 人',
  recruitGroups: '需招募 {n1} + {n2} = {n} 人',
  report: '报告文字',
  reportHint: '可用于论文方法部分、预注册或伦理申请。',
  exportReport: '保存文字',
  exportCsv: '功效表（CSV）',
  exportSvg: '图（SVG）',
  powerCurve: '功效随样本量变化',
  effectCurve: '功效随效应量变化',
  distributions: '分布',
  h0: 'H0',
  h1: 'H1',
  targetLine: '目标',
  cannot: '无法计算',
  sizeWord: '{word}效应（Cohen）',
  effectTitle: '从数据计算效应量',
  fromMeans: '两组均值',
  fromPaired: '配对测量',
  fromDiff: '差值的均值和标准差',
  fromGroupMeans: '各组均值',
  fromEta2: 'η² 或偏 η²',
  fromR2: 'R²',
  fromR2Inc: 'R² 增量',
  fromProps: '预期比例',
  fromTable: '列联表',
  fromV: 'Cramér V',
  fromR: '相关系数 r',
  fromOr: '优势比',
  mean: '均值',
  sd: '标准差',
  group: '第 {n} 组',
  commonSd: '组内共同标准差',
  meanDiff: '差值的均值',
  sdDiff: '差值的标准差',
  corrMeasures: '两次测量间的相关',
  r2Full: '全模型 R²',
  r2Reduced: '不含被检验变量时的 R²',
  h0Props: 'H0 下的比例（逗号分隔）',
  h1Props: 'H1 下的比例（逗号分隔）',
  tableHint: 'H1 下的预期频数或比例，每行一行，数值用逗号分隔',
  rows: '行数',
  cols: '列数',
  addGroup: '添加一组',
  resultEffect: '效应量',
  aiTitle: '连接 AI 助手',
  aiIntro: 'Powersmith 内置 MCP 服务器。Claude 等 AI 助手可以帮你选对检验、根据已知信息算出效应量、计算样本量并写出报告段落，还能把计算保存到这里供你核对。',
  claudeDesktop: 'Claude Desktop',
  claudeDesktopHint: '设置 → 开发者 → 编辑配置，加入：',
  claudeCode: 'Claude Code',
  tryAsking: '可以这样说',
  aiExample: '“我要比较两种教学方法，以往研究发现平均相差 5 分、标准差 12。要达到 90% 的功效，每组需要多少学生？预计有 15% 的流失。”',
  keys: '↑ ↓ 调整数值 · ⌘Z 撤销',
};

const dicts: Record<Lang, Dict> = { en, zh };

function initial(): Lang {
  try {
    const saved = localStorage.getItem('powersmith.lang');
    if (saved === 'en' || saved === 'zh') return saved;
  } catch {
    /* storage may be unavailable */
  }
  return typeof navigator !== 'undefined' && /^zh/i.test(navigator.language) ? 'zh' : 'en';
}

let current: Lang = initial();
const listeners = new Set<() => void>();

export function setLang(l: Lang) {
  current = l;
  try {
    localStorage.setItem('powersmith.lang', l);
  } catch {
    /* ignore */
  }
  document.documentElement.lang = l === 'zh' ? 'zh-CN' : 'en';
  listeners.forEach((f) => f());
}

export function getLang(): Lang {
  return current;
}

export function useLang(): Lang {
  return useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => current,
  );
}

export function t(key: Key, vars?: Record<string, string | number>): string {
  let s = dicts[current][key] ?? en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}

/** Message of an error from the service or core, in the current language. */
export function errText(e: unknown): string {
  const x = e as { zh?: string; message?: string };
  return (current === 'zh' ? x?.zh : undefined) ?? x?.message ?? String(e);
}

/** A {en, zh} message in the current language. */
export function loc(m: { en: string; zh: string }): string {
  return current === 'zh' ? m.zh : m.en;
}
