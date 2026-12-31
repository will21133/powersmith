# Powersmith: sample size and statistical power

“How did you decide on the sample size?” Powersmith gives you the number and a paragraph that explains it. Free, in the browser or on Mac, Windows and Linux.

[**Use it in the browser**](https://will21133.github.io/powersmith/online/) · [**Download**](https://github.com/will21133/powersmith/releases/latest) · [How the numbers are checked](https://will21133.github.io/checks/) · [中文](docs/README.zh-CN.md)

![128 participants for a medium effect, the effect size from two means, 152 to recruit with 15 percent dropout, and the finished paragraph](docs/images/demo.gif)

In the animation: two groups, a medium effect (d = 0.5), α = .05, power .80. The answer is 64 in each group. With 15 % dropout you have to recruit 76, and the text for your methods section is ready below the curve.

It covers what most studies use: t tests, ANOVA with repeated measures and covariates, linear and logistic regression, correlation, chi-square and proportions, and the rank tests.

## The hard part is the effect size

No program can choose it for you. In order of credibility:

1. Results of similar studies. Published effects tend to be too large, so be careful.
2. The smallest difference that would matter in practice.
3. A pilot study, knowing that small pilots are very imprecise.
4. Cohen's small, medium and large, if there is nothing else. Say so in the text.

**From data…** turns means and standard deviations, η², R² or percentages into the effect size you need.

## Why not G*Power?

By all means use it. G*Power is free, runs on Mac and Windows, covers more tests and has been trusted for years. Powersmith gives the same results on G*Power's examples and differs in comfort: dropout is included, it explains what it needs in plain English or Chinese, and it writes the paragraph. For logistic regression it uses a slightly more cautious formula than G*Power's default, so the numbers differ a little there. It has no Poisson regression. For structural equation or multilevel models you need simulation, which neither does.

## Install

[Download](https://github.com/will21133/powersmith/releases/latest) `arm64.dmg` for a Mac with an M-series chip, `x86_64.dmg` for a Mac with Intel, or `x64-setup.exe` for Windows 10 or 11. For Linux there is a `.deb` (Ubuntu 22.04 or newer) and an `.AppImage`.

The first start brings a warning, because I have not bought a developer certificate. Mac: **System Settings → Privacy & Security → Open Anyway**. Windows: **More info → Run anyway**. The installers are built in public by [GitHub Actions](https://github.com/will21133/powersmith/actions) from the code here. It works offline and has no account. It goes online only when you ask it to check for a new version, and then it asks GitHub for the version number and nothing more.

## With an AI assistant

If you use Claude or another assistant that supports MCP, it can calculate with Powersmith instead of guessing. The calculation is saved, so you can check every input. [How to connect it](docs/ai-assistants.md). Everything works without one.

## FAQ

**What is the difference between a priori, post hoc and sensitivity power analysis?**
A priori finds the sample size needed before a study; post hoc gives the power a completed study had for a given effect; sensitivity gives the smallest effect a given sample could detect, which is the more informative choice after data collection.

<details>
<summary><b>Everything it can do, in detail</b></summary>

| | |
|---|---|
| **Means** | Independent-samples t test (equal or unequal groups), paired t test, one-sample t test; Mann–Whitney U and Wilcoxon signed-rank (A.R.E. method with normal, logistic, Laplace or minimum-A.R.E. parent distribution). |
| **ANOVA and ANCOVA** | One-way between-groups; factorial main effects and interactions; ANCOVA with covariates; repeated measures within factor, between factor and within × between interaction, with the correlation among measures and nonsphericity correction ε. A partial η² from SPSS for a repeated measures design is converted correctly. |
| **Regression** | Multiple regression: R² different from zero, R² increase for added predictors, and a single regression coefficient (t test). Logistic regression: one predictor, a measurement or yes/no, given as an odds ratio (Wald test, Demidenko 2007; checked against WebPower and against simulated studies). |
| **Correlation** | Pearson r against ρ₀ (exact distribution of r under the bivariate normal model). |
| **Frequencies** | χ² goodness of fit and contingency tables (Cohen's w). |
| **Proportions** | One proportion against a constant (exact binomial test), two independent proportions (z test). |
| **Analyses** | A priori (sample size), post hoc (power) and sensitivity (smallest detectable effect); one- or two-tailed; any α and power. |
| **Effect sizes from data** | d from two means and SDs, dz from paired data, f from group means or η², f² from R² or an R² increase, w from expected proportions, a contingency table or Cramér's V, d from an odds ratio. Cohen's small/medium/large values one click away. |
| **Results** | Total and per-group sample sizes, actual power, critical value, df, noncentrality; recruitment numbers for an expected dropout rate (saved with the calculation). |
| **Charts** | Power by sample size, power by effect size, and the test statistic's distribution under H0 and H1 with α and power shaded; export as PNG or SVG with a caption of the inputs. |
| **Report text** | An APA-style paragraph for a methods section, preregistration or ethics application, or a full protocol of all inputs and outputs, in English or Chinese; save as text, or export a power table as CSV. |
| **Saved calculations** | Every calculation is kept with a name and a note on where the effect size came from; undo and redo. |
| **Languages** | English and Simplified Chinese. |
| **AI** | Built-in MCP server with 8 tools. |

</details>

## Running from source

Node.js 22.18 or newer.

```bash
git clone https://github.com/will21133/powersmith.git
cd powersmith && npm install
npm run app     # opens in your browser
npm test
```

## How it was made

I am a student and wrote this with a lot of help from AI coding tools; the commit history shows it. The distributions are tested against SciPy and high-precision integration, and the results against examples from G*Power.

## Related tools

From the same author, all free and open source ([website](https://will21133.github.io)): [Plotsmith](https://github.com/will21133/plotsmith) (scientific figures and curve fitting) · [Semsmith](https://github.com/will21133/semsmith) (structural equation models) · [Qualsmith](https://github.com/will21133/qualsmith) (interviews and qualitative coding) · [DOEsmith](https://github.com/will21133/doesmith) (design of experiments, response surfaces) · [Effismith](https://github.com/will21133/effismith) (efficiency analysis, DEA) · [Tidysmith](https://github.com/will21133/tidysmith) (data cleaning) · [Tracesmith](https://github.com/will21133/tracesmith) (numbers from chart images) · [Phylo Studio](https://github.com/will21133/phylo-studio) (phylogenetic trees).

## License

[GNU General Public License v3.0 or later](LICENSE). Third-party components are listed in the desktop app under `resources/licenses`. To cite Powersmith, use the [citation file](CITATION.cff).
