// Dialogs: effect size from data, connecting an AI assistant.
import { useEffect, useMemo, useState } from 'react';
import { Copy, Plus, X } from 'lucide-react';
import type { TestId } from '../../core/power.ts';
import * as E from '../../core/effect.ts';
import { testInfo } from '../../core/tests.ts';
import { api, type Info, type Saved } from './api.ts';
import { errText, loc, t, type Key } from './i18n.ts';
import { ONLINE } from './mode.ts';
import { Check, Modal, NumberInput, Row, Segmented, TextInput, toast } from './ui.tsx';

export function savedToast(s: Saved) {
  if (ONLINE) return toast(t('onlineSaved', { path: s.name }));
  toast(t('savedTo', { path: s.name }), 'info', { label: t('showInFolder'), run: () => api.reveal(s.path).catch(() => {}) });
}

type Method = 'means' | 'paired' | 'diff' | 'one' | 'groupMeans' | 'eta2' | 'r2' | 'r2inc' | 'props' | 'table' | 'v' | 'or';

const METHODS: Record<string, Method[]> = {
  t_ind: ['means', 'or'],
  wmw: ['means', 'or'],
  t_paired: ['paired', 'diff'],
  wsr: ['paired', 'diff'],
  t_one: ['one'],
  anova1: ['groupMeans', 'eta2'],
  anova_fixed: ['eta2'],
  rm_within: ['eta2'],
  rm_between: ['eta2'],
  rm_interaction: ['eta2'],
  reg_r2: ['r2'],
  reg_increase: ['r2inc'],
  chisq: ['props', 'table', 'v'],
};

const LABEL: Record<Method, Key> = {
  means: 'fromMeans',
  paired: 'fromPaired',
  diff: 'fromDiff',
  one: 'fromMeans',
  groupMeans: 'fromGroupMeans',
  eta2: 'fromEta2',
  r2: 'fromR2',
  r2inc: 'fromR2Inc',
  props: 'fromProps',
  table: 'fromTable',
  v: 'fromV',
  or: 'fromOr',
};

export const hasEffectHelper = (test: TestId) => !!METHODS[test];

const nums = (s: string) => s.split(/[,;\s]+/).filter(Boolean).map((x) => Number(x.replace('−', '-')));

/** Work out the effect size from means and SDs, η², R², proportions… */
export function EffectDialog({
  test,
  groups,
  measurements,
  corr,
  onApply,
  onClose,
}: {
  test: TestId;
  groups: number;
  measurements: number;
  corr: number;
  onApply: (effect: number, extra: { df?: number; groups?: number }) => void;
  onClose: () => void;
}) {
  const methods = METHODS[test] ?? [];
  const [m, setM] = useState<Method>(methods[0]);
  const [v, setV] = useState<Record<string, number | null>>({ m1: 0, m2: 0.5, sd1: 1, sd2: 1, r: 0.5, md: 0.5, sdd: 1, m0: 0, eta2: 0.06, r2: 0.13, r2r: 0.05, vv: 0.3, rows: 2, cols: 2, or: 1.5, sd: 1, rmM: measurements, rmR: corr });
  // As many group means as the design has groups
  const [groupMeans, setGroupMeans] = useState<number[]>(() => Array.from({ length: Math.max(2, Math.min(20, groups)) }, (_, i) => 10 + i));
  const [p0, setP0] = useState('0.25, 0.25, 0.25, 0.25');
  const [p1, setP1] = useState('0.35, 0.25, 0.2, 0.2');
  const [table, setTable] = useState('30, 20\n20, 30');
  // A partial η² from a repeated measures analysis already includes the correlation among measures
  const [rmSource, setRmSource] = useState(test.startsWith('rm_'));
  const info = testInfo(test);
  const set = (k: string) => (x: number | null) => setV((s) => ({ ...s, [k]: x }));
  const n = (k: string) => v[k] ?? NaN;

  const out = useMemo((): { value: number; df?: number } | { error: string } => {
    try {
      switch (m) {
        case 'means':
          return { value: E.dFromMeans(n('m1'), n('m2'), n('sd1'), n('sd2')) };
        case 'paired':
          return { value: E.dzFromMeans(n('m1'), n('m2'), n('sd1'), n('sd2'), n('r')) };
        case 'diff':
          return { value: E.dzFromDifferences(n('md'), n('sdd')) };
        case 'one':
          return { value: E.dzFromDifferences(n('m1') - n('m0'), n('sd')) };
        case 'groupMeans':
          return { value: E.fFromMeans(groupMeans, n('sd')) };
        case 'eta2':
          if (rmSource && test.startsWith('rm_')) return { value: E.fFromRepeatedEta2(n('eta2'), test === 'rm_between' ? 'between' : 'within', n('rmM'), n('rmR')) };
          return { value: E.fFromEta2(n('eta2')) };
        case 'r2':
          return { value: E.f2FromR2(n('r2')) };
        case 'r2inc':
          return { value: E.f2FromR2(n('r2'), n('r2r')) };
        case 'props': {
          const a = nums(p0);
          const b = nums(p1);
          return { value: E.wFromProportions(a, b), df: a.length - 1 };
        }
        case 'table': {
          const cells = table.split('\n').map((l) => nums(l)).filter((r) => r.length);
          return { value: E.wFromTable(cells), df: (cells.length - 1) * ((cells[0]?.length ?? 1) - 1) };
        }
        case 'v':
          return { value: E.wFromCramersV(n('vv'), n('rows'), n('cols')), df: (n('rows') - 1) * (n('cols') - 1) };
        case 'or':
          return { value: E.dFromOddsRatio(n('or')) };
      }
    } catch (e) {
      return { error: errText(e) };
    }
  }, [m, v, groupMeans, p0, p1, table, rmSource]);

  const ok = 'value' in out && Number.isFinite(out.value);
  const word = ok ? E.sizeWord(out.value, info.conventions) : null;
  const pair = (a: string, b: string, la: string, lb: string) => (
    <div className="pair">
      <Row label={la}>
        <NumberInput live value={v[a]} onChange={set(a)} step={0.1} />
      </Row>
      <Row label={lb}>
        <NumberInput live value={v[b]} onChange={set(b)} step={0.1} />
      </Row>
    </div>
  );
  return (
    <Modal
      title={t('effectTitle')}
      onClose={onClose}
      width={520}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {t('cancel')}
          </button>
          <button
            type="button"
            className="btn primary"
            disabled={!ok}
            onClick={() => {
              if (!ok) return;
              onApply(Number((out as { value: number }).value.toPrecision(6)), { df: (out as { df?: number }).df, ...(m === 'groupMeans' ? { groups: groupMeans.length } : {}) });
              onClose();
            }}
          >
            {t('apply')}
          </button>
        </>
      }
    >
      {methods.length > 1 && <Segmented value={m} options={methods.map((x) => ({ value: x, label: t(LABEL[x]) }))} onChange={setM} />}
      <div className="effect-form">
        {m === 'means' && (
          <>
            {pair('m1', 'm2', `${t('mean')} 1`, `${t('mean')} 2`)}
            {pair('sd1', 'sd2', `${t('sd')} 1`, `${t('sd')} 2`)}
          </>
        )}
        {m === 'paired' && (
          <>
            {pair('m1', 'm2', `${t('mean')} 1`, `${t('mean')} 2`)}
            {pair('sd1', 'sd2', `${t('sd')} 1`, `${t('sd')} 2`)}
            <Row label={t('corrMeasures')}>
              <NumberInput live value={v.r} onChange={set('r')} step={0.05} min={-0.99} max={0.99} />
            </Row>
          </>
        )}
        {m === 'diff' && pair('md', 'sdd', t('meanDiff'), t('sdDiff'))}
        {m === 'one' && (
          <>
            {pair('m1', 'm0', t('mean'), 'H0')}
            <Row label={t('sd')}>
              <NumberInput live value={v.sd} onChange={set('sd')} step={0.1} />
            </Row>
          </>
        )}
        {m === 'groupMeans' && (
          <>
            {groupMeans.map((g, i) => (
              <Row key={i} label={t('group', { n: i + 1 })}>
                <span className="inline">
                  <NumberInput live value={g} onChange={(x) => x !== null && setGroupMeans((a) => a.map((y, j) => (j === i ? x : y)))} step={0.5} />
                  {groupMeans.length > 2 && (
                    <button type="button" className="icon-btn" aria-label={t('delete')} onClick={() => setGroupMeans((a) => a.filter((_, j) => j !== i))}>
                      <X size={13} />
                    </button>
                  )}
                </span>
              </Row>
            ))}
            <button type="button" className="btn small" onClick={() => setGroupMeans((a) => [...a, a[a.length - 1] ?? 0])}>
              <Plus size={13} />
              {t('addGroup')}
            </button>
            <Row label={t('commonSd')}>
              <NumberInput live value={v.sd} onChange={set('sd')} step={0.1} />
            </Row>
          </>
        )}
        {m === 'eta2' && (
          <>
            <Row label="η²">
              <NumberInput live value={v.eta2} onChange={set('eta2')} step={0.01} min={0} max={0.99} />
            </Row>
            {test.startsWith('rm_') && (
              <>
                <Check label={t('rmSource')} checked={rmSource} onChange={setRmSource} />
                {rmSource && pair('rmM', 'rmR', t('measurements'), t('corr'))}
                <p className="muted small">{rmSource ? t('rmSourceHint') : t('rmPlainHint')}</p>
              </>
            )}
          </>
        )}
        {(m === 'r2' || m === 'r2inc') && (
          <>
            <Row label={t('r2Full')}>
              <NumberInput live value={v.r2} onChange={set('r2')} step={0.01} min={0} max={0.99} />
            </Row>
            {m === 'r2inc' && (
              <Row label={t('r2Reduced')}>
                <NumberInput live value={v.r2r} onChange={set('r2r')} step={0.01} min={0} max={0.99} />
              </Row>
            )}
          </>
        )}
        {m === 'props' && (
          <>
            <Row label={t('h0Props')}>
              <TextInput live value={p0} onChange={setP0} />
            </Row>
            <Row label={t('h1Props')}>
              <TextInput live value={p1} onChange={setP1} />
            </Row>
          </>
        )}
        {m === 'table' && (
          <>
            <p className="muted small">{t('tableHint')}</p>
            <textarea className="input mono" rows={4} value={table} onChange={(e) => setTable(e.target.value)} />
          </>
        )}
        {m === 'v' && (
          <>
            <Row label="V">
              <NumberInput live value={v.vv} onChange={set('vv')} step={0.05} min={0} max={1} />
            </Row>
            {pair('rows', 'cols', t('rows'), t('cols'))}
          </>
        )}
        {m === 'or' && (
          <Row label="OR">
            <NumberInput live value={v.or} onChange={set('or')} step={0.1} min={0.001} />
          </Row>
        )}
      </div>
      <div className={`effect-out${'error' in out ? ' error' : ''}`}>
        {'error' in out ? (
          out.error
        ) : (
          <>
            <span>{t('resultEffect')}</span>
            <strong>
              {info.effect.symbol} = {Number.isFinite(out.value) ? Number(out.value.toPrecision(4)) : '—'}
            </strong>
            {out.df !== undefined && <span className="muted">df = {out.df}</span>}
            {word && <span className="muted">{t('sizeWord', { word: loc(word) })}</span>}
          </>
        )}
      </div>
    </Modal>
  );
}

function CopyBlock({ text }: { text: string }) {
  return (
    <div className="code">
      <pre>{text}</pre>
      <button type="button" className="icon-btn" title={t('copy')} aria-label={t('copy')} onClick={() => navigator.clipboard?.writeText(text).then(() => toast(t('copied')), () => {})}>
        <Copy size={13} />
      </button>
    </div>
  );
}

export function AIDialog({ onClose }: { onClose: () => void }) {
  const [info, setInfo] = useState<Info | null>(null);
  useEffect(() => {
    api.info().then(setInfo, (e) => toast(errText(e), 'error'));
  }, []);
  const json = info ? JSON.stringify({ mcpServers: { powersmith: { command: info.mcp.command, args: info.mcp.args, env: info.mcp.env } } }, null, 2) : '';
  const q = (s: string) => (/[\s"'\\]/.test(s) ? `"${s.replace(/(["\\])/g, '\\$1')}"` : s);
  const cli = info ? `claude mcp add powersmith ${Object.entries(info.mcp.env).map(([k, v]) => `-e ${k}=${q(v)}`).join(' ')} -- ${[info.mcp.command, ...info.mcp.args].map(q).join(' ')}` : '';
  return (
    <Modal title={t('aiTitle')} onClose={onClose} width={640}>
      <p>{t('aiIntro')}</p>
      {info && (
        <>
          <h3>{t('claudeDesktop')}</h3>
          <p className="muted small">{t('claudeDesktopHint')}</p>
          <CopyBlock text={json} />
          <h3>{t('claudeCode')}</h3>
          <CopyBlock text={cli} />
          <h3>{t('tryAsking')}</h3>
          <p className="quote">{t('aiExample')}</p>
        </>
      )}
    </Modal>
  );
}
