// Powersmith MCP server: power analysis and sample size planning for AI assistants.
// The assistant picks the test, works out the effect size from what the user knows,
// calculates, and can save the calculation so the user sees it in the app.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { join } from 'node:path';
import { APP_VERSION, UserError, asUserError, emptyProject, inputsSchema, type Project } from '../core/model.ts';
import { calculate, effectCurve, powerCurve, TEST_IDS, twoGroup, type Inputs, type Result } from '../core/power.ts';
import { TESTS, testInfo } from '../core/tests.ts';
import { protocolText, reportText } from '../core/report.ts';
import * as E from '../core/effect.ts';
import { Store } from '../app/store.ts';

const TEST_LIST = TESTS.map((t) => `${t.id}: ${t.en} [effect ${t.effect.symbol}${t.params.length ? `; ${t.params.join(', ')}` : ''}]`).join('\n');

export function createMcpServer(store: Store): McpServer {
  const server = new McpServer(
    { name: 'powersmith', version: APP_VERSION },
    {
      instructions:
        'Powersmith does power analysis and sample size planning (like G*Power). Flow: pick the test that matches the planned analysis (list_tests) → get the effect size from what the user knows (effect_size: from means and SDs, η², R², proportions, a contingency table, an odds ratio; or Cohen\'s conventions as a last resort, saying so) → calculate (a priori: required N; post hoc: power at a given N; sensitivity: smallest detectable effect) → optionally power_table to show how power changes with N, and dropout_rate to plan recruitment → give the user the report text. save_calculation puts it in the Powersmith app. Explain assumptions (one- vs two-tailed, equal groups, correlation among repeated measures).',
    },
  );
  const ok = (data: unknown) => ({ content: [{ type: 'text' as const, text: typeof data === 'string' ? data : JSON.stringify(data, null, 1) }] });
  const fail = (e: unknown) => {
    const err = asUserError(e);
    return { isError: true, content: [{ type: 'text' as const, text: err instanceof UserError ? (err.message === 'Project not found.' ? 'Calculation not found. Call list_saved to see the ids.' : err.message) : `Unexpected error: ${(err as Error)?.message ?? err}` }] };
  };
  const wrap =
    <A,>(fn: (a: A) => Promise<unknown> | unknown) =>
    async (a: A) => {
      try {
        return ok(await fn(a));
      } catch (e) {
        return fail(e);
      }
    };

  const inputShape = {
    test: z.enum(TEST_IDS).describe('Test id from list_tests'),
    analysis: z.enum(['apriori', 'posthoc', 'sensitivity']).optional().describe('apriori (default): required sample size; posthoc: power at n; sensitivity: smallest effect detectable at n'),
    effect: z.number().optional().describe("Effect size: d (t tests, rank tests), dz (paired), ρ (correlation), f (ANOVA), f² (regression), w (χ²), OR (logistic: odds ratio per SD of a normal X, or X = 1 vs X = 0), or p1 (proportions). Not needed for sensitivity."),
    alpha: z.number().optional().describe('Default 0.05'),
    power: z.number().optional().describe('Target power (default 0.80)'),
    tails: z.union([z.literal(1), z.literal(2)]).optional().describe('Default 2'),
    n: z.number().optional().describe('Sample size for posthoc and sensitivity: for two-group tests (t_ind, wmw, prop_two) this is n1, the first group (n2 = ratio × n1); otherwise the total N'),
    ratio: z.number().optional().describe('Two-group tests: n2 / n1 (default 1)'),
    groups: z.number().optional().describe('ANOVA, ANCOVA and repeated measures: number of groups (required for these tests; 1 for a purely within-subjects design)'),
    df: z.number().optional().describe('anova_fixed and ancova: numerator df of the effect (e.g. groups − 1 for a main effect); chisq: df of the test'),
    measurements: z.number().optional().describe('Repeated measures: number of measurements (required)'),
    corr: z.number().optional().describe('Repeated measures: correlation among measures (default 0.5)'),
    epsilon: z.number().optional().describe('Repeated measures: nonsphericity correction ε (default 1)'),
    predictors: z.number().optional().describe('Regression: total number of predictors'),
    tested: z.number().optional().describe('reg_increase: number of predictors tested'),
    covariates: z.number().optional().describe('ancova: number of covariates'),
    p0: z.number().optional().describe('prop_one: proportion under H0; prop_two: proportion in group 2; logistic: probability of the event at the mean of X (normal X) or at X = 0 (binary X)'),
    xdist: z.enum(['normal', 'binary']).optional().describe('logistic: distribution of the predictor (default normal)'),
    xshare: z.number().optional().describe('logistic with binary X: share of people with X = 1 (default 0.5)'),
    xr2: z.number().optional().describe('logistic: R² of X with the other predictors (default 0)'),
    parent: z.enum(['normal', 'logistic', 'laplace', 'min_are']).optional().describe('Rank tests: parent distribution (default normal)'),
    rho0: z.number().optional().describe('Correlation under H0 (default 0)'),
    dropout_rate: z.number().min(0).optional().describe('Expected dropout, e.g. 0.15: adds the numbers to recruit (and is saved with the calculation)'),
  };
  type Raw = Partial<Inputs> & { test: Inputs['test'] };
  /** Inputs that must be given for this test and analysis (no silent defaults for these). */
  const required = (a: Record<string, unknown>, by?: 'n' | 'effect'): string[] => {
    const t = a.test as Inputs['test'];
    const an = (a.analysis as string) ?? 'apriori';
    const need: string[] = [];
    if (by === 'n') need.push('effect');
    else if (by === 'effect') need.push('n');
    else {
      if (an !== 'sensitivity') need.push('effect');
      if (an !== 'apriori') need.push('n');
    }
    if (['anova1', 'anova_fixed', 'ancova', 'rm_within', 'rm_between', 'rm_interaction'].includes(t)) need.push('groups');
    // ANCOVA: df defaults to groups − 1 (the main effect of group), stated in "assumed"
    if (t === 'chisq' || t === 'anova_fixed' || (t === 'ancova' && a.groups === undefined)) need.push('df');
    if (t === 'ancova') need.push('covariates');
    if (t.startsWith('rm_')) need.push('measurements');
    if (t.startsWith('reg_')) need.push('predictors');
    if (t === 'reg_increase') need.push('tested');
    if (t === 'prop_one' || t === 'prop_two' || t === 'logistic') need.push('p0');
    return need.filter((k) => a[k] === undefined);
  };
  /** Defaults that were used for inputs the caller left out, so the assistant can state them. */
  const assumed = (a: Record<string, unknown>, inp: Inputs): string[] => {
    const out: string[] = [];
    const info = testInfo(inp.test);
    if (a.alpha === undefined) out.push(`α = ${inp.alpha}`);
    if (a.power === undefined && inp.analysis !== 'posthoc') out.push(`power = ${inp.power}`);
    if (a.tails === undefined && info.params.includes('tails')) out.push('two-tailed');
    if (a.ratio === undefined && info.params.includes('ratio')) out.push('equal group sizes');
    if (a.corr === undefined && info.params.includes('corr')) out.push(`correlation among measures = ${inp.corr}`);
    if (a.epsilon === undefined && info.params.includes('epsilon')) out.push('sphericity (ε = 1)');
    if (a.parent === undefined && info.params.includes('parent')) out.push('normal parent distribution');
    if (a.rho0 === undefined && info.params.includes('rho0')) out.push('ρ₀ = 0');
    if (inp.test === 'logistic') {
      if (a.xdist === undefined) out.push('X normally distributed (OR per SD)');
      if (inp.xdist === 'binary' && a.xshare === undefined) out.push(`share with X = 1 is ${inp.xshare}`);
      if (a.xr2 === undefined) out.push('X unrelated to other predictors (R² = 0)');
    }
    if (inp.test === 'ancova' && a.df === undefined) out.push(`df = groups − 1 = ${inp.df} (main effect of group)`);
    return out;
  };
  const parse = (a: Record<string, unknown>, by?: 'n' | 'effect'): Inputs => {
    const miss = required(a, by);
    if (miss.length) throw new UserError(`Give ${miss.join(', ')} for ${a.test} (${(a.analysis as string) ?? 'apriori'}). Powersmith does not guess these.`);
    // Percentages instead of proportions
    const pct = (k: string, what: string) => {
      const v = a[k];
      if (typeof v === 'number' && v > 1 && v <= 100) throw new UserError(`${what} is a proportion between 0 and 1: for ${v} %, give ${Number((v / 100).toPrecision(6))}.`);
    };
    pct('power', 'Power');
    pct('alpha', 'α');
    pct('dropout_rate', 'dropout_rate');
    if (typeof a.dropout_rate === 'number' && a.dropout_rate > 0.9) throw new UserError('dropout_rate must be between 0 and 0.9.');
    if (a.test === 'ancova' && a.df === undefined && typeof a.groups === 'number') a = { ...a, df: a.groups - 1 };
    const props = [a.effect, a.p0].filter((v) => typeof v === 'number') as number[];
    if ((a.test === 'prop_one' || a.test === 'prop_two' || a.test === 'logistic') && (a.test === 'logistic' ? props.slice(-1) : props).some((v) => v > 1 && v <= 100)) throw new UserError('Proportions are between 0 and 1: for 35 %, give 0.35.');
    const clean = Object.fromEntries(Object.entries(a).filter(([k, v]) => k in inputShape && k !== 'dropout_rate' && v !== undefined));
    if (a.dropout_rate !== undefined) clean.dropout = a.dropout_rate;
    const r = inputsSchema.safeParse(clean);
    if (!r.success) {
      const i = r.error.issues[0];
      throw new UserError(`Invalid input (${i?.path.join('.')}: ${i?.message}).`);
    }
    return r.data as Inputs;
  };
  /** Only the inputs that matter for this test. */
  const relevant = (inp: Inputs) => {
    const info = testInfo(inp.test);
    const keep = new Set<string>(['test', 'analysis', 'alpha', ...info.params, ...(inp.analysis !== 'sensitivity' ? ['effect'] : []), ...(inp.analysis !== 'posthoc' ? ['power'] : []), ...(inp.analysis !== 'apriori' ? ['n'] : []), ...(inp.dropout ? ['dropout'] : [])]);
    return Object.fromEntries(Object.entries(inp).filter(([k]) => keep.has(k)));
  };

  const summary = (r: Result, lang: 'en' | 'zh' = 'en', assumptions: string[] = []) => {
    const info = testInfo(r.inputs.test);
    const s = r.sizes;
    const out: Record<string, unknown> = {
      test: info.en,
      analysis: r.inputs.analysis,
      sample_size: twoGroup(r.inputs.test) ? { n1: s.n1, n2: s.n2, total: s.total } : { total: s.total, ...(['anova1', 'anova_fixed', 'rm_within', 'rm_between', 'rm_interaction'].includes(r.inputs.test) && r.inputs.groups > 1 ? { per_group: s.total / r.inputs.groups } : {}) },
      power: Number(r.power.toFixed(6)),
      effect: { [info.effect.symbol]: Number(r.effect.toPrecision(6)), size: E.sizeWord(r.effect, info.conventions)?.en },
      alpha: r.inputs.alpha,
      ...(r.inputs.analysis !== 'posthoc' ? { target_power: r.inputs.power } : {}),
      critical: { [r.point.stat]: r.point.critical.map((v) => Number(v.toPrecision(6))) },
      ...(r.point.df ? { df: r.point.df.filter((v) => v !== undefined).map((v) => Number(v!.toPrecision(6))) } : {}),
      ...(r.point.ncp !== undefined ? { noncentrality: Number(r.point.ncp.toPrecision(6)) } : {}),
      ...(assumptions.length ? { assumed: assumptions } : {}),
      notes: r.notes.map((n) => n.en),
      ...(r.inputs.test.startsWith('rm_')
        ? { effect_size_note: 'f here follows G*Power\'s definition (variance of the means / within-cell SD, without the correlation among measures). A partial η² from SPSS for a repeated measures design already reflects that correlation: convert it with effect_size from "eta2" with design and measurements/corr given, not with the plain η² formula.' }
        : {}),
      report_text: reportText(r, lang, APP_VERSION),
      protocol: protocolText(r, lang, APP_VERSION),
    };
    if (r.recruit) {
      const rc = r.recruit;
      out.with_dropout = rc.n2 !== undefined
        ? { dropout_rate: r.inputs.dropout, recruit_n1: rc.n1, recruit_n2: rc.n2, recruit_total: rc.total }
        : { dropout_rate: r.inputs.dropout, recruit_total: rc.total, ...(r.inputs.groups > 1 && ['anova1', 'anova_fixed', 'rm_within', 'rm_between', 'rm_interaction'].includes(r.inputs.test) ? { recruit_per_group: rc.total / r.inputs.groups } : {}) };
    }
    return out;
  };

  server.registerTool(
    'list_tests',
    {
      title: 'List tests',
      description: 'The tests Powersmith can plan for, with the effect size each uses, its extra inputs and Cohen\'s small/medium/large values.',
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    wrap(() =>
      TESTS.map((t) => ({ id: t.id, name: t.en, effect: `${t.effect.symbol} (${t.effect.en})`, inputs: t.params, conventions: t.conventions ? { small: t.conventions[0], medium: t.conventions[1], large: t.conventions[2] } : null, n_means: t.unit })),
    ),
  );

  server.registerTool(
    'calculate',
    {
      title: 'Calculate',
      description: `Power analysis. A priori: the sample size needed for the target power; post hoc: the power at a given n; sensitivity: the smallest effect detectable at n with the target power. Returns sizes, achieved power, critical value, df, noncentrality, notes and a ready-to-use report paragraph (APA style). dropout_rate inflates the sample to recruit.\n\nTests:\n${TEST_LIST}`,
      inputSchema: { ...inputShape, language: z.enum(['en', 'zh']).optional().describe('Language of report_text') },
      annotations: { readOnlyHint: true },
    },
    wrap((a: Raw & { language?: 'en' | 'zh' }) => {
      const inp = parse(a as Record<string, unknown>);
      return summary(calculate(inp), a.language, assumed(a as Record<string, unknown>, inp));
    }),
  );

  server.registerTool(
    'power_table',
    {
      title: 'Power table',
      description: 'How power changes with sample size (by: "n", from/to in the same units as n) or with effect size at a fixed n (by: "effect"). Useful to show the trade-off or to choose between designs.',
      inputSchema: { ...inputShape, by: z.enum(['n', 'effect']), from: z.number(), to: z.number(), points: z.number().int().min(2).max(60).optional() },
      annotations: { readOnlyHint: true },
    },
    wrap((a: Raw & { by: 'n' | 'effect'; from: number; to: number; points?: number }) => {
      const inp = parse(a as Record<string, unknown>, a.by);
      if (!(a.to > a.from)) throw new UserError('"to" must be larger than "from".');
      if (a.by === 'n') {
        calculate({ ...inp, analysis: 'posthoc', n: Math.max(2, Math.round(a.from)) });
        const rows = powerCurve(inp, a.from, a.to, a.points ?? 20);
        return [twoGroup(inp.test) ? 'n1\ttotal\tpower' : 'n\tpower', ...rows.map((r) => (twoGroup(inp.test) ? `${r.n}\t${r.total}\t${r.power.toFixed(4)}` : `${r.n}\t${r.power.toFixed(4)}`))].join('\n');
      }
      calculate({ ...inp, analysis: 'posthoc' });
      const rows = effectCurve(inp, inp.n, a.from, a.to, a.points ?? 20);
      return [`${testInfo(inp.test).effect.symbol}\tpower (n = ${inp.n})`, ...rows.map((r) => `${Number(r.effect.toPrecision(4))}\t${r.power.toFixed(4)}`)].join('\n');
    }),
  );

  server.registerTool(
    'effect_size',
    {
      title: 'Effect size',
      description:
        'Compute an effect size from what is known. from: "means" (m1, m2, sd1, sd2 [, n1, n2]) → d; "paired" (m1, m2, sd1, sd2, r) or (mean_diff, sd_diff) → dz; "t" (t, n1, n2) → d; "group_means" (means[], sd [, sizes[]]) → f; "eta2" (eta2, also partial η²) → f; "r2" (r2 [, r2_reduced]) → f²; "proportions" (p0[], p1[]) → w; "table" (cells[][] counts or proportions under H1) → w; "cramers_v" (v, rows, cols) → w; "odds_ratio" (or) → d; "d_to_r" (d) → r; "r_to_d" (r) → d. Returns the value and Cohen\'s label.',
      inputSchema: {
        from: z.enum(['means', 'paired', 't', 'group_means', 'eta2', 'r2', 'proportions', 'table', 'cramers_v', 'odds_ratio', 'd_to_r', 'r_to_d']),
        m1: z.number().optional(),
        m2: z.number().optional(),
        sd1: z.number().optional(),
        sd2: z.number().optional(),
        n1: z.number().optional(),
        n2: z.number().optional(),
        r: z.number().optional(),
        mean_diff: z.number().optional(),
        sd_diff: z.number().optional(),
        t: z.number().optional(),
        means: z.array(z.number()).optional(),
        sd: z.number().optional(),
        sizes: z.array(z.number()).optional(),
        eta2: z.number().optional(),
        design: z.enum(['within', 'between', 'interaction']).optional().describe('eta2 from a repeated measures analysis (e.g. SPSS partial η²): which effect it is for; give measurements and corr too'),
        measurements: z.number().optional(),
        corr: z.number().optional(),
        r2: z.number().optional(),
        r2_reduced: z.number().optional(),
        p0: z.array(z.number()).optional(),
        p1: z.array(z.number()).optional(),
        cells: z.array(z.array(z.number())).optional(),
        v: z.number().optional(),
        rows: z.number().optional(),
        cols: z.number().optional(),
        or: z.number().optional(),
        d: z.number().optional(),
      },
      annotations: { readOnlyHint: true },
    },
    wrap((a: Record<string, any>) => {
      const need = (...keys: string[]) => {
        const miss = keys.filter((k) => a[k] === undefined);
        if (miss.length) throw new UserError(`For from = "${a.from}", give ${miss.join(', ')}.`);
      };
      const label = (v: number, conv: [number, number, number]) => E.sizeWord(v, conv)?.en;
      switch (a.from) {
        case 'means':
          need('m1', 'm2', 'sd1', 'sd2');
          return { d: E.dFromMeans(a.m1, a.m2, a.sd1, a.sd2, a.n1, a.n2), size: label(E.dFromMeans(a.m1, a.m2, a.sd1, a.sd2, a.n1, a.n2), [0.2, 0.5, 0.8]), use_with: 't_ind, wmw' };
        case 'paired': {
          const dz = a.mean_diff !== undefined ? (need('sd_diff'), E.dzFromDifferences(a.mean_diff, a.sd_diff)) : (need('m1', 'm2', 'sd1', 'sd2', 'r'), E.dzFromMeans(a.m1, a.m2, a.sd1, a.sd2, a.r));
          return { dz, size: label(dz, [0.2, 0.5, 0.8]), use_with: 't_paired, wsr' };
        }
        case 't':
          need('t', 'n1', 'n2');
          return { d: E.dFromT(a.t, a.n1, a.n2), use_with: 't_ind' };
        case 'group_means': {
          need('means', 'sd');
          const f = E.fFromMeans(a.means, a.sd, a.sizes);
          return { f, size: label(f, [0.1, 0.25, 0.4]), use_with: 'anova1, anova_fixed, rm_*' };
        }
        case 'eta2': {
          need('eta2');
          if (a.design) {
            need('measurements', 'corr');
            const f = E.fFromRepeatedEta2(a.eta2, a.design === 'between' ? 'between' : 'within', a.measurements, a.corr);
            return {
              f,
              size: label(f, [0.1, 0.25, 0.4]),
              note: `Converted from a repeated measures partial η² (whose error term already includes the correlation ${a.corr} among ${a.measurements} measures) to the f that rm_${a.design} expects. Use the same corr in calculate.`,
              use_with: `rm_${a.design}`,
            };
          }
          const f = E.fFromEta2(a.eta2);
          return {
            f,
            size: label(f, [0.1, 0.25, 0.4]),
            note: 'f = √(η²/(1 − η²)): right for between-subjects designs. For a partial η² from a repeated measures analysis, give design, measurements and corr to convert it.',
            use_with: 'anova1, anova_fixed (and rm_* only if η² describes the effect without the repeated-measures correlation)',
          };
        }
        case 'r2': {
          need('r2');
          const f2 = E.f2FromR2(a.r2, a.r2_reduced ?? 0);
          return { f2, size: label(f2, [0.02, 0.15, 0.35]), use_with: a.r2_reduced !== undefined ? 'reg_increase' : 'reg_r2' };
        }
        case 'proportions': {
          need('p0', 'p1');
          if ([...a.p0, ...a.p1].some((v: number) => v > 1)) throw new UserError('Proportions are between 0 and 1 and add up to 1: for 35 %, 25 %, … give 0.35, 0.25, ….');
          const w = E.wFromProportions(a.p0, a.p1);
          return { w, size: label(w, [0.1, 0.3, 0.5]), df: a.p0.length - 1, use_with: 'chisq (goodness of fit)' };
        }
        case 'table': {
          need('cells');
          const w = E.wFromTable(a.cells);
          return { w, size: label(w, [0.1, 0.3, 0.5]), df: (a.cells.length - 1) * (a.cells[0].length - 1), use_with: 'chisq (contingency table)' };
        }
        case 'cramers_v': {
          need('v', 'rows', 'cols');
          const w = E.wFromCramersV(a.v, a.rows, a.cols);
          return { w, df: (a.rows - 1) * (a.cols - 1), use_with: 'chisq' };
        }
        case 'odds_ratio':
          need('or');
          return { d: E.dFromOddsRatio(a.or), use_with: 't_ind (approximation)' };
        case 'd_to_r':
          need('d');
          return { r: E.rFromD(a.d) };
        case 'r_to_d':
          need('r');
          return { d: E.dFromR(a.r) };
      }
    }),
  );

  server.registerTool(
    'save_calculation',
    {
      title: 'Save calculation',
      description: 'Save a calculation so the user can open it in the Powersmith app (it appears in the list of saved calculations), with a name and an optional note on where the effect size came from.',
      inputSchema: { name: z.string().max(200), notes: z.string().max(20000).optional(), ...inputShape },
    },
    wrap((a: Raw & { name: string; notes?: string }) => {
      const inputs = parse(a as Record<string, unknown>);
      calculate(inputs);
      const p: Project = { ...emptyProject(a.name), notes: a.notes ?? '', inputs };
      const r = calculate(inputs);
      const id = store.create(p);
      return { id, name: p.name, sample_size: r.sizes.total, power: Number(r.power.toFixed(4)), ...(r.recruit ? { recruit_total: r.recruit.total } : {}), saved_in: store.root };
    }),
  );

  server.registerTool(
    'list_saved',
    { title: 'List saved calculations', description: 'Saved calculations, most recent first.', inputSchema: {}, annotations: { readOnlyHint: true } },
    wrap(() =>
      store.list().map((p) => {
        let result: Record<string, unknown> = {};
        try {
          const r = calculate(store.read(p.id).inputs);
          result = { total_n: r.sizes.total, power: Number(r.power.toFixed(4)), ...(r.inputs.analysis === 'sensitivity' ? { effect: Number(r.effect.toPrecision(4)) } : {}), ...(r.recruit ? { recruit_total: r.recruit.total } : {}) };
        } catch (e) {
          result = { error: (asUserError(e) as Error).message };
        }
        return { id: p.id, name: p.name, test: p.test, analysis: p.analysis, ...result, modified: new Date(p.modified).toISOString() };
      }),
    ),
  );

  server.registerTool(
    'get_saved',
    { title: 'Get saved calculation', description: 'A saved calculation with its inputs, recomputed result and note.', inputSchema: { id: z.string() }, annotations: { readOnlyHint: true } },
    wrap(({ id }: { id: string }) => {
      const p = store.read(id);
      return { id, name: p.name, notes: p.notes, inputs: relevant(p.inputs), result: summary(calculate(p.inputs)) };
    }),
  );

  server.registerTool(
    'delete_saved',
    {
      title: 'Delete saved calculation',
      description: 'Move a saved calculation to the trash folder inside the data folder. Ask the user before deleting calculations you did not create.',
      inputSchema: { id: z.string() },
      annotations: { destructiveHint: true },
    },
    wrap(({ id }: { id: string }) => {
      const name = store.read(id).name;
      store.remove(id);
      return { deleted: name, moved_to: join(store.root, '.trash') };
    }),
  );

  return server;
}
