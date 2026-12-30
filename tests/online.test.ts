// The online version keeps calculations in the browser. The same requests as to the local service must give the same answers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { inputsFromQuery, inputsToQuery } from '../core/link.ts';
import { DEFAULTS, TEST_IDS, calculate } from '../core/power.ts';
import { onlineService } from '../web/src/online.ts';

function shelf(full = false) {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (full) throw new Error('quota'); m.set(k, v); }, removeItem: (k: string) => void m.delete(k), key: (i: number) => [...m.keys()][i] ?? null, get length() { return m.size; } };
}

test('a link carries every input, and only what differs', () => {
  assert.equal(inputsToQuery(DEFAULTS), 'test=t_ind');
  for (const id of TEST_IDS) {
    const i = { ...DEFAULTS, test: id, effect: 0.37, alpha: 0.01, tails: 1 as const, xdist: 'binary' as const, dropout: 0.1 };
    assert.deepEqual(inputsFromQuery(inputsToQuery(i)), i);
  }
});

test('a link with nonsense in it does no harm', () => {
  assert.equal(inputsFromQuery('lang=zh'), null);
  assert.equal(inputsFromQuery('test=<script>'), null);
  assert.deepEqual(inputsFromQuery('test=corr&effect=abc&tails=7&alpha=&power=Infinity&parent=x&__proto__=1'), { ...DEFAULTS, test: 'corr' });
});

test('create, change, duplicate and delete', () => {
  const s = onlineService(shelf());
  const a = s.handle('POST', '/api/projects', { lang: 'zh' }) as any;
  s.handle('POST', '/api/projects', { lang: 'zh' });
  assert.deepEqual((s.handle('GET', '/api/projects') as any[]).map((x) => x.name).sort(), ['新的计算', '新的计算 2']);
  const { rev } = s.handle('PATCH', `/api/projects/${a.id}`, { name: 'Study 1', inputs: { ...DEFAULTS, effect: 0.8 }, baseRev: a.rev }) as any;
  assert.notEqual(rev, a.rev);
  assert.equal((s.handle('GET', `/api/projects/${a.id}/rev`) as any).rev, rev);
  assert.throws(() => s.handle('PATCH', `/api/projects/${a.id}`, { name: 'x', baseRev: a.rev }), (e: any) => e.status === 409);
  const d = s.handle('POST', `/api/projects/${a.id}/duplicate`, { lang: 'en' }) as any;
  assert.equal((s.handle('GET', `/api/projects/${d.id}`) as any).project.inputs.effect, 0.8);
  s.handle('DELETE', `/api/projects/${a.id}`, {});
  assert.throws(() => s.handle('GET', `/api/projects/${a.id}`), (e: any) => e.status === 404);
});

test('the same link twice opens the same calculation', () => {
  const s = onlineService(shelf());
  const id = s.fromLink('lang=zh&test=logistic&effect=2&p0=0.2&xdist=binary&xr2=0.2', '分享的计算');
  assert.ok(id);
  assert.equal(s.fromLink('test=logistic&effect=2&p0=0.2&xdist=binary&xr2=0.2', 'x'), id);
  assert.equal(calculate((s.handle('GET', `/api/projects/${id}`) as any).project.inputs).sizes.total, 440);
  assert.equal(s.fromLink('lang=zh', 'x'), null);
});

test('files are the same as those of the program', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ps-online-'));
  process.env.POWERSMITH_EXPORT_DIR = dir;
  const { makeServer } = await import('../app/server.ts');
  const { Store } = await import('../app/store.ts');
  const files = new Map<string, string>();
  const s = onlineService(shelf(), (name, data) => void files.set(name, String(data)));
  const server = makeServer(new Store(mkdtempSync(join(tmpdir(), 'ps-store-'))), 46999);
  await new Promise<void>((r) => server.listen(46999, '127.0.0.1', r));
  try {
    for (const b of [{ kind: 'csv' }, { kind: 'report', lang: 'zh' }, { kind: 'report', lang: 'en' }]) {
      const body = { ...b, inputs: { ...DEFAULTS, test: 'logistic', effect: 1.5 }, fileName: `a/b ${b.kind} ${(b as any).lang ?? ''}` };
      const r = await (await fetch('http://127.0.0.1:46999/api/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json();
      const o = s.handle('POST', '/api/export', body) as any;
      assert.equal(o.name, r.name);
      assert.equal(files.get(o.name), readFileSync(r.path, 'utf8'));
    }
  } finally {
    server.close();
    server.closeAllConnections();
  }
});

test('a full storage is reported', () => {
  assert.throws(() => onlineService(shelf(true)).handle('POST', '/api/projects', {}), /no room/);
});
