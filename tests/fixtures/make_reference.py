# Reference power values computed independently with SciPy, statsmodels and mpmath.
import json, math
from scipy import stats
import mpmath as mp
mp.mp.dps = 30
ref = []
def t_power(df, delta, alpha, tails):
    if tails == 2:
        c = stats.t.isf(alpha/2, df)
        return stats.nct.sf(c, df, delta) + stats.nct.cdf(-c, df, delta)
    c = stats.t.isf(alpha, df)
    return stats.nct.sf(c, df, delta)
for n1, n2, d, a, tails in [(64, 64, 0.5, 0.05, 2), (51, 51, 0.5, 0.05, 1), (20, 40, 0.8, 0.01, 2), (200, 100, 0.2, 0.05, 2)]:
    ref.append({"in": {"test": "t_ind", "analysis": "posthoc", "n": n1, "ratio": n2 / n1, "effect": d, "alpha": a, "tails": tails}, "power": float(t_power(n1 + n2 - 2, d * math.sqrt(n1*n2/(n1+n2)), a, tails))})
for n, d, a, tails in [(34, 0.5, 0.05, 2), (12, 1.0, 0.05, 1), (300, 0.15, 0.001, 2)]:
    ref.append({"in": {"test": "t_paired", "analysis": "posthoc", "n": n, "effect": d, "alpha": a, "tails": tails}, "power": float(t_power(n - 1, d * math.sqrt(n), a, tails))})
def f_power(d1, d2, lam, a):
    return float(stats.ncf.sf(stats.f.isf(a, d1, d2), d1, d2, lam))
for N, k, f, a in [(180, 4, 0.25, 0.05), (60, 3, 0.4, 0.01), (400, 5, 0.1, 0.05)]:
    ref.append({"in": {"test": "anova1", "analysis": "posthoc", "n": N, "groups": k, "effect": f, "alpha": a}, "power": f_power(k-1, N-k, f*f*N, a)})
for N, p, f2 in [(92, 5, 0.15), (50, 2, 0.1), (300, 10, 0.03)]:
    ref.append({"in": {"test": "reg_r2", "analysis": "posthoc", "n": N, "predictors": p, "effect": f2}, "power": f_power(p, N-p-1, f2*N, 0.05)})
ref.append({"in": {"test": "reg_increase", "analysis": "posthoc", "n": 120, "predictors": 6, "tested": 2, "effect": 0.08}, "power": f_power(2, 120-6-1, 0.08*120, 0.05)})
for N, k, m, r, e, f in [(28, 1, 3, 0.5, 1, 0.25), (40, 2, 4, 0.6, 0.7, 0.2)]:
    ref.append({"in": {"test": "rm_within", "analysis": "posthoc", "n": N, "groups": k, "measurements": m, "corr": r, "epsilon": e, "effect": f}, "power": f_power((m-1)*e, (N-k)*(m-1)*e, f*f*N*m*e/(1-r), 0.05)})
    ref.append({"in": {"test": "rm_interaction", "analysis": "posthoc", "n": N + 2, "groups": 2, "measurements": m, "corr": r, "epsilon": e, "effect": f}, "power": f_power((2-1)*(m-1)*e, (N+2-2)*(m-1)*e, f*f*(N+2)*m*e/(1-r), 0.05)})
ref.append({"in": {"test": "rm_between", "analysis": "posthoc", "n": 86, "groups": 2, "measurements": 3, "corr": 0.5, "effect": 0.25}, "power": f_power(1, 84, 0.0625*86*3/(1+2*0.5), 0.05)})
for N, w, df in [(88, 0.3, 1), (200, 0.2, 4)]:
    ref.append({"in": {"test": "chisq", "analysis": "posthoc", "n": N, "df": df, "effect": w}, "power": float(stats.ncx2.sf(stats.chi2.isf(0.05, df), df, w*w*N))})
# Exact correlation power by high-precision integration of the density of r
def corr_pdf(r, n, rho):
    r, rho = mp.mpf(r), mp.mpf(rho)
    c = (n - 2) * mp.gamma(n - 1) / (mp.sqrt(2 * mp.pi) * mp.gamma(n - mp.mpf(1)/2))
    return c * (1 - rho**2)**((n-1)/mp.mpf(2)) * (1 - r**2)**((n-4)/mp.mpf(2)) * (1 - rho*r)**(-(n - mp.mpf(3)/2)) * mp.hyp2f1(mp.mpf(1)/2, mp.mpf(1)/2, n - mp.mpf(1)/2, (1 + rho*r)/2)
for n, rho, tails in [(84, 0.3, 2), (30, 0.5, 1), (200, -0.15, 2)]:
    alpha = 0.05
    t = stats.t.isf(alpha / tails, n - 2)
    rc = t / math.sqrt(t*t + n - 2)
    up = mp.quad(lambda r: corr_pdf(r, n, rho), [rc, rho if rho > rc else (rc + 1)/2, 1])
    lo = mp.quad(lambda r: corr_pdf(r, n, rho), [-1, rho if rho < -rc else (-rc - 1)/2, -rc]) if tails == 2 else 0
    ref.append({"in": {"test": "corr", "analysis": "posthoc", "n": n, "effect": rho, "tails": tails}, "power": float(up + lo)})
    total = mp.quad(lambda r: corr_pdf(r, n, rho), [-1, rho, 1])
    assert abs(total - 1) < 1e-12, total
# Exact binomial test, power by direct summation
def binom_power(n, p0, p1, alpha, tails):
    a = alpha / 2 if tails == 2 else alpha
    upper = [k for k in range(n + 1) if stats.binom.sf(k - 1, n, p0) <= a]
    lower = [k for k in range(n + 1) if stats.binom.cdf(k, n, p0) <= a]
    pw = 0.0
    if (tails == 2 or p1 > p0) and upper: pw += stats.binom.sf(min(upper) - 1, n, p1)
    if (tails == 2 or p1 < p0) and lower: pw += stats.binom.cdf(max(lower), n, p1)
    return float(pw)
for n, p0, p1, tails in [(90, 0.5, 0.65, 2), (40, 0.2, 0.4, 1), (150, 0.7, 0.6, 2)]:
    ref.append({"in": {"test": "prop_one", "analysis": "posthoc", "n": n, "p0": p0, "effect": p1, "tails": tails}, "power": binom_power(n, p0, p1, 0.05, tails)})
# Two proportions, z test with pooled variance under H0
def prop2(n1, n2, p1, p2, alpha, tails):
    pb = (n1*p1 + n2*p2)/(n1+n2); se0 = math.sqrt(pb*(1-pb)*(1/n1+1/n2)); se1 = math.sqrt(p1*(1-p1)/n1 + p2*(1-p2)/n2)
    z = stats.norm.isf(alpha/2 if tails == 2 else alpha); d = abs(p1-p2)
    return float(stats.norm.cdf((d - z*se0)/se1) + (stats.norm.cdf((-d - z*se0)/se1) if tails == 2 else 0))
for n1, n2, p1, p2 in [(170, 170, 0.65, 0.5), (100, 200, 0.3, 0.2)]:
    ref.append({"in": {"test": "prop_two", "analysis": "posthoc", "n": n1, "ratio": n2/n1, "effect": p1, "p0": p2}, "power": prop2(n1, n2, p1, p2, 0.05, 2)})
# One regression coefficient (t test): delta = sqrt(f2 * N), df = N - p - 1
for N, p, f2, tails in [(55, 5, 0.15, 2), (120, 8, 0.05, 1)]:
    ref.append({"in": {"test": "reg_coef", "analysis": "posthoc", "n": N, "predictors": p, "effect": f2, "tails": tails}, "power": float(t_power(N - p - 1, math.sqrt(f2 * N), 0.05, tails))})
# ANCOVA: lambda = f^2 N, df = (df, N - groups - covariates)
for N, k, q, dfn, f in [(158, 3, 1, 2, 0.25), (90, 4, 3, 3, 0.35)]:
    ref.append({"in": {"test": "ancova", "analysis": "posthoc", "n": N, "groups": k, "covariates": q, "df": dfn, "effect": f}, "power": f_power(dfn, N - k - q, f*f*N, 0.05)})
# Factorial ANOVA (main effect or interaction)
ref.append({"in": {"test": "anova_fixed", "analysis": "posthoc", "n": 158, "groups": 6, "df": 2, "effect": 0.25}, "power": f_power(2, 152, 0.0625*158, 0.05)})
print(json.dumps(ref, indent=1))
