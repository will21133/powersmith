// The calculator: saved calculations on the left, inputs, then the result with charts and report text.
import { UpdateNote } from './UpdateNote.tsx';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Plus, MoreHorizontal, Copy, Download, Undo2, Redo2, Calculator as CalcIcon, Link2, Plug, Star } from 'lucide-react';
import { calculate, twoGroup, DEFAULTS, type Inputs, type Result, type TestId } from '../../core/power.ts';
import { FAMILIES, TESTS, testInfo } from '../../core/tests.ts';
import { protocolText, reportText } from '../../core/report.ts';
import { sizeWord } from '../../core/effect.ts';
import { APP_VERSION, type Project } from '../../core/model.ts';
import { api, ApiError, type CalcInfo } from './api.ts';
import { errText, getLang, loc, setLang, t, useLang, type Key } from './i18n.ts';
import { Confirm, Menu, NumberInput, Row, Section, Segmented, toast } from './ui.tsx';
import { AIDialog, EffectDialog, hasEffectHelper, savedToast } from './dialogs.tsx';
import { DistChart, PowerChart } from './Charts.tsx';
import { inputsToQuery } from '../../core/link.ts';
import { HOME, ONLINE } from './mode.ts';
import { OnlineNote } from './OnlineNote.tsx';

/** Copy to the clipboard, with a fallback where the clipboard API is unavailable. */
function copyText(s: string) {
  const done = () => toast(t('copied'));
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = s;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (ok) done();
    else toast(t('copyFailed'), 'error');
  };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(s).then(done, fallback);
  else fallback();
}

/** One line under the chart naming the test and inputs, so an exported chart explains itself. */
function caption(r: Result, lang: string): string {
  const i = r.inputs;
  const info = testInfo(i.test);
  const zh = lang === 'zh';
  const parts = [zh ? info.zh : info.en, `${info.effect.symbol} = ${Number(r.effect.toPrecision(3))}`, `α = ${i.alpha}`];
  if (info.params.includes('tails')) parts.push(i.tails === 2 ? (zh ? '双侧' : 'two-tailed') : zh ? '单侧' : 'one-tailed');
  parts.push(`N = ${r.sizes.total}`, `${zh ? '功效' : 'power'} = ${r.power.toFixed(3)}`);
  return parts.join(' · ');
}

/** Render an SVG to PNG (base64) at a given scale. */
async function svgToPng(svg: string, scale: number): Promise<string> {
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    await new Promise<void>((ok, bad) => {
      img.onload = () => ok();
      img.onerror = () => bad(new Error('Could not draw the chart.'));
      img.src = url;
    });
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    const g = c.getContext('2d')!;
    g.scale(scale, scale);
    g.drawImage(img, 0, 0);
    return c.toDataURL('image/png').split(',')[1];
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function Logo({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <rect x="1" y="1" width="22" height="22" rx="5" fill="#7A3E1D" />
      <path d="M5.5 5.5v13h13" stroke="#fff" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      <path d="M6.5 8.6h11" stroke="#fff" strokeWidth="1" strokeDasharray="1.6 1.4" />
      <path d="M6.5 17.6c3.4-.4 4.6-9.8 11-10.4" stroke="#FFD2B0" strokeWidth="1.7" fill="none" strokeLinecap="round" />
    </svg>
  );
}

const fmt = (v: number, d = 4) => (Number.isFinite(v) ? String(Number(v.toPrecision(d))).replace('-', '−') : '—');

export function Calculator({ initialId, onOpen }: { initialId: string | null; onOpen: (id: string) => void }) {
  const lang = useLang();
  const [list, setList] = useState<CalcInfo[] | null>(null);
  const [id, setId] = useState<string | null>(initialId);
  const [proj, setProj] = useState<Project | null>(null);
  const [status, setStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [dialog, setDialog] = useState<null | 'ai' | 'effect' | { confirm: CalcInfo }>(null);
  const [chart, setChart] = useState<'n' | 'effect' | 'dist'>('n');
  const [reportLang, setReportLang] = useState<'en' | 'zh'>(getLang());
  const [reportKind, setReportKind] = useState<'paragraph' | 'protocol'>('paragraph');
  useEffect(() => setReportLang(lang), [lang]);
  const chartRef = useRef<SVGSVGElement>(null);
  const st = useRef({ rev: 0, dirty: false, saving: null as Promise<void> | null, past: [] as Inputs[], future: [] as Inputs[], proj: null as Project | null });

  const refresh = useCallback(() => api.list().then(setList, (e) => toast(errText(e), 'error')), []);

  // First start: make sure there is a calculation to work on
  useEffect(() => {
    api.list().then(async (l) => {
      if (!l.length) {
        const r = await api.create({ name: t('untitled'), lang: getLang() });
        l = await api.list();
        setList(l);
        setId(r.id);
        return;
      }
      setList(l);
      setId((cur) => (cur && l.some((x) => x.id === cur) ? cur : l[0].id));
    }, (e) => toast(errText(e), 'error'));
  }, []);

  useEffect(() => {
    if (!id) return;
    onOpen(id);
    let live = true;
    api.get(id).then(
      (r) => {
        if (!live) return;
        // Fields added in later versions get their defaults
        const project = { ...r.project, inputs: { ...DEFAULTS, ...r.project.inputs } };
        st.current = { ...st.current, rev: r.rev, dirty: false, past: [], future: [], proj: project };
        setProj(project);
      },
      (e) => toast(errText(e), 'error'),
    );
    return () => {
      live = false;
    };
  }, [id]);

  const save = useCallback(async () => {
    const s = st.current;
    if (!s.dirty || !s.proj || !id) return;
    if (s.saving) {
      await s.saving;
      return save();
    }
    const p = s.proj;
    s.dirty = false;
    setStatus('saving');
    s.saving = (async () => {
      try {
        s.rev = (await api.patch(id, { name: p.name, notes: p.notes, inputs: p.inputs, baseRev: s.rev })).rev;
        if (!s.dirty) setStatus('saved');
        refresh();
      } catch (e) {
        if (e instanceof ApiError && e.status === 409) {
          const r = await api.get(id);
          s.rev = r.rev;
          s.proj = r.project;
          setProj(r.project);
          setStatus('saved');
          toast(t('conflict'));
        } else {
          s.dirty = true;
          setStatus('error');
          toast(errText(e), 'error');
        }
      } finally {
        s.saving = null;
      }
    })();
    await s.saving;
  }, [id, refresh]);
  useEffect(() => {
    if (!st.current.dirty) return;
    const h = setTimeout(save, 400);
    return () => clearTimeout(h);
  }, [proj, save]);
  // Calculations an AI assistant saves or changes appear here
  useEffect(() => {
    const h = setInterval(async () => {
      if (document.hidden) return;
      const s = st.current;
      refresh();
      if (!id || s.dirty || s.saving) return;
      try {
        const { rev } = await api.rev(id);
        if (rev !== s.rev) {
          const r = await api.get(id);
          if (s.dirty || s.saving) return;
          s.rev = r.rev;
          s.proj = r.project;
          setProj(r.project);
          toast(t('changedElsewhere'));
        }
      } catch {
        /* deleted elsewhere or offline: the list refresh handles it */
      }
    }, 1500);
    return () => clearInterval(h);
  }, [id, refresh]);

  const change = useCallback((fn: (p: Project) => Project, history = true) => {
    const s = st.current;
    if (!s.proj) return;
    const next = fn(s.proj);
    if (history && next.inputs !== s.proj.inputs) {
      s.past = [...s.past, s.proj.inputs].slice(-200);
      s.future = [];
    }
    s.proj = next;
    s.dirty = true;
    setProj(next);
  }, []);
  const setInput = (patch: Partial<Inputs>) => change((p) => ({ ...p, inputs: { ...p.inputs, ...patch } }));
  const undo = useCallback(() => {
    const s = st.current;
    const prev = s.past.pop();
    if (!prev || !s.proj) return;
    s.future.push(s.proj.inputs);
    change((p) => ({ ...p, inputs: prev }), false);
  }, [change]);
  const redo = useCallback(() => {
    const s = st.current;
    const next = s.future.pop();
    if (!next || !s.proj) return;
    s.past.push(s.proj.inputs);
    change((p) => ({ ...p, inputs: next }), false);
  }, [change]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        (e.shiftKey ? redo : undo)();
      }
    };
    window.addEventListener('keydown', key);
    (window as any).__powersmithEditor = (cmd: string) => {
      if (cmd === 'undo') undo();
      if (cmd === 'redo') redo();
      if (cmd === 'newCalc') newCalc();
      if (cmd === 'connectAI') setDialog('ai');
      if (cmd === 'exportReport') exportReport();
    };
    return () => {
      window.removeEventListener('keydown', key);
      delete (window as any).__powersmithEditor;
    };
  });

  const newCalc = async () => {
    try {
      await save();
      // A new calculation keeps the test, α and power, and starts from defaults otherwise
      const r = await api.create({ name: t('untitled'), lang: getLang(), inputs: { ...DEFAULTS, test: inputs.test, alpha: inputs.alpha, power: inputs.power, ...testDefaults(inputs.test, DEFAULTS), effect: testInfo(inputs.test).conventions?.[1] ?? testDefaults(inputs.test, DEFAULTS).effect ?? DEFAULTS.effect } });
      await refresh();
      setId(r.id);
    } catch (e) {
      toast(errText(e), 'error');
    }
  };

  // ---------- Result ----------
  const inputs = proj?.inputs ?? DEFAULTS;
  const calc = useMemo((): { r: Result } | { error: string } => {
    try {
      return { r: calculate(inputs) };
    } catch (e) {
      return { error: errText(e) };
    }
  }, [inputs, lang]);
  const r = 'r' in calc ? calc.r : null;
  const info = testInfo(inputs.test);

  const exportReport = () => {
    if (!r) return;
    api.export({ kind: 'report', inputs, fileName: proj?.name, lang: reportLang }).then(savedToast, (e) => toast(errText(e), 'error'));
  };
  const exportCsv = () => api.export({ kind: 'csv', inputs, fileName: proj?.name, lang }).then(savedToast, (e) => toast(errText(e), 'error'));
  const exportChart = async (kind: 'svg' | 'png') => {
    const raw = chartRef.current?.outerHTML;
    if (!raw) return;
    // Give the file its real size (the on-screen chart only has a viewBox)
    const vb = raw.match(/viewBox="0 0 (\d+) (\d+)"/);
    const svg = vb ? raw.replace('<svg ', `<svg width="${vb[1]}" height="${vb[2]}" `).replace(/ class="chart"/, '') : raw;
    const fileName = `${proj?.name ?? 'chart'} ${chart === 'dist' ? 'distributions' : 'power'}`;
    try {
      if (kind === 'svg') return savedToast(await api.export({ kind: 'svg', svg, fileName, lang }));
      savedToast(await api.export({ kind: 'png', png: await svgToPng(svg, 3), fileName, lang }));
    } catch (e) {
      toast(errText(e), 'error');
    }
  };

  const copyLink = () => {
    const url = `${location.origin}${location.pathname}?${lang === 'zh' ? 'lang=zh&' : ''}${inputsToQuery(inputs)}`;
    navigator.clipboard.writeText(url).then(() => toast(t('onlineLinkCopied')), () => toast(t('copyFailed'), 'error'));
  };

  if (!proj) return <div className="loading" />;

  const nLabel: Key = twoGroup(inputs.test) ? 'nPerGroup' : info.unit === 'pairs' ? 'nPairs' : 'nTotal';
  const show = (p: string) => info.params.includes(p as never);
  const effLabel = inputs.test === 'corr' ? t('rho') : inputs.test === 'prop_one' ? t('p1One') : inputs.test === 'prop_two' ? t('p1Two') : `${t('effectSize')} ${info.effect.symbol}`;
  const word = r ? sizeWord(r.effect, info.conventions) : null;

  return (
    <div className="editor">
      <header className="toolbar">
        <span className="brand">
          <Logo /> Powersmith
        </span>
        <span className="tb-sep" />
        <button type="button" className="tb-btn" onClick={undo} disabled={!st.current.past.length} title={`${t('undo')} (⌘Z)`}>
          <Undo2 size={15} />
        </button>
        <button type="button" className="tb-btn" onClick={redo} disabled={!st.current.future.length} title={`${t('redo')} (⇧⌘Z)`}>
          <Redo2 size={15} />
        </button>
        <span className="spacer" />
        <span className={`save-status ${status}`}>{status === 'saving' ? t('saving') : status === 'error' ? t('saveFailed') : t('saved')}</span>
        {ONLINE ? (
          <>
            <button type="button" className="tb-btn" onClick={copyLink} title={t('onlineLinkHint')}>
              <Link2 size={15} />
              {t('onlineLink')}
            </button>
            <a className="tb-btn" href="https://github.com/will21133/powersmith" target="_blank" rel="noopener" title={getLang() === 'zh' ? '免费开源。觉得有用，可以在 GitHub 点个星' : 'Free and open source. If it helps you, a star on GitHub helps others find it'}>
              <Star size={15} />
              GitHub
            </a>
            <a className="tb-btn get-app" href={`${HOME}${lang === 'zh' ? '/zh' : ''}/powersmith/#get`} title={t('onlineDesktopHint')}>
              <Download size={15} />
              {t('onlineDesktop')}
            </a>
          </>
        ) : (
          <button type="button" className="tb-btn" onClick={() => setDialog('ai')}>
            <Plug size={15} />
            {t('connectAI')}
          </button>
        )}
        <button type="button" className="tb-btn lang" onClick={() => setLang(lang === 'zh' ? 'en' : 'zh')}>
          {lang === 'zh' ? 'EN' : '中文'}
        </button>
      </header>
      <div className="workspace">
        <nav className="sidebar">
          <div className="side-head">
            <span>{t('calculations')}</span>
            <button type="button" className="icon-btn" onClick={newCalc} aria-label={t('newCalc')} title={t('newCalc')}>
              <Plus size={14} />
            </button>
          </div>
          {(list ?? []).map((c) => (
            <div key={c.id} className={`calc-item${c.id === id ? ' active' : ''}`} role="button" tabIndex={0} onClick={() => (save(), setId(c.id))} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && (save(), setId(c.id))}>
              <CalcIcon size={14} />
              <span className="calc-text">
                <span className="calc-name" title={c.id === id ? proj.name : c.name}>
                  {c.id === id ? proj.name : c.name}
                </span>
                <span className="muted small ellipsis">{(() => {
                  const ti = TESTS.find((x) => x.id === (c.id === id ? inputs.test : c.test));
                  return ti ? loc(ti).replace(/\s*[（(].*$/, '') : '';
                })()}</span>
              </span>
              <span className="side-actions" onClick={(e) => e.stopPropagation()}>
                <Menu
                  align="right"
                  trigger={(open) => (
                    <button type="button" className="icon-btn" onClick={open} aria-label={t('more')}>
                      <MoreHorizontal size={14} />
                    </button>
                  )}
                  items={[
                    {
                      label: t('rename'),
                      run: () => {
                        if (c.id !== id) setId(c.id);
                        setTimeout(() => (document.querySelector('.calc-title') as HTMLInputElement | null)?.select(), 150);
                      },
                    },
                    { label: t('duplicate'), run: () => api.duplicate(c.id, getLang()).then((x) => (refresh(), setId(x.id)), (e) => toast(errText(e), 'error')) },
                    { label: t('delete'), danger: true, run: () => setDialog({ confirm: c }) },
                  ]}
                />
              </span>
            </div>
          ))}
          <span className="spacer" />
          {ONLINE ? (
            <OnlineNote />
          ) : (
            <>
              <button type="button" className="side-link" onClick={() => api.openDataFolder().catch(() => {})}>
                {t('dataFolder')}
              </button>
              <div className="update-side">
                <UpdateNote app="Powersmith" />
              </div>
            </>
          )}
        </nav>

        <main className="calc">
          <section className="inputs-col">
            <input className="calc-title" value={proj.name} onChange={(e) => change((p) => ({ ...p, name: e.target.value }), false)} aria-label="Name" />
            <Section title={t('test')}>
              <select className="select test-select" title={loc(info)} value={inputs.test} onChange={(e) => setInput(testDefaults(e.target.value as TestId, inputs))} aria-label={t('test')}>
                {FAMILIES.map((f) => (
                  <optgroup key={f.id} label={loc(f)}>
                    {TESTS.filter((x) => x.family === f.id).map((x) => (
                      <option key={x.id} value={x.id}>
                        {loc(x)}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <div className="analysis">
                <Segmented
                  value={inputs.analysis}
                  options={[
                    { value: 'apriori', label: t('apriori') },
                    { value: 'posthoc', label: t('posthoc') },
                    { value: 'sensitivity', label: t('sensitivity') },
                  ]}
                  onChange={(v) => setInput({ analysis: v, ...(v !== 'apriori' && r ? { n: r.sizes.n1 } : {}) })}
                />
                <p className="muted small">{t(`${inputs.analysis}Hint` as Key)}</p>
              </div>
            </Section>
            <Section title={t('input')}>
              {show('tails') && (
                <Row label={t('tails')}>
                  <Segmented
                    value={String(inputs.tails) as '1' | '2'}
                    options={[
                      { value: '2', label: t('twoTails') },
                      { value: '1', label: t('oneTail') },
                    ]}
                    onChange={(v) => setInput({ tails: Number(v) as 1 | 2 })}
                  />
                </Row>
              )}
              {inputs.analysis !== 'sensitivity' && (
                <>
                  <Row label={effLabel}>
                    <NumberInput live value={inputs.effect} onChange={(v) => v !== null && setInput({ effect: v })} step={inputs.test.startsWith('reg') ? 0.01 : 0.05} />
                  </Row>
                  {(info.conventions || hasEffectHelper(inputs.test)) && (
                    <div className="chips">
                      {info.conventions &&
                        (['small', 'medium', 'large'] as const).map((k, i) => (
                          <button type="button" key={k} className={`chip${Math.abs(inputs.effect - info.conventions![i]) < 1e-9 ? ' on' : ''}`} onClick={() => setInput({ effect: info.conventions![i] })}>
                            {t(k)} {info.conventions![i]}
                          </button>
                        ))}
                      {hasEffectHelper(inputs.test) && (
                        <button type="button" className="chip helper" onClick={() => setDialog('effect')}>
                          {t('determine')}
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
              {show('p0') && (
                <Row label={inputs.test === 'logistic' ? t(inputs.xdist === 'normal' ? 'pMean' : 'pZero') : inputs.test === 'prop_one' ? t('p0One') : t('p0Two')}>
                  <NumberInput live value={inputs.p0} onChange={(v) => v !== null && setInput({ p0: v })} step={0.05} min={0.0001} max={0.9999} />
                </Row>
              )}
              {show('xdist') && (
                <Row label={t('xdist')}>
                  <Segmented value={inputs.xdist} options={[{ value: 'normal', label: t('xNormal') }, { value: 'binary', label: t('xBinary') }]} onChange={(v) => setInput({ xdist: v })} />
                </Row>
              )}
              {show('xshare') && inputs.xdist === 'binary' && (
                <Row label={t('xshare')}>
                  <NumberInput live value={inputs.xshare} onChange={(v) => v !== null && setInput({ xshare: v })} step={0.05} min={0.0001} max={0.9999} />
                </Row>
              )}
              {show('xr2') && (
                <Row label={t('xr2')}>
                  <NumberInput live value={inputs.xr2} onChange={(v) => v !== null && setInput({ xr2: v })} step={0.05} min={0} max={0.99} />
                </Row>
              )}
              {show('xdist') && <p className="muted small">{t(inputs.xdist === 'normal' ? 'orNormal' : 'orBinary')}</p>}
              {show('rho0') && (
                <Row label={t('rho0')}>
                  <NumberInput live value={inputs.rho0} onChange={(v) => v !== null && setInput({ rho0: v })} step={0.05} min={-0.99} max={0.99} />
                </Row>
              )}
              <Row label={t('alpha')}>
                <NumberInput live value={inputs.alpha} onChange={(v) => v !== null && setInput({ alpha: v })} step={0.01} min={0.0001} max={0.5} />
              </Row>
              {inputs.analysis !== 'posthoc' && (
                <Row label={t('targetPower')}>
                  <NumberInput live value={inputs.power} onChange={(v) => v !== null && setInput({ power: v })} step={0.05} min={0.05} max={0.9999} />
                </Row>
              )}
              {inputs.analysis !== 'apriori' && (
                <Row label={t(nLabel)}>
                  <NumberInput live value={inputs.n} onChange={(v) => v !== null && setInput({ n: Math.round(v) })} step={1} min={2} />
                </Row>
              )}
              {show('ratio') && (
                <Row label={t('ratio')}>
                  <NumberInput live value={inputs.ratio} onChange={(v) => v !== null && setInput({ ratio: v })} step={0.5} min={0.01} max={100} />
                </Row>
              )}
              {show('groups') && (
                <Row label={t('groups')}>
                  <NumberInput live value={inputs.groups} onChange={(v) => v !== null && setInput({ groups: Math.round(v) })} step={1} min={1} max={200} />
                </Row>
              )}
              {show('df') && (
                <Row label={inputs.test === 'chisq' ? t('chiDf') : t('numDf')}>
                  <NumberInput live value={inputs.df} onChange={(v) => v !== null && setInput({ df: Math.round(v) })} step={1} min={1} max={1000} />
                </Row>
              )}
              {show('measurements') && (
                <Row label={t('measurements')}>
                  <NumberInput live value={inputs.measurements} onChange={(v) => v !== null && setInput({ measurements: Math.round(v) })} step={1} min={2} max={100} />
                </Row>
              )}
              {show('corr') && (
                <Row label={t('corr')}>
                  <NumberInput live value={inputs.corr} onChange={(v) => v !== null && setInput({ corr: v })} step={0.05} min={-0.99} max={0.99} />
                </Row>
              )}
              {show('epsilon') && (
                <Row label={t('epsilon')}>
                  <NumberInput live value={inputs.epsilon} onChange={(v) => v !== null && setInput({ epsilon: v })} step={0.05} min={0.01} max={1} />
                </Row>
              )}
              {show('predictors') && (
                <Row label={t('predictors')}>
                  <NumberInput live value={inputs.predictors} onChange={(v) => v !== null && setInput({ predictors: Math.round(v) })} step={1} min={1} max={500} />
                </Row>
              )}
              {show('tested') && (
                <Row label={t('tested')}>
                  <NumberInput live value={inputs.tested} onChange={(v) => v !== null && setInput({ tested: Math.round(v) })} step={1} min={1} max={500} />
                </Row>
              )}
              {show('covariates') && (
                <Row label={t('covariates')}>
                  <NumberInput live value={inputs.covariates} onChange={(v) => v !== null && setInput({ covariates: Math.round(v) })} step={1} min={1} max={100} />
                </Row>
              )}
              {show('parent') && (
                <Row label={t('parent')}>
                  <select className="select" value={inputs.parent} onChange={(e) => setInput({ parent: e.target.value as Inputs['parent'] })}>
                    <option value="normal">{t('pNormal')}</option>
                    <option value="logistic">{t('pLogistic')}</option>
                    <option value="laplace">{t('pLaplace')}</option>
                    <option value="min_are">{t('pMin')}</option>
                  </select>
                </Row>
              )}
            </Section>
            <Section title={t('notes')}>
              <textarea className="input notes" rows={3} value={proj.notes} placeholder={t('notesHint')} onChange={(e) => change((p) => ({ ...p, notes: e.target.value }), false)} />
            </Section>
          </section>

          <section className="results-col">
            {!r ? (
              <div className="result-card error">
                <span className="label">{t('cannot')}</span>
                <p>{(calc as { error: string }).error}</p>
              </div>
            ) : (
              <>
                <div className="result-card">
                  {inputs.analysis === 'apriori' && (
                    <div className="headline">
                      <span className="label">{info.unit === 'pairs' && inputs.test !== 'corr' ? t('requiredPairs') : twoGroup(inputs.test) || inputs.groups > 1 ? t('requiredTotal') : t('requiredN')}</span>
                      <span className="big">{r.sizes.total.toLocaleString()}</span>
                      <span className="sub">
                        {r.sizes.n2 !== undefined
                          ? t('groupSizes', { n1: r.sizes.n1, n2: r.sizes.n2 })
                          : ['anova1', 'anova_fixed', 'rm_within', 'rm_between', 'rm_interaction'].includes(inputs.test) && inputs.groups > 1
                            ? t('perGroup', { n: r.sizes.total / inputs.groups })
                            : ''}
                      </span>
                    </div>
                  )}
                  {inputs.analysis === 'sensitivity' && (
                    <div className="headline">
                      <span className="label">{t('detectable')}</span>
                      <span className="big">
                        {info.effect.symbol} = {r.effect.toFixed(4)}
                      </span>
                      <span className="sub">{word ? t('sizeWord', { word: loc(word) }) : ''}</span>
                    </div>
                  )}
                  {inputs.analysis === 'posthoc' && (
                    <div className="headline">
                      <span className="label">{t('power')}</span>
                      <span className="big">{r.power.toFixed(4)}</span>
                      <span className="sub">{r.sizes.n2 !== undefined ? t('groupSizes', { n1: r.sizes.n1, n2: r.sizes.n2 }) : `N = ${r.sizes.total}`}</span>
                    </div>
                  )}
                  <dl className="stats-grid">
                    {inputs.analysis === 'apriori' && (
                      <div>
                        <dt>{t('actualPower')}</dt>
                        <dd>{r.power.toFixed(4)}</dd>
                      </div>
                    )}
                    <div>
                      <dt>{t('critical', { stat: r.point.stat === 'x' ? 'x' : r.point.stat })}</dt>
                      <dd>{r.point.critical.map((c) => (r.point.stat === 'x' ? String(c) : c.toFixed(3).replace('-', '−'))).join(', ')}</dd>
                    </div>
                    {r.point.df && (
                      <div>
                        <dt>{t('df')}</dt>
                        <dd>{r.point.df.filter((v) => v !== undefined).map((v) => fmt(v!, 5)).join(', ')}</dd>
                      </div>
                    )}
                    {r.point.ncp !== undefined && (
                      <div>
                        <dt>{t('ncp')}</dt>
                        <dd>{fmt(r.point.ncp, 5)}</dd>
                      </div>
                    )}
                  </dl>
                  {r.notes.length > 0 && (
                    <ul className="notes-list">
                      {r.notes.map((n, i) => (
                        <li key={i}>{loc(n)}</li>
                      ))}
                    </ul>
                  )}
                  {inputs.analysis === 'apriori' && (
                    <div className="dropout">
                      <span>{t('dropout')}</span>
                      <NumberInput live value={Math.round(inputs.dropout * 100)} onChange={(v) => setInput({ dropout: Math.max(0, Math.min(90, v ?? 0)) / 100 })} step={5} min={0} max={90} suffix="%" />
                      {r.recruit && (
                        <strong>
                          {r.recruit.n2 !== undefined
                            ? t('recruitGroups', { n1: r.recruit.n1, n2: r.recruit.n2, n: r.recruit.total })
                            : t('recruit', { n: r.recruit.total }) + (inputs.groups > 1 && ['anova1', 'anova_fixed', 'rm_within', 'rm_between', 'rm_interaction'].includes(inputs.test) ? ` · ${t('perGroup', { n: r.recruit.total / inputs.groups })}` : '')}
                        </strong>
                      )}
                    </div>
                  )}
                </div>

                <div className="chart-card">
                  <div className="chart-head">
                    <Segmented
                      value={chart}
                      options={[
                        { value: 'n', label: t('powerCurve') },
                        { value: 'effect', label: t('effectCurve') },
                        { value: 'dist', label: t('distributions') },
                      ]}
                      onChange={setChart}
                    />
                    <Menu
                      align="right"
                      trigger={(open) => (
                        <button type="button" className="icon-btn" title={t('exportChart')} aria-label={t('exportChart')} onClick={open}>
                          <Download size={14} />
                        </button>
                      )}
                      items={[
                        { label: t('exportPng'), run: () => exportChart('png') },
                        { label: t('exportSvg'), run: () => exportChart('svg') },
                      ]}
                    />
                  </div>
                  {chart === 'dist' ? <DistChart ref={chartRef} result={r} caption={caption(r, lang)} /> : <PowerChart ref={chartRef} result={r} by={chart} caption={caption(r, lang)} />}
                </div>

                <div className="report-card">
                  <div className="chart-head">
                    <Segmented
                      value={reportKind}
                      options={[
                        { value: 'paragraph', label: t('paragraph') },
                        { value: 'protocol', label: t('protocol') },
                      ]}
                      onChange={setReportKind}
                    />
                    <span className="spacer" />
                    <Segmented
                      value={reportLang}
                      options={[
                        { value: 'en', label: 'English' },
                        { value: 'zh', label: '中文' },
                      ]}
                      onChange={setReportLang}
                    />
                  </div>
                  {reportKind === 'paragraph' ? <p className="report-text">{reportText(r, reportLang, APP_VERSION)}</p> : <pre className="protocol">{protocolText(r, reportLang, APP_VERSION)}</pre>}
                  <div className="report-actions">
                    <span className="muted small">{t('reportHint')}</span>
                    <span className="spacer" />
                    <button type="button" className="btn small" onClick={() => copyText(reportKind === 'paragraph' ? reportText(r, reportLang, APP_VERSION) : protocolText(r, reportLang, APP_VERSION))}>
                      <Copy size={13} />
                      {t('copy')}
                    </button>
                    <button type="button" className="btn small" onClick={exportReport}>
                      {t('exportReport')}
                    </button>
                    <button type="button" className="btn small" onClick={exportCsv}>
                      {t('exportCsv')}
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>
        </main>
      </div>
      {/* On a phone the number stays in sight while the inputs change */}
      {r && (
        <output className="phone-result">
          <span>{inputs.analysis === 'apriori' ? (info.unit === 'pairs' && inputs.test !== 'corr' ? t('requiredPairs') : twoGroup(inputs.test) || inputs.groups > 1 ? t('requiredTotal') : t('requiredN')) : inputs.analysis === 'sensitivity' ? t('detectable') : t('power')}</span>
          <strong>{inputs.analysis === 'apriori' ? r.sizes.total.toLocaleString() : inputs.analysis === 'sensitivity' ? `${info.effect.symbol} = ${r.effect.toFixed(3)}` : r.power.toFixed(3)}</strong>
        </output>
      )}
      {dialog === 'ai' && <AIDialog onClose={() => setDialog(null)} />}
      {dialog === 'effect' && (
        <EffectDialog
          test={inputs.test}
          groups={inputs.groups}
          measurements={inputs.measurements}
          corr={inputs.corr}
          onClose={() => setDialog(null)}
          onApply={(effect, extra) => {
            setInput({ effect, ...(extra.df !== undefined && inputs.test === 'chisq' ? { df: extra.df } : {}), ...(extra.groups !== undefined && inputs.test === 'anova1' ? { groups: extra.groups } : {}) });
            if (extra.groups !== undefined && inputs.test === 'anova1' && extra.groups !== inputs.groups) toast(t('groupsUpdated', { n: extra.groups }));
          }}
        />
      )}
      {dialog && typeof dialog === 'object' && (
        <Confirm
          title={t('deleteQ', { name: dialog.confirm.name })}
          body={t(ONLINE ? 'onlineDelete' : 'deleteBody')}
          danger
          onConfirm={() =>
            api.remove(dialog.confirm.id).then(async () => {
              const l = await api.list();
              setList(l);
              if (dialog.confirm.id === id) {
                if (l.length) setId(l[0].id);
                else newCalc();
              }
            }, (e) => toast(errText(e), 'error'))
          }
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

/** When the test changes, keep what still applies and give sensible values for the rest. */
function testDefaults(test: TestId, cur: Inputs): Partial<Inputs> {
  const info = testInfo(test);
  const prev = testInfo(cur.test);
  const sameEffect = info.effect.symbol === prev.effect.symbol || (['d', 'dz'].includes(info.effect.symbol) && ['d', 'dz'].includes(prev.effect.symbol));
  const out: Partial<Inputs> = { test };
  if (!sameEffect) out.effect = info.conventions ? info.conventions[1] : test === 'prop_one' || test === 'prop_two' ? 0.65 : test === 'logistic' ? 1.5 : cur.effect;
  if (test === 'prop_one' || test === 'prop_two') out.p0 = cur.test === 'prop_one' || cur.test === 'prop_two' ? cur.p0 : 0.5;
  if (test === 'logistic' && cur.test !== 'logistic') out.p0 = 0.3;
  if (test === 'anova1' && cur.groups < 2) out.groups = 3;
  if ((test === 'rm_within' || test === 'rm_between' || test === 'rm_interaction') && !cur.test.startsWith('rm_')) out.groups = test === 'rm_within' ? 1 : 2;
  if (test === 'anova_fixed') out.groups = Math.max(cur.groups, 4);
  if (test === 'reg_increase' && cur.tested > cur.predictors) out.tested = 1;
  return out;
}
