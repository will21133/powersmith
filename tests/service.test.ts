// The local HTTP service and the store of saved calculations.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AddressInfo } from 'node:net';
import { Store } from '../app/store.ts';
import { emptyProject } from '../core/model.ts';
import { DEFAULTS } from '../core/power.ts';

let dir: string;
let base: string;
let server: import('node:http').Server;
let store: Store;

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'powersmith-svc-'));
  process.env.POWERSMITH_EXPORT_DIR = join(dir, 'exports');
  const { makeServer } = await import('../app/server.ts');
  store = new Store(join(dir, 'data'));
  const probe = (await import('node:http')).createServer();
  await new Promise<void>((r) => probe.listen(0, '127.0.0.1', () => r()));
  const port = (probe.address() as AddressInfo).port;
  await new Promise<void>((r) => probe.close(() => r()));
  server = makeServer(store, port);
  await new Promise<void>((r) => server.listen(port, '127.0.0.1', () => r()));
  base = `http://127.0.0.1:${port}`;
});
after(() => {
  server.close();
  rmSync(dir, { recursive: true, force: true });
});

const json = (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
  fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });

test('store: revisions, conflicts, trash, path tricks, damaged files', () => {
  const id = store.create(emptyProject('A'));
  const rev = store.rev(id);
  const rev2 = store.patch(id, { name: 'B', inputs: { ...DEFAULTS, test: 'corr', effect: 0.3 } }, rev);
  assert.notEqual(rev2, rev);
  assert.throws(() => store.patch(id, { name: 'C' }, rev), /changed elsewhere/);
  assert.equal(store.read(id).inputs.test, 'corr');
  assert.throws(() => store.read('../etc/passwd'), /Invalid project id/);
  writeFileSync(join(store.root, 'broken.powersmith'), '{not json');
  assert.throws(() => store.read('broken'), /damaged/);
  store.remove(id);
  assert.equal(readdirSync(join(store.root, '.trash')).length, 1);
});

test('HTTP: create, change, list and export a calculation', async () => {
  let r = await json('POST', '/api/projects', { name: 'Study 1', inputs: { test: 't_ind', effect: 0.4 } });
  const { id, rev } = await r.json();
  r = await json('PATCH', `/api/projects/${id}`, { inputs: { test: 'anova1', effect: 0.25, groups: 4 }, notes: 'from a pilot', baseRev: rev });
  assert.equal(r.status, 200);
  r = await json('PATCH', `/api/projects/${id}`, { inputs: { test: 'nope' } });
  assert.equal(r.status, 400);
  r = await json('PATCH', `/api/projects/${id}`, { name: 'x', baseRev: rev });
  assert.equal(r.status, 409);
  const list = await (await fetch(`${base}/api/projects`)).json();
  assert.deepEqual(list.map((x: any) => [x.name, x.test]), [['Study 1', 'anova1']]);
  // Report text, power table, chart
  r = await json('POST', '/api/export', { kind: 'report', inputs: { test: 'anova1', effect: 0.25, groups: 4 }, fileName: '../../evil', lang: 'en' });
  const rep = await r.json();
  assert.ok(rep.path.startsWith(join(dir, 'exports')), rep.path);
  assert.match(readFileSync(rep.path, 'utf8'), /total sample size of N = 180 \(45 per group\)/);
  r = await json('POST', '/api/export', { kind: 'csv', inputs: { test: 't_ind', effect: 0.5 }, lang: 'en' });
  const csv = readFileSync((await r.json()).path, 'utf8');
  assert.match(csv, /^﻿n1,n2,total_N,power\r\n/);
  assert.match(csv, /\r\n64,64,128,0\.8014\d\d\r\n/);
  r = await json('POST', '/api/export', { kind: 'svg', svg: '<svg xmlns="http://www.w3.org/2000/svg"><rect/></svg>', lang: 'en' });
  assert.equal(r.status, 200);
  r = await json('POST', '/api/export', { kind: 'svg', svg: '<svg onload="alert(1)"></svg>', lang: 'en' });
  assert.equal(r.status, 400);
  r = await json('POST', '/api/export', { kind: 'report', inputs: { test: 't_ind', effect: 0 }, lang: 'zh' });
  assert.match((await r.json()).zh, /效应量为 0/);
  // Saved file can be imported again
  r = await json('POST', `/api/projects/${id}/save-file`, {});
  const file = await r.json();
  r = await json('POST', '/api/projects-import', { text: readFileSync(file.path, 'utf8') });
  assert.equal(r.status, 200);
});

test('HTTP security: host, origin and content type checks', async () => {
  const { request } = await import('node:http');
  const status = await new Promise<number>((resolve, reject) => {
    const u = new URL(base);
    const q = request({ host: '127.0.0.1', port: u.port, path: '/api/projects', headers: { Host: 'evil.example' } }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    q.on('error', reject);
    q.end();
  });
  assert.equal(status, 403);
  let r = await json('POST', '/api/projects', { name: 'x' }, { Origin: 'https://evil.example' });
  assert.equal(r.status, 403);
  r = await fetch(`${base}/api/projects`, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: '{}' });
  assert.equal(r.status, 415);
  r = await fetch(`${base}/%2e%2e/package.json`);
  assert.equal(r.status, 404);
  r = await json('POST', '/api/reveal', { path: '/etc/passwd' });
  assert.equal(r.status, 400);
});

test('every change request from the interface sends JSON (the service refuses anything else)', () => {
  const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'web', 'src', 'api.ts'), 'utf8');
  const calls = [...src.matchAll(/req<[^>]*>\('(POST|PUT|PATCH|DELETE)',\s*(`[^`]*`|'[^']*')\s*\)/g)];
  assert.deepEqual(calls.map((m) => `${m[1]} ${m[2]}`), [], 'requests without a body');
});
