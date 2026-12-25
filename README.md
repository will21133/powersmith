<p align="center">
  <img src="src-tauri/icons/128x128.png" width="96" height="96" alt="Powersmith icon">
</p>

<h1 align="center">Powersmith</h1>

<p align="center">
  <b>Free, open-source power analysis and sample size calculator for Mac and Windows, a modern alternative to G*Power, with an MCP server so AI assistants can plan your sample size.</b><br>
  t tests, Mann–Whitney and Wilcoxon, correlation, ANOVA (including repeated measures), multiple regression, χ² tests and proportions. A priori, post hoc and sensitivity analysis. Writes the paragraph for your methods section.
</p>

<p align="center">
  <a href="https://github.com/will21133/powersmith/releases/latest">Download</a> ·
  <a href="#features">Features</a> ·
  <a href="#accuracy">Accuracy</a> ·
  <a href="#use-with-ai-assistants-mcp">AI / MCP</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="docs/README.zh-CN.md">中文说明</a>
</p>

<p align="center">
  <a href="https://github.com/will21133/powersmith/actions/workflows/build.yml"><img src="https://github.com/will21133/powersmith/actions/workflows/build.yml/badge.svg" alt="Build"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-blue" alt="GPL-3.0"></a>
  <img src="https://img.shields.io/badge/platform-macOS%20%7C%20Windows-lightgrey" alt="macOS | Windows">
  <img src="https://img.shields.io/badge/MCP-server-6f42c1" alt="MCP server">
</p>

![Powersmith planning a repeated measures study: required sample size, power curve and the report paragraph](docs/images/screenshot.jpg)

## What is Powersmith?

Before running a study you need to know **how many participants** you need. Ethics committees, preregistrations, grant reviewers and thesis supervisors all ask for a justified sample size. Powersmith answers three questions for the tests most studies use:

- **Sample size (a priori):** how many participants are needed to detect the expected effect with the power you want?
- **Power (post hoc):** how likely was a given sample to detect an effect of this size?
- **Effect size (sensitivity):** what is the smallest effect a given sample can reliably detect?

It shows the result with the critical value, degrees of freedom and noncentrality; draws the power curve and the H0/H1 distributions; adds the participants you need to recruit for an expected dropout rate; and **writes a ready-to-paste paragraph** for a methods section (in English or Chinese).

It is a desktop app, works offline, and installs and runs natively on Apple silicon and Intel Macs as well as Windows.

Powersmith also includes a **Model Context Protocol (MCP) server**. Claude and other AI assistants can choose the right test for your design, work out the effect size from what you know (means and SDs from an earlier study, η², R², proportions…), calculate the sample size, and save the calculation for you to check in the app.

## Features

| | |
|---|---|
| **Means** | Independent-samples t test (equal or unequal groups), paired t test, one-sample t test; Mann–Whitney U and Wilcoxon signed-rank (A.R.E. method with normal, logistic, Laplace or minimum-A.R.E. parent distribution). |
| **ANOVA and ANCOVA** | One-way between-groups; factorial main effects and interactions; ANCOVA with covariates; repeated measures within factor, between factor and within × between interaction, with the correlation among measures and nonsphericity correction ε. A partial η² from SPSS for a repeated measures design is converted correctly. |
| **Regression** | Multiple regression: R² different from zero, R² increase for added predictors, and a single regression coefficient (t test). |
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
| **AI** | Built-in MCP server with 8 tools. See below. |

## Accuracy

The probability distributions (normal, t, F, χ², their noncentral versions, the binomial and the exact distribution of the correlation coefficient) are implemented from the standard algorithms and checked in the test suite:

- against **SciPy** for the distributions, and against power values computed independently with **SciPy and mpmath** (high-precision integration for correlations) for every test: agreement to better than 1 part in 10 million;
- against **G*Power worked examples**: for example d = 0.5, α = .05, power = .80 gives 64 per group and an actual power of 0.8014596; dz = 0.5 gives 34 pairs; ρ = .30 gives 84 (exact); f = 0.25 with 3 or 4 groups gives 159 or 180; a 2 × 3 main effect (df = 2, 6 cells) gives 158; f² = 0.15 with 5 predictors gives 92; w = 0.3 (df = 1) gives 88; a repeated measures within factor (f = 0.25, 3 measurements, r = .5) gives 28.

The script that produces the reference values is in [`tests/fixtures/make_reference.py`](tests/fixtures/make_reference.py), so anyone can rerun it.

## Download

Get the installer from the [latest release](https://github.com/will21133/powersmith/releases/latest):

- **macOS** (Apple silicon and Intel): `Powersmith_x.y.z_arm64.dmg` or `_x86_64.dmg`. Open the disk image and drag Powersmith to Applications. The app is not notarised yet, so the first time, right-click Powersmith and choose **Open**.
- **Windows 10 and 11**: `Powersmith_x.y.z_x64-setup.exe`. Installs for the current user, no administrator rights needed.

Every Windows build is installed and started automatically on GitHub Actions, which runs reference calculations and checks the exported report and power table before the installer is published.

## Use with AI assistants (MCP)

In Powersmith, click **Connect AI**. It shows the exact configuration for your computer. For **Claude Desktop**, add it under *Settings → Developer → Edit Config*:

```json
{
  "mcpServers": {
    "powersmith": {
      "command": "/Applications/Powersmith.app/Contents/Resources/resources/node",
      "args": ["/Applications/Powersmith.app/Contents/Resources/resources/server/mcp.mjs"]
    }
  }
}
```

For **Claude Code**:

```bash
claude mcp add powersmith -- /Applications/Powersmith.app/Contents/Resources/resources/node /Applications/Powersmith.app/Contents/Resources/resources/server/mcp.mjs
```

Then ask, for example:

> I'm comparing two teaching methods; earlier studies found a mean difference of 5 points with SD 12. How many students do I need per group for 90% power? I expect 15% dropout.

| Tool | What it does |
|---|---|
| `list_tests` | The tests, their effect sizes, inputs and Cohen's conventions |
| `effect_size` | Effect size from means and SDs, paired data, a t value, group means, η², R², proportions, a contingency table, Cramér's V or an odds ratio |
| `calculate` | A priori, post hoc or sensitivity analysis, with dropout adjustment and the report paragraph (English or Chinese) |
| `power_table` | Power across sample sizes or effect sizes |
| `save_calculation`, `list_saved`, `get_saved`, `delete_saved` | Calculations the user sees and can check in the app |

## How Powersmith compares

| | Powersmith | G*Power | jamovi (jpower) | R (pwr, Superpower) | PASS / nQuery |
|---|---|---|---|---|---|
| Price | Free | Free | Free | Free | Paid |
| Licence | GPL-3.0 | Closed source | Open source | Open source | Proprietary |
| Native on Apple silicon Macs | Yes | No (Intel build; last Mac release 2020) | Yes | Yes | Windows only (PASS) |
| No coding needed | Yes | Yes | Yes | No | Yes |
| Repeated measures ANOVA, ANCOVA | Yes | Yes | No | Yes (Superpower) | Yes |
| Writes the methods paragraph | Yes | No | No | No | Partly |
| AI assistants can operate it (MCP) | Yes | No | No | No | No |

G*Power covers more tests (logistic and Poisson regression, generic distributions, many exact tests), compromise and criterion analyses, and has a long track record; PASS and nQuery cover far more designs. Powersmith focuses on the analyses most studies use, with verified results and a modern interface.

## FAQ

**How do I calculate the sample size for my study?**
Choose the test you plan to run (for example, an independent-samples t test), keep "Sample size" selected, and enter the expected effect size, α (usually .05) and the power you want (usually .80 or .90). Powersmith shows the required sample size and writes the paragraph for your methods section.

**Is there a G*Power alternative for Mac with Apple silicon?**
Yes. Powersmith runs natively on Apple silicon and Intel Macs and on Windows, is free and open source, and its results match G*Power's worked examples.

**Where do I get the effect size from?**
Ideally from earlier studies or a pilot: click **From data…** to compute d, dz, f, f² or w from means and SDs, η², R² or proportions. If nothing is known, Cohen's small/medium/large values are available, but say so in your report.

**What is the difference between a priori, post hoc and sensitivity power analysis?**
A priori finds the sample size needed before a study; post hoc gives the power a completed study had for a given effect; sensitivity gives the smallest effect a given sample could detect, which is the more informative choice after data collection.

**How should I handle dropout?**
Enter the expected dropout rate under the result: Powersmith shows how many to recruit so that enough participants remain.

**Can AI calculate my sample size?**
Yes. Connect Claude Desktop, Claude Code or another MCP client as shown above. The assistant uses Powersmith's verified calculations rather than guessing, and saves the calculation so you can check every input.

**How do I cite Powersmith?**
Use the metadata in [CITATION.cff](CITATION.cff) (GitHub shows a "Cite this repository" button). The methods paragraph already names Powersmith and its version.

## Build from source

Requirements: Node.js 22.18 or newer; for the desktop app also Rust (stable).

```bash
git clone https://github.com/will21133/powersmith.git
cd powersmith
npm install
npm test          # distributions, every test against references, HTTP service and a full MCP session
npm run app       # opens Powersmith in your browser at http://127.0.0.1:5488
npm run desktop   # macOS app and disk image
npm run desktop:win   # Windows installer (run on Windows)
```

Project layout: `core/` distributions, power calculations, effect sizes and report text (pure TypeScript); `app/` local service; `mcp/` MCP server; `web/` React interface; `src-tauri/` desktop shell.

## Related tools

From the same author, all free and open source ([website](https://will21133.github.io)): [Plotsmith](https://github.com/will21133/plotsmith) (scientific figures and curve fitting) · [Semsmith](https://github.com/will21133/semsmith) (structural equation models) · [Qualsmith](https://github.com/will21133/qualsmith) (interviews and qualitative coding) · [DOEsmith](https://github.com/will21133/doesmith) (design of experiments, response surfaces) · [Effismith](https://github.com/will21133/effismith) (efficiency analysis, DEA) · [Tidysmith](https://github.com/will21133/tidysmith) (data cleaning) · [Tracesmith](https://github.com/will21133/tracesmith) (numbers from chart images) · [Phylo Studio](https://github.com/will21133/phylo-studio) (phylogenetic trees).

## Contributing

Bug reports and feature requests are welcome in [Issues](https://github.com/will21133/powersmith/issues). If a result differs from another program, please include all inputs and both results. Pull requests should keep `npm test` and `npm run typecheck` passing.

## Citing Powersmith

If Powersmith helped your work, you can cite it using the metadata in [CITATION.cff](CITATION.cff).

## License

[GNU General Public License v3.0 or later](LICENSE). Third-party components are listed in the desktop app under `resources/licenses`.
