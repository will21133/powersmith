# Powersmith：样本量和统计功效计算

“样本量是怎么定的？” Powersmith 给你一个数，再加一段能解释这个数的文字。免费，打开网页就能用，也有 Mac、Windows 和 Linux 版。

[**在线使用**](https://will21133.github.io/powersmith/online/?lang=zh) · [**下载**](https://github.com/will21133/powersmith/releases/latest) · [数字是怎么核对的](https://will21133.github.io/zh/checks/) · [English](../README.md)

![中等效应需要 128 人，由两组均值算效应量，按 15% 流失要招 152 人，以及写好的段落](images/demo-zh.gif)

动图里的例子：两组比较，中等效应（d = 0.5），α = .05，功效 .80，每组需要 64 人。考虑 15% 的流失，每组要招 76 人，方法部分的文字已经写在曲线下面。

覆盖大多数研究会用到的检验：t 检验、方差分析（含重复测量和协变量）、线性和逻辑回归、相关、卡方、比例，以及秩检验。

## 难的是效应量

没有软件能替你决定它。按可信程度排：

1. 同类研究的结果。发表出来的效应往往偏大，要留余地。
2. 实际上有意义的最小差异。
3. 预实验，但样本小，估计很不准。
4. 都没有，才用 Cohen 的小、中、大标准，并在文中说明。

“从数据计算”可以把均值和标准差、η²、R² 或百分比换算成需要的效应量。

## 为什么不用 G*Power

完全可以用。G*Power 免费，Mac 和 Windows 都有，支持的检验更多，也被信任了很多年。在 G*Power 的示例上，两者结果一致；区别在于用起来的感觉：Powersmith 会算上流失率，用中文或英文讲清楚要填什么，并写好那段文字。它没有逻辑回归和泊松回归。结构方程和多层模型的样本量要靠模拟，两个软件都算不了。

## 安装

在[下载页](https://github.com/will21133/powersmith/releases/latest)选文件：M 系列芯片的 Mac 用 `arm64.dmg`，Intel 的 Mac 用 `x86_64.dmg`，Windows 10 / 11 用 `x64-setup.exe`。Linux 有 `.deb`（Ubuntu 22.04 或更新）和 `.AppImage`。

第一次打开时系统会警告，因为我没有买开发者证书。Mac 请到“系统设置 → 隐私与安全性”点“仍要打开”；Windows 点“更多信息 → 仍要运行”。安装包由 [GitHub Actions](https://github.com/will21133/powersmith/actions) 用这里的代码公开构建。不用联网，不用注册。只有在你让它检查新版本时才会联网，向 GitHub 问一下版本号，别的什么都不发。

## 配合 AI 助手

如果你在用 Claude 这类支持 MCP 的助手，它可以用 Powersmith 来算，而不是凭感觉猜。计算会保存下来，你可以逐项核对。[怎么连接](ai-assistants.zh-CN.md)。不用 AI 也不影响任何功能。

## 常见问题

**先验、事后、敏感性分析有什么区别？**
先验分析在研究前算需要的样本量；事后分析给出已完成研究对某个效应的功效；敏感性分析给出给定样本能检测的最小效应，收集数据后报告它通常更有意义。

<details>
<summary><b>完整功能清单</b></summary>

- **均值**：独立样本 t 检验（两组人数可以不等）、配对样本 t 检验、单样本 t 检验；Mann–Whitney U 检验、Wilcoxon 符号秩检验（A.R.E. 方法）。
- **方差分析与协方差分析**：单因素组间；多因素主效应与交互作用；含协变量的协方差分析；重复测量的组内因素、组间因素、组内 × 组间交互（可设测量间相关和非球形校正 ε），SPSS 给出的重复测量偏 η² 会正确换算。
- **回归**：多元回归 R² 是否为零、新增预测变量带来的 R² 增量、单个回归系数（t 检验）。逻辑回归：单个预测变量（连续值或是/否），用比值比表示（Wald 检验，Demidenko 2007，已用 WebPower 和模拟研究核对）。
- **相关**：Pearson r（二元正态模型下 r 的精确分布）。
- **频数**：χ² 拟合优度检验与列联表（Cohen w）。
- **比例**：单样本比例与常数比较（精确二项检验）、两独立样本比例（z 检验）。

效应量可以从数据算出：两组均值和标准差 → d；配对数据 → dz；各组均值或 η² → f；R² 或 R² 增量 → f²；预期比例、列联表或 Cramér V → w；优势比 → d。也可以一键使用 Cohen 的小/中/大标准。

</details>

## 从源码运行

需要 Node.js 22.18 或更新版本。

```bash
git clone https://github.com/will21133/powersmith.git
cd powersmith && npm install
npm run app     # 在浏览器里打开
npm test
```

## 怎么做出来的

我是学生，开发时大量借助了 AI 编程工具，提交记录里都看得到。概率分布和 SciPy、高精度数值积分对照测试，结果和 G*Power 的示例对照。

## 相关工具

同一作者的其他免费开源软件（[网站](https://will21133.github.io/zh/)）：[Plotsmith](https://github.com/will21133/plotsmith)（科研绘图与曲线拟合）、[Semsmith](https://github.com/will21133/semsmith)（结构方程模型）、[Qualsmith](https://github.com/will21133/qualsmith)（访谈与质性编码）、[DOEsmith](https://github.com/will21133/doesmith)（试验设计与响应面）、[Effismith](https://github.com/will21133/effismith)（效率分析 DEA）、[Tidysmith](https://github.com/will21133/tidysmith)（数据清洗）、[Tracesmith](https://github.com/will21133/tracesmith)（从图表图片取数）、[Phylo Studio](https://github.com/will21133/phylo-studio)（系统发育树）。

## 许可证

[GPL-3.0](../LICENSE)。引用请用[这个文件](../CITATION.cff)。
