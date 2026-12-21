// Automated check used by CI on the installed desktop app (POWERSMITH_SELFTEST=1).
import { api } from './api.ts';
import { calculate } from '../../core/power.ts';

export async function runSelftest() {
  const log = (step: string, ok: boolean, detail?: unknown) => api.selftest({ step, ok, detail: detail === undefined ? undefined : String(detail) }).catch(() => {});
  try {
    await new Promise((r) => setTimeout(r, 1500));
    await log('start-page', !!document.querySelector('.calc'), document.title);
    const info = await api.info();
    await log('info', true, `${info.version} ${info.platform}`);
    const t = calculate({ test: 't_ind', effect: 0.5 });
    await log('t-test', t.sizes.total === 128 && Math.abs(t.power - 0.8014596) < 1e-6, `${t.sizes.total} ${t.power}`);
    const c = calculate({ test: 'corr', effect: 0.3 });
    await log('correlation', c.sizes.total === 84, c.sizes.total);
    const a = calculate({ test: 'anova1', effect: 0.25, groups: 4 });
    await log('anova', a.sizes.total === 180, a.sizes.total);
    const inputs = { ...t.inputs };
    const rep = await api.export({ kind: 'report', inputs, fileName: 'selftest', lang: 'zh' });
    await log('export-report', !!rep.path, rep.path);
    const csv = await api.export({ kind: 'csv', inputs, fileName: 'selftest', lang: 'en' });
    await log('export-csv', !!csv.path, csv.path);
    await log('result-shown', !!document.querySelector('.result-card .big'), document.querySelector('.result-card .big')?.textContent);
    await log('done', true);
  } catch (e) {
    await log('error', false, (e as Error)?.message ?? e);
  }
}
