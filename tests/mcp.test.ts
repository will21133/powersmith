// End-to-end: an MCP client plans a study over stdio, as Claude would.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let dir: string;
let client: Client;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'powersmith-mcp-'));
  client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [join(ROOT, 'mcp', 'main.ts')],
      env: { ...process.env, POWERSMITH_DATA_DIR: join(dir, 'data') } as Record<string, string>,
      stderr: 'pipe',
    }),
  );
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
    /* plain text */
  }
  return { isError: !!r.isError, data, text };
}

test('tools are listed with descriptions and input schemas', async () => {
  const { tools } = await client.listTools();
  const names = tools.map((t) => t.name);
  for (const n of ['list_tests', 'calculate', 'power_table', 'effect_size', 'save_calculation', 'list_saved', 'get_saved', 'delete_saved']) assert.ok(names.includes(n), n);
  for (const t of tools) assert.ok((t.description ?? '').length > 30, t.name);
  const tests = await call('list_tests', {});
  assert.equal(tests.data.length, 19);
});

test('an assistant plans a two-group study from a previous study', async () => {
  // "Earlier studies found 108 vs 100 points with SDs 17 and 15"
  const e = await call('effect_size', { from: 'means', m1: 100, m2: 108, sd1: 15, sd2: 17 });
  assert.ok(Math.abs(e.data.d - 0.499) < 0.001, e.text);
  const c = await call('calculate', { test: 't_ind', effect: e.data.d, power: 0.9, dropout_rate: 0.15 });
  assert.ok(!c.isError, c.text);
  assert.equal(c.data.sample_size.n1, 86);
  assert.equal(c.data.with_dropout.recruit_total, 2 * Math.ceil(86 / 0.85));
  assert.match(c.data.report_text, /two-tailed independent-samples t test/);
  const zh = await call('calculate', { test: 't_ind', effect: 0.5, language: 'zh' });
  assert.match(zh.data.report_text, /独立样本 t 检验/);
  const s = await call('save_calculation', { name: 'Teaching study', notes: 'd from Smith (2020)', test: 't_ind', effect: e.data.d, power: 0.9 });
  const got = await call('get_saved', { id: s.data.id });
  assert.equal(got.data.result.sample_size.total, 172);
  assert.equal(got.data.notes, 'd from Smith (2020)');
  const list = await call('list_saved', {});
  assert.equal(list.data[0].name, 'Teaching study');
  const del = await call('delete_saved', { id: s.data.id });
  assert.equal(del.data.deleted, 'Teaching study');
});

test('other designs, tables and effect sizes', async () => {
  let r = await call('calculate', { test: 'anova1', effect: 0.25, groups: 4 });
  assert.equal(r.data.sample_size.total, 180);
  assert.equal(r.data.sample_size.per_group, 45);
  r = await call('calculate', { test: 'rm_within', effect: 0.25, groups: 1, measurements: 3, corr: 0.5 });
  assert.equal(r.data.sample_size.total, 28);
  r = await call('calculate', { test: 'corr', analysis: 'sensitivity', n: 50 });
  assert.ok(Math.abs(r.data.effect['ρ'] - 0.384) < 0.002, r.text);
  r = await call('calculate', { test: 't_paired', analysis: 'posthoc', effect: 0.5, n: 20 });
  assert.ok(r.data.power > 0.5 && r.data.power < 0.6, r.text);
  const table = await call('power_table', { test: 't_ind', effect: 0.5, by: 'n', from: 20, to: 100, points: 4 });
  assert.match(table.text, /^n1\ttotal\tpower\n20\t40\t0\.33/);
  const t2 = await call('power_table', { test: 'corr', n: 60, by: 'effect', from: 0.1, to: 0.5, points: 4 });
  assert.match(t2.text, /^ρ\tpower \(n = 60\)/);
  const f = await call('effect_size', { from: 'group_means', means: [10, 11, 12], sd: 4 });
  assert.ok(Math.abs(f.data.f - Math.sqrt(2 / 3) / 4) < 1e-12);
  const w = await call('effect_size', { from: 'table', cells: [[30, 20], [20, 30]] });
  assert.ok(Math.abs(w.data.w - 0.2) < 1e-12);
  assert.equal(w.data.df, 1);
  const f2 = await call('effect_size', { from: 'r2', r2: 0.2, r2_reduced: 0.1 });
  assert.ok(Math.abs(f2.data.f2 - 0.125) < 1e-12);
});

test('mistakes give clear errors', async () => {
  let r = await call('calculate', { test: 't_ind', effect: 0 });
  assert.ok(r.isError && /effect size is zero/.test(r.text));
  r = await call('calculate', { test: 't_ind', analysis: 'posthoc', effect: 0.5 });
  assert.ok(r.isError && /Give n for t_ind/.test(r.text), r.text);
  r = await call('calculate', { test: 'rm_within', effect: 0.2, groups: 1, measurements: 3, epsilon: 0.1 });
  assert.ok(r.isError && /ε must be between/.test(r.text));
  r = await call('effect_size', { from: 'means', m1: 1 });
  assert.ok(r.isError && /give m2, sd1, sd2/.test(r.text));
  r = await call('power_table', { test: 't_ind', effect: 0.5, by: 'n', from: 50, to: 10 });
  assert.ok(r.isError);
  r = await call('get_saved', { id: 'nope' });
  assert.ok(r.isError);
});

test('re-test: percentages, ANCOVA df, protocol', async () => {
  let r = await call('calculate', { test: 't_ind', effect: 0.5, power: 80 });
  assert.ok(r.isError && /give 0\.8/.test(r.text), r.text);
  r = await call('calculate', { test: 't_ind', effect: 0.5, dropout_rate: 15 });
  assert.ok(r.isError && /give 0\.15/.test(r.text), r.text);
  r = await call('calculate', { test: 'ancova', effect: 0.25, groups: 3, covariates: 1 });
  assert.ok(!r.isError, r.text);
  assert.equal(r.data.sample_size.total, 158);
  assert.ok(r.data.assumed.some((s: string) => /df = groups − 1 = 2/.test(s)));
  assert.match(r.data.protocol, /Total sample size\s+158/);
  const { tools } = await client.listTools();
  assert.doesNotMatch(JSON.stringify(tools), /default 3/);
});
