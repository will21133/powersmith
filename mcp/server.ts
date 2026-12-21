// Powersmith MCP server: power analysis and sample size planning for AI assistants.
// The assistant picks the test, works out the effect size from what the user knows,
// calculates, and can save the calculation so the user sees it in the app.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { join } from 'node:path';
import { APP_VERSION, UserError, asUserError, emptyProject, inputsSchema, type Project } from '../core/model.ts';
import { calculate, effectCurve, powerCurve, TEST_IDS, twoGroup, type Inputs, type Result } from '../core/power.ts';
import { TESTS, testInfo } from '../core/tests.ts';
import { reportText } from '../core/report.ts';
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
    return { isError: true, content: [{ type: 'text' as const, text: err instanceof UserError ? err.message : `Unexpected error: ${(err as Error)?.message ?? err}` }] };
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
    effect: z.number().optional().describe("Effect size: d (t tests, rank tests), dz (paired), ρ (correlation), f (ANOVA), f² (regression), w (χ²), or p1 (proportions). Not needed for sensitivity."),
    alpha: z.number().optional().describe('Default 0.05'),
    power: z.number().optional().describe('Target power (default 0.80)'),
    tails: z.union([z.literal(1), z.literal(2)]).optional().describe('Default 2'),
    n: z.number().optional().describe('Sample size for posthoc and sensitivity: per group for two-group tests (t_ind, wmw, prop_two), otherwise total'),
    ratio: z.number().optional().describe('Two-group tests: n2 / n1 (default 1)'),
    groups: z.number().optional().describe('ANOVA and repeated measures: number of groups (default 3)'),
    df: z.number().optional().describe('anova_fixed: numerator df of the effect; chisq: df of the test'),
    measurements: z.number().optional().describe('Repeated measures: number of measurements (default 3)'),
    corr: z.number().optional().describe('Repeated measures: correlation among measures (default 0.5)'),
    epsilon: z.number().optional().describe('Repeated measures: nonsphericity correction ε (default 1)'),
    predictors: z.number().optional().describe('Regression: total number of predictors'),
    tested: z.number().optional().describe('reg_increase: number of predictors tested'),
    p0: z.number().optional().describe('prop_one: proportion under H0; prop_two: proportion in group 2'),
    parent: z.enum(['normal', 'logistic', 'laplace', 'min_are']).optional().describe('Rank tests: parent distribution (default normal)'),
    rho0: z.number().optional().describe('Correlation under H0 (default 0)'),
  };
  type Raw = Partial<Inputs> & { test: Inputs['test'] };
  const parse = (a: Record<string, unknown>): Inputs => {
    const clean = Object.fromEntries(Object.entries(a).filter(([k, v]) => k in inputShape && v !== undefined));
    const r = inputsSchema.safeParse(clean);
    if (!r.success) {
      const i = r.error.issues[0];
      throw new UserError(`Invalid input (${i?.path.join('.')}: ${i?.message}).`);
    }
    return r.data as Inputs;
  };

  const summary = (r: Result, lang: 'en' | 'zh' = 'en', dropout?: number) => {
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
      notes: r.notes.map((n) => n.en),
      report_text: reportText(r, lang, APP_VERSION),
    };
    if (dropout !== undefined && dropout > 0) {
      const factor = 1 / (1 - dropout);
      out.with_dropout = twoGroup(r.inputs.test)
        ? { dropout_rate: dropout, recruit_n1: Math.ceil(s.n1 * factor), recruit_n2: Math.ceil(s.n2! * factor), recruit_total: Math.ceil(s.n1 * factor) + Math.ceil(s.n2! * factor) }
        : { dropout_rate: dropout, recruit_total: Math.ceil(s.total * factor) };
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
      inputSchema: { ...inputShape, dropout_rate: z.number().min(0).max(0.9).optional().describe('Expected dropout, e.g. 0.15'), language: z.enum(['en', 'zh']).optional().describe('Language of report_text') },
      annotations: { readOnlyHint: true },
    },
    wrap((a: Raw & { dropout_rate?: number; language?: 'en' | 'zh' }) => summary(calculate(parse(a as Record<string, unknown>)), a.language, a.dropout_rate)),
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
      const inp = parse(a as Record<string, unknown>);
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
          const f = E.fFromEta2(a.eta2);
          return { f, size: label(f, [0.1, 0.25, 0.4]), note: 'For repeated measures, G*Power by default expects f computed as here from partial η² of the design.', use_with: 'anova1, anova_fixed, rm_*' };
        }
        case 'r2': {
          need('r2');
          const f2 = E.f2FromR2(a.r2, a.r2_reduced ?? 0);
          return { f2, size: label(f2, [0.02, 0.15, 0.35]), use_with: a.r2_reduced !== undefined ? 'reg_increase' : 'reg_r2' };
        }
        case 'proportions': {
          need('p0', 'p1');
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
      const id = store.create(p);
      return { id, name: p.name, saved_in: store.root };
    }),
  );

  server.registerTool(
    'list_saved',
    { title: 'List saved calculations', description: 'Saved calculations, most recent first.', inputSchema: {}, annotations: { readOnlyHint: true } },
    wrap(() => store.list().map((p) => ({ id: p.id, name: p.name, test: p.test, analysis: p.analysis, modified: new Date(p.modified).toISOString() }))),
  );

  server.registerTool(
    'get_saved',
    { title: 'Get saved calculation', description: 'A saved calculation with its inputs, recomputed result and note.', inputSchema: { id: z.string() }, annotations: { readOnlyHint: true } },
    wrap(({ id }: { id: string }) => {
      const p = store.read(id);
      return { id, name: p.name, notes: p.notes, inputs: p.inputs, result: summary(calculate(p.inputs)) };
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
