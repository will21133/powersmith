// Charts as plain SVG: power by sample size or effect size, and the test statistic's
// distribution under H0 and H1 with the rejection region shaded.
import { forwardRef, useMemo } from 'react';
import { effectCurve, powerAt, powerCurve, twoGroup, type Inputs, type Result } from '../../core/power.ts';
import { dcorr, dnorm, lgamma, pbinom, pfUpper, pnfUpper, pchisqUpper, pnchisqUpper, pnt } from '../../core/dist.ts';
import { testInfo } from '../../core/tests.ts';
import { t } from './i18n.ts';

const W = 560;
const H = 290;
const M = { l: 48, r: 16, t: 26, b: 58 };
const INK = '#1c1c1e';
const GRID = '#ececea';
const BLUE = '#1f5fbf';
const RED = '#c0392b';

function niceTicks(lo: number, hi: number, n = 5): number[] {
  const span = hi - lo || 1;
  const raw = span / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= n) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9 * step; v += step) out.push(Number(v.toPrecision(10)));
  return out;
}

const fmt = (v: number) => {
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e5 || a < 1e-3)) return v.toExponential(1);
  return String(Number(v.toPrecision(4))).replace('-', '−');
};

interface Series {
  pts: [number, number][];
  color: string;
  width?: number;
  dash?: string;
  fill?: string;
}

function Frame({ xs, ys, xlabel, ylabel, children }: { xs: [number, number]; ys: [number, number]; xlabel: string; ylabel: string; children: (X: (v: number) => number, Y: (v: number) => number) => React.ReactNode }) {
  const X = (v: number) => M.l + ((v - xs[0]) / (xs[1] - xs[0] || 1)) * (W - M.l - M.r);
  const Y = (v: number) => H - M.b - ((v - ys[0]) / (ys[1] - ys[0] || 1)) * (H - M.t - M.b);
  const xt = niceTicks(xs[0], xs[1], 6);
  const yt = niceTicks(ys[0], ys[1], 5);
  return (
    <>
      {yt.map((v) => (
        <g key={`y${v}`}>
          <line x1={M.l} x2={W - M.r} y1={Y(v)} y2={Y(v)} stroke={GRID} />
          <text x={M.l - 6} y={Y(v) + 3.5} textAnchor="end" fontSize={10.5} fill="#6b6b70">
            {fmt(v)}
          </text>
        </g>
      ))}
      {xt.map((v) => (
        <text key={`x${v}`} x={X(v)} y={H - M.b + 15} textAnchor="middle" fontSize={10.5} fill="#6b6b70">
          {fmt(v)}
        </text>
      ))}
      <line x1={M.l} x2={W - M.r} y1={H - M.b} y2={H - M.b} stroke={INK} />
      <line x1={M.l} x2={M.l} y1={M.t} y2={H - M.b} stroke={INK} />
      <text x={(M.l + W - M.r) / 2} y={H - M.b + 32} textAnchor="middle" fontSize={11.5} fill={INK}>
        {xlabel}
      </text>
      <text x={12} y={(M.t + H - M.b) / 2} textAnchor="middle" fontSize={11.5} fill={INK} transform={`rotate(-90 12 ${(M.t + H - M.b) / 2})`}>
        {ylabel}
      </text>
      <defs>
        <clipPath id="plot-clip">
          <rect x={M.l} y={M.t} width={W - M.l - M.r} height={H - M.t - M.b} />
        </clipPath>
      </defs>
      <g clipPath="url(#plot-clip)">{children(X, Y)}</g>
    </>
  );
}

const path = (pts: [number, number][], X: (v: number) => number, Y: (v: number) => number) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(2)},${Y(y).toFixed(2)}`).join('');

/** Power against sample size, with the target power and the result marked. */
function Caption({ text }: { text?: string }) {
  if (!text) return null;
  return (
    <text x={8} y={H - 6} fontSize={10} fill="#8a8a90">
      {text}
    </text>
  );
}

export const PowerChart = forwardRef<SVGSVGElement, { result: Result; by: 'n' | 'effect'; caption?: string }>(function PowerChart({ result, by, caption }, ref) {
  const inp = result.inputs;
  const data = useMemo(() => {
    const e = result.effect;
    if (by === 'n') {
      const n = result.sizes.n1;
      const lo = Math.max(2, Math.floor(n * 0.2));
      const hi = Math.max(lo + 4, Math.ceil(n * 2.2));
      const pts = powerCurve({ ...inp, effect: e }, lo, hi, 80);
      // Plot against the total N, which is what people recruit
      return { pts: pts.map((p) => [p.total, p.power] as [number, number]), mark: [result.sizes.total, result.power] as [number, number] };
    }
    const info = testInfo(inp.test);
    const conv = info.conventions;
    let from = 0;
    let to = conv ? Math.max(conv[2] * 1.6, e * 1.6) : 1;
    if (inp.test === 'corr') {
      from = Math.max(-0.95, inp.rho0);
      to = 0.95;
    }
    if (inp.test === 'prop_one' || inp.test === 'prop_two') {
      from = 0.01;
      to = 0.99;
    }
    if (inp.test === 'logistic') {
      from = e < 1 ? Math.max(0.05, e / 2) : 1.001;
      to = e < 1 ? 0.999 : Math.max(2.5, 1 + (e - 1) * 2);
    }
    const pts = effectCurve({ ...inp }, result.sizes.n1, from, to, 80);
    return { pts: pts.map((p) => [p.effect, p.power] as [number, number]), mark: [e, result.power] as [number, number] };
  }, [result, by]);
  const xs: [number, number] = [data.pts[0][0], data.pts[data.pts.length - 1][0]];
  const info = testInfo(inp.test);
  const target = inp.analysis === 'posthoc' ? null : inp.power;
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} xmlns="http://www.w3.org/2000/svg" fontFamily="-apple-system, 'Segoe UI', Arial, sans-serif" className="chart">
      <rect width={W} height={H} fill="#fff" />
      <Frame xs={xs} ys={[0, 1]} xlabel={by === 'n' ? (twoGroup(inp.test) ? 'N (n₁ + n₂)' : 'N') : `${info.effect.symbol}`} ylabel={t('power')}>
        {(X, Y) => (
          <>
            {target !== null && <line x1={M.l} x2={W - M.r} y1={Y(target)} y2={Y(target)} stroke={RED} strokeDasharray="4 3" strokeWidth={1} />}
            <path d={path(data.pts, X, Y)} fill="none" stroke={BLUE} strokeWidth={2} strokeLinejoin="round" />
            <line x1={X(data.mark[0])} x2={X(data.mark[0])} y1={Y(0)} y2={Y(data.mark[1])} stroke="#9a9aa0" strokeDasharray="2 3" />
            <circle cx={X(data.mark[0])} cy={Y(data.mark[1])} r={4.5} fill={BLUE} stroke="#fff" strokeWidth={1.5} />
          </>
        )}
      </Frame>
      <Caption text={caption} />
    </svg>
  );
});

/** Densities of the test statistic under H0 (central) and H1 (noncentral), rejection region shaded. */
export const DistChart = forwardRef<SVGSVGElement, { result: Result; caption?: string }>(function DistChart({ result, caption }, ref) {
  const inp = result.inputs;
  const n = result.sizes.n1;
  const pt = result.point;
  const data = useMemo(() => densities(inp, n, result), [result]);
  if (!data) return null;
  const ymax = Math.max(...data.h0.map((p) => p[1]), ...data.h1.map((p) => p[1])) * 1.08;
  const crit = pt.critical;
  const inRej = (x: number) => (crit.length === 2 ? x <= crit[0] || x >= crit[1] : data.lowerTail ? x <= crit[0] : x >= crit[0]);
  const shade = (pts: [number, number][]) => {
    // Contiguous pieces of the curve inside the rejection region, closed down to zero
    const pieces: [number, number][][] = [];
    let cur: [number, number][] = [];
    for (const p of pts) {
      if (inRej(p[0])) cur.push(p);
      else if (cur.length) (pieces.push(cur), (cur = []));
    }
    if (cur.length) pieces.push(cur);
    return pieces;
  };
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} xmlns="http://www.w3.org/2000/svg" fontFamily="-apple-system, 'Segoe UI', Arial, sans-serif" className="chart">
      <rect width={W} height={H} fill="#fff" />
      <Frame xs={data.xs} ys={[0, ymax]} xlabel={pt.stat === 'x' ? 'x' : pt.stat} ylabel="">
        {(X, Y) => (
          <>
            {shade(data.h1).map((pc, i) => (
              <path key={`h1${i}`} d={`${path(pc, X, Y)}L${X(pc[pc.length - 1][0])},${Y(0)}L${X(pc[0][0])},${Y(0)}Z`} fill={BLUE} fillOpacity={0.18} />
            ))}
            {shade(data.h0).map((pc, i) => (
              <path key={`h0${i}`} d={`${path(pc, X, Y)}L${X(pc[pc.length - 1][0])},${Y(0)}L${X(pc[0][0])},${Y(0)}Z`} fill={RED} fillOpacity={0.3} />
            ))}
            {data.bars ? (
              <>
                {data.h0.map(([x, y]) => (
                  <rect key={`b0${x}`} x={X(x - 0.4)} y={Y(y)} width={Math.max(1, X(x + 0) - X(x - 0.4))} height={Y(0) - Y(y)} fill={RED} fillOpacity={inRej(x) ? 0.75 : 0.35} />
                ))}
                {data.h1.map(([x, y]) => (
                  <rect key={`b1${x}`} x={X(x)} y={Y(y)} width={Math.max(1, X(x + 0.4) - X(x))} height={Y(0) - Y(y)} fill={BLUE} fillOpacity={inRej(x) ? 0.75 : 0.35} />
                ))}
              </>
            ) : (
              <>
                <path d={path(data.h0, X, Y)} fill="none" stroke={RED} strokeWidth={1.6} />
                <path d={path(data.h1, X, Y)} fill="none" stroke={BLUE} strokeWidth={1.8} />
              </>
            )}
            {crit.map((c) => (
              <line key={c} x1={X(c)} x2={X(c)} y1={Y(0)} y2={M.t} stroke={INK} strokeDasharray="3 3" />
            ))}
          </>
        )}
      </Frame>
      <g fontSize={11} fill={INK}>
        <rect x={W - M.r - 210} y={6} width={10} height={10} fill={RED} fillOpacity={0.6} />
        <text x={W - M.r - 196} y={15}>
          {t('h0')} (α)
        </text>
        <rect x={W - M.r - 120} y={6} width={10} height={10} fill={BLUE} fillOpacity={0.6} />
        <text x={W - M.r - 106} y={15}>
          {t('h1')} ({t('power')})
        </text>
      </g>
      <Caption text={caption} />
    </svg>
  );
});

const deriv = (cdf: (x: number) => number, x: number, h: number) => (cdf(x + h) - cdf(x - h)) / (2 * h);

function tDensity(x: number, df: number): number {
  return Math.exp(lgamma((df + 1) / 2) - lgamma(df / 2) - 0.5 * Math.log(df * Math.PI) - ((df + 1) / 2) * Math.log1p((x * x) / df));
}

/** Points of the H0 and H1 densities over a range that shows both. */
function densities(inp: Inputs, n: number, r: Result): { xs: [number, number]; h0: [number, number][]; h1: [number, number][]; lowerTail?: boolean; bars?: boolean } | null {
  const pt = r.point;
  const N = 160;
  const grid = (lo: number, hi: number) => Array.from({ length: N + 1 }, (_, i) => lo + ((hi - lo) * i) / N);
  if (pt.stat === 't') {
    const df = pt.df![0];
    const d = pt.ncp!;
    const lo = Math.min(-4, d - 4.5);
    const hi = Math.max(4, d + 4.5);
    const h = 1e-3;
    const xs = grid(lo, hi);
    return { xs: [lo, hi], h0: xs.map((x) => [x, tDensity(x, df)]), h1: xs.map((x) => [x, Math.max(0, deriv((v) => pnt(v, df, d), x, h))]) };
  }
  if (pt.stat === 'F' || pt.stat === 'χ²') {
    const [d1, d2] = pt.df!;
    const lam = pt.ncp!;
    const mean1 = pt.stat === 'F' ? ((d1 + lam) / d1) * (d2! > 2 ? d2! / (d2! - 2) : 1) : d1 + lam;
    const hi = Math.max(pt.critical[0] * 2, mean1 * 2.2, 4);
    const xs = grid(hi / N / 2, hi);
    const up0 = pt.stat === 'F' ? (x: number) => pfUpper(x, d1, d2!) : (x: number) => pchisqUpper(x, d1);
    const up1 = pt.stat === 'F' ? (x: number) => pnfUpper(x, d1, d2!, lam) : (x: number) => pnchisqUpper(x, d1, lam);
    const h = hi * 1e-4;
    const cap = (v: number) => Math.min(v, 3);
    return { xs: [0, hi], h0: xs.map((x) => [x, cap(Math.max(0, -deriv(up0, x, h)))]), h1: xs.map((x) => [x, cap(Math.max(0, -deriv(up1, x, h)))]) };
  }
  if (pt.stat === 'r') {
    const xs = grid(-0.995, 0.995);
    return { xs: [-1, 1], h0: xs.map((x) => [x, dcorr(x, n, inp.rho0)]), h1: xs.map((x) => [x, dcorr(x, n, r.effect)]), lowerTail: r.effect < inp.rho0 };
  }
  if (pt.stat === 'z') {
    if (pt.shift !== undefined) {
      const m = pt.shift;
      const xs = grid(-4, m + 4);
      return { xs: [-4, m + 4], h0: xs.map((x) => [x, dnorm(x)]), h1: xs.map((x) => [x, dnorm(x - m)]) };
    }
    // H1: z ~ N(Δ/SE0, (SE1/SE0)²)
    const { n1, n2 } = r.sizes;
    const p1 = r.effect;
    const p2 = inp.p0;
    const pbar = (n1 * p1 + n2! * p2) / (n1 + n2!);
    const se0 = Math.sqrt(pbar * (1 - pbar) * (1 / n1 + 1 / n2!));
    const se1 = Math.sqrt((p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2!);
    const mu = Math.abs(p1 - p2) / se0;
    const s = se1 / se0;
    const lo = Math.min(-4, mu - 4 * s);
    const hi = Math.max(4, mu + 4 * s);
    const xs = grid(lo, hi);
    return { xs: [lo, hi], h0: xs.map((x) => [x, dnorm(x)]), h1: xs.map((x) => [x, dnorm((x - mu) / s) / s]) };
  }
  if (pt.stat === 'x') {
    // Binomial probabilities under p0 and p1, as bars
    const pmf = (k: number, p: number) => pbinom(k, n, p) - pbinom(k - 1, n, p);
    const lo = Math.max(0, Math.floor(Math.min(inp.p0, r.effect) * n - 4 * Math.sqrt(n) - 2));
    const hi = Math.min(n, Math.ceil(Math.max(inp.p0, r.effect) * n + 4 * Math.sqrt(n) + 2));
    const ks = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
    if (ks.length > 400) return null;
    return { xs: [lo - 1, hi + 1], h0: ks.map((k) => [k, pmf(k, inp.p0)]), h1: ks.map((k) => [k, pmf(k, r.effect)]), bars: true, lowerTail: r.effect < inp.p0 };
  }
  return null;
}

/** Recompute a point's power (used to check the chart matches the result). */
export function powerOf(inp: Inputs, n: number) {
  return powerAt(inp, n).power;
}
