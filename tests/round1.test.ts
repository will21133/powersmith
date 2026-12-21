// Issues found when an AI assistant planned a thesis' studies through MCP.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { calculate, powerCurve, DEFAULTS } from '../core/power.ts';
import { fFromEta2, fFromRepeatedEta2, sizeWord } from '../core/effect.ts';
import { reportText } from '../core/report.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let dir: string;
let client: Client;
before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'powersmith-r1-'));
  client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [join(ROOT, 'mcp', 'main.ts')], env: { ...process.env, POWERSMITH_DATA_DIR: join(dir, 'data') } as Record<string, string>, stderr: 'pipe' }));
});
after(async () => {
  await client.close();
  rmSync(dir, { recursive: true, force: true });
});
async function call(name: string, args: Record<string, unknown>) {
  const r: any = await client.callTool({ name, arguments: args });
  const text = r.content?.find((c: any) => c.type === 'text')?.text ?? '';
  let data: any = text;
  try {
    data = JSON.parse(text);
  } catch {
    /* text */
  }
  return { isError: !!r.isError, data, text };
}

test('impossible designs are refused', () => {
  assert.throws(() => calculate({ test: 'rm_interaction', effect: 0.18, groups: 1 }), /at least 2 groups/);
  assert.throws(() => calculate({ test: 'rm_between', effect: 0.18, groups: 1 }), /at least 2 groups/);
  assert.throws(() => calculate({ test: 'anova_fixed', effect: 0.25, groups: 3, df: 4 }), /at least 5 cells/);
  assert.doesNotThrow(() => calculate({ test: 'rm_within', effect: 0.25, groups: 1 }));
});

test('MCP asks for inputs instead of silently using defaults, and lists the defaults it did use', async () => {
  let r = await call('calculate', { test: 't_ind' });
  assert.ok(r.isError && /Give effect/.test(r.text));
  r = await call('calculate', { test: 'chisq', effect: 0.28 });
  assert.ok(r.isError && /Give df/.test(r.text));
  r = await call('calculate', { test: 'reg_increase', effect: 0.07 });
  assert.ok(r.isError && /predictors, tested/.test(r.text));
  r = await call('calculate', { test: 'prop_two', effect: 0.5 });
  assert.ok(r.isError && /Give p0/.test(r.text));
  r = await call('calculate', { test: 'prop_two', effect: 0.6, p0: 0.6 });
  assert.ok(r.isError && /no difference to detect/.test(r.text));
  r = await call('effect_size', { from: 'proportions', p0: [25, 25, 25, 25], p1: [35, 25, 25, 15] });
  assert.ok(r.isError && /0\.35/.test(r.text));
  r = await call('calculate', { test: 'rm_within', effect: 0.2, groups: 1, measurements: 3 });
  assert.ok(r.data.assumed.includes('correlation among measures = 0.5'));
  assert.ok(r.data.assumed.includes('sphericity (ε = 1)'));
  assert.match(r.data.effect_size_note, /partial η² from SPSS/);
});

test('Cohen labels name the benchmark reached, not the nearest', () => {
  const d: [number, number, number] = [0.2, 0.5, 0.8];
  assert.equal(sizeWord(0.38, d)?.en, 'small to medium');
  assert.equal(sizeWord(0.28, d)?.en, 'small');
  assert.equal(sizeWord(0.5, d)?.en, 'medium');
  assert.equal(sizeWord(0.15, d)?.en, 'below small');
  assert.equal(sizeWord(0.176, [0.1, 0.25, 0.4])?.en, 'small to medium');
  assert.equal(sizeWord(0.12, [0.1, 0.25, 0.4])?.en, 'small');
});

test('partial η² from a repeated measures analysis is converted with the correlation', () => {
  const eta = 0.03;
  const m = 3;
  const rho = 0.6;
  const fw = fFromRepeatedEta2(eta, 'within', m, rho);
  // G*Power's λ with the converted f equals f²(SPSS) · N · (m − 1), as with its "as in SPSS" option
  const N = 50;
  const fs2 = fFromEta2(eta) ** 2;
  close(((fw * fw * N * m) / (1 - rho)), fs2 * N * (m - 1));
  const fb = fFromRepeatedEta2(eta, 'between', m, rho);
  close((fb * fb * N * m) / (1 + (m - 1) * rho), fs2 * N);
});
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-12 * Math.max(1, Math.abs(b)), `${a} vs ${b}`);

test('dropout is saved, keeps groups equal and appears in the report', async () => {
  const r = calculate({ test: 'rm_interaction', effect: 0.1759, groups: 2, measurements: 3, corr: 0.6, power: 0.9, dropout: 0.2 });
  assert.equal(r.sizes.total, 58);
  assert.deepEqual(r.recruit, { n1: 74, total: 74 });
  assert.match(reportText(r, 'en', '0.1.0'), /Allowing for 20% dropout, 74 participants will be recruited \(37 per group\)\./);
  const s = await call('save_calculation', { name: 'Study 1', test: 't_ind', effect: 0.38, dropout_rate: 0.2 });
  assert.equal(s.data.recruit_total, 276);
  const got = await call('get_saved', { id: s.data.id });
  assert.equal(got.data.result.with_dropout.recruit_total, 276);
  assert.equal(got.data.inputs.groups, undefined, 'only inputs that matter for the test');
  const list = await call('list_saved', {});
  assert.equal(list.data[0].total_n, 220);
  const missing = await call('delete_saved', { id: 'nope' });
  assert.match(missing.text, /Calculation not found/);
});

test('one-tailed tests explain the sign; power tables have the number of points asked for', () => {
  const r = calculate({ test: 't_ind', effect: -0.38, tails: 1 });
  assert.ok(r.notes.some((n) => /sign of the effect size is not used/.test(n.en)));
  for (const pts of [4, 7, 20]) assert.equal(powerCurve({ ...DEFAULTS, test: 't_ind' }, 20, 200, pts).length, pts);
  assert.match(reportText(calculate({ test: 'chisq', analysis: 'posthoc', effect: 0.28, df: 3, n: 150 }), 'en', '0.1.0'), /the power to detect an effect of w = 0\.28 is \.8/);
});

test('round 2: MCP re-test fixes', async () => {
  const { calculate } = await import('../core/power.ts');
  const { sizeWord } = await import('../core/effect.ts');
  const { reportText } = await import('../core/report.ts');
  // "an ANCOVA", "a one-way ANOVA"
  assert.match(reportText(calculate({ test: 'ancova', effect: 0.25, groups: 3, df: 2, covariates: 1 } as never), 'en', '0'), /for an ANCOVA/);
  assert.doesNotMatch(reportText(calculate({ test: 'anova1', effect: 0.25, groups: 3 } as never), 'en', '0'), /for an one/);
  // In-between effect sizes
  assert.equal(sizeWord(0.4, [0.2, 0.5, 0.8])?.en, 'small to medium');
  assert.equal(sizeWord(0.5, [0.2, 0.5, 0.8])?.en, 'medium');
  assert.equal(sizeWord(0.25, [0.2, 0.5, 0.8])?.en, 'small');
  // Post hoc caveat
  const ph = calculate({ test: 't_ind', effect: 0.5, analysis: 'posthoc', n: 20 } as never);
  assert.ok(ph.notes.some((n) => /observed power/.test(n.en)));
});
