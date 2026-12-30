// A saved calculation: the inputs of a power analysis, a name and a note. Results are
// always recomputed from the inputs, so a saved file can never disagree with its numbers.
import { z } from 'zod';
import { DEFAULTS, InputError, TEST_IDS, type Inputs } from './power.ts';

export const APP_VERSION = '0.2.0';
export const FILE_EXT = '.powersmith';

export class UserError extends Error {
  zh: string;
  constructor(en: string, zh?: string) {
    super(en);
    this.name = 'UserError';
    this.zh = zh ?? en;
  }
}

const finite = z.number().refine(Number.isFinite, 'must be a finite number');

export const inputsSchema = z.object({
  test: z.enum(TEST_IDS),
  analysis: z.enum(['apriori', 'posthoc', 'sensitivity']).default(DEFAULTS.analysis),
  effect: finite.default(DEFAULTS.effect),
  alpha: finite.default(DEFAULTS.alpha),
  power: finite.default(DEFAULTS.power),
  tails: z.union([z.literal(1), z.literal(2)]).default(DEFAULTS.tails),
  n: finite.default(DEFAULTS.n),
  ratio: finite.default(DEFAULTS.ratio),
  groups: finite.default(DEFAULTS.groups),
  df: finite.default(DEFAULTS.df),
  measurements: finite.default(DEFAULTS.measurements),
  corr: finite.default(DEFAULTS.corr),
  epsilon: finite.default(DEFAULTS.epsilon),
  predictors: finite.default(DEFAULTS.predictors),
  tested: finite.default(DEFAULTS.tested),
  covariates: finite.default(DEFAULTS.covariates),
  p0: finite.default(DEFAULTS.p0),
  xdist: z.enum(['normal', 'binary']).default(DEFAULTS.xdist),
  xshare: finite.default(DEFAULTS.xshare),
  xr2: finite.default(DEFAULTS.xr2),
  parent: z.enum(['normal', 'logistic', 'laplace', 'min_are']).default(DEFAULTS.parent),
  rho0: finite.default(DEFAULTS.rho0),
  dropout: finite.default(DEFAULTS.dropout),
});

export const projectSchema = z.object({
  format: z.literal('powersmith'),
  version: z.literal(1),
  name: z.string().max(200),
  notes: z.string().max(20_000).default(''),
  inputs: inputsSchema,
});

export type Project = { format: 'powersmith'; version: 1; name: string; notes: string; inputs: Inputs };

export function emptyProject(name = 'Untitled'): Project {
  return { format: 'powersmith', version: 1, name, notes: '', inputs: { ...DEFAULTS } };
}

export function parseProject(raw: unknown): Project {
  const r = projectSchema.safeParse(raw);
  if (!r.success) {
    const first = r.error.issues[0];
    throw new UserError(`The file is not a valid Powersmith calculation (${first?.path.join('.') || 'root'}: ${first?.message}).`, `文件不是有效的 Powersmith 计算（${first?.path.join('.') || '根'}：${first?.message}）。`);
  }
  return r.data as Project;
}

/** Errors from the calculation are user errors too. */
export function asUserError(e: unknown): unknown {
  if (e instanceof InputError) return new UserError(e.message, e.zh);
  return e;
}

/** A name that every file system accepts. */
export const safeName = (s: string) => s.replace(/[\\/:*?"<>|\x00-\x1f]+/g, '_').trim().slice(0, 100) || 'data';
