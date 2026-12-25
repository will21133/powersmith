# Powersmith：免费开源的统计功效与样本量计算软件（Mac / Windows）

**算出研究需要多少被试，或者给定样本的功效、能检测到的最小效应。可以替代 G*Power，在 Apple 芯片的 Mac 上原生运行；带 MCP 接口，AI 助手可以帮你规划样本量。**

[下载安装包](https://github.com/will21133/powersmith/releases/latest) · [English README](../README.md)

![Powersmith 界面：重复测量设计所需样本量、功效曲线和报告段落](images/screenshot.jpg)

## 它能做什么

开题、预注册、伦理申请、基金申请都会问“样本量是怎么定的”。Powersmith 针对最常用的检验回答三个问题：

- **样本量（先验分析）**：要以期望的功效检测到预期效应，需要多少被试？
- **功效（事后分析）**：给定样本检测到这么大效应的概率是多少？
- **效应量（敏感性分析）**：给定样本能可靠检测到的最小效应是多少？

结果会给出临界值、自由度、非中心参数，画出功效曲线和 H0/H1 分布图，按预计流失率算出需要招募的人数，并**自动写出一段可以直接放进论文方法部分的文字**（中文或英文）。

## 支持的检验

- **均值**：独立样本 t 检验（两组人数可以不等）、配对样本 t 检验、单样本 t 检验；Mann–Whitney U 检验、Wilcoxon 符号秩检验（A.R.E. 方法）。
- **方差分析与协方差分析**：单因素组间；多因素主效应与交互作用；含协变量的协方差分析；重复测量的组内因素、组间因素、组内 × 组间交互（可设测量间相关和非球形校正 ε），SPSS 给出的重复测量偏 η² 会正确换算。
- **回归**：多元回归 R² 是否为零、新增预测变量带来的 R² 增量、单个回归系数（t 检验）。
- **相关**：Pearson r（二元正态模型下 r 的精确分布）。
- **频数**：χ² 拟合优度检验与列联表（Cohen w）。
- **比例**：单样本比例与常数比较（精确二项检验）、两独立样本比例（z 检验）。

效应量可以从数据算出：两组均值和标准差 → d；配对数据 → dz；各组均值或 η² → f；R² 或 R² 增量 → f²；预期比例、列联表或 Cramér V → w；优势比 → d。也可以一键使用 Cohen 的小/中/大标准。

## 准确性

所有概率分布（正态、t、F、χ² 及其非中心分布、二项分布、相关系数的精确分布）都按标准算法实现，并在测试中逐一核对：

- 与 **SciPy**、以及用 **SciPy 和 mpmath**（相关系数用高精度数值积分）独立算出的功效值比较，误差小于千万分之一；
- 与 **G*Power 的示例结果**一致：例如 d = 0.5、α = .05、功效 .80 时每组 64 人，实际功效 0.8014596；ρ = .30 时 84 人；f = 0.25、4 组时 180 人；重复测量组内因素（f = 0.25、3 次测量、r = .5）时 28 人。

## 安装

在 [Releases](https://github.com/will21133/powersmith/releases/latest) 下载：

- **macOS**（Apple 芯片和 Intel）：`Powersmith_x.y.z_arm64.dmg` 或 `_x86_64.dmg`。暂未公证，第一次打开请右键点击 Powersmith 选择“打开”。
- **Windows 10 / 11**：`Powersmith_x.y.z_x64-setup.exe`，不需要管理员权限。

## 让 AI 帮你算样本量（MCP）

在 Powersmith 中点击 **连接 AI**，按提示把配置加到 Claude Desktop 或 Claude Code。然后可以这样说：

> 我要比较两种教学方法，以往研究发现平均相差 5 分、标准差 12。要达到 90% 的功效，每组需要多少学生？预计有 15% 的流失。

AI 会用 Powersmith 经过验证的算法计算，而不是凭感觉估计；它还会把计算保存到软件里，你可以逐项核对输入。

## 常见问题

**Mac 上有没有能替代 G*Power 的软件？**
有。Powersmith 在 Apple 芯片和 Intel 的 Mac 以及 Windows 上都能原生运行，免费开源，结果与 G*Power 的示例一致。

**效应量从哪里来？**
最好来自以往研究或预实验：点“从数据计算…”，用均值和标准差、η²、R² 或比例算出 d、dz、f、f² 或 w。实在没有依据时可以用 Cohen 的标准，但要在报告里说明。

**先验、事后、敏感性分析有什么区别？**
先验分析在研究前算需要的样本量；事后分析给出已完成研究对某个效应的功效；敏感性分析给出给定样本能检测的最小效应，收集数据后报告它通常更有意义。

**流失怎么处理？**
在结果下方填写预计流失率，Powersmith 会算出需要招募多少人，保证最后剩下的人数足够。

## 从源码运行

```bash
git clone https://github.com/will21133/powersmith.git
cd powersmith
npm install
npm test
npm run app       # 在浏览器中打开 http://127.0.0.1:5488
```

## 相关工具

同一作者的其他免费开源软件（[网站](https://will21133.github.io/zh/)）：[Plotsmith](https://github.com/will21133/plotsmith)（科研绘图与曲线拟合）、[Semsmith](https://github.com/will21133/semsmith)（结构方程模型）、[Qualsmith](https://github.com/will21133/qualsmith)（访谈与质性编码）、[DOEsmith](https://github.com/will21133/doesmith)（试验设计与响应面）、[Effismith](https://github.com/will21133/effismith)（效率分析 DEA）、[Tidysmith](https://github.com/will21133/tidysmith)（数据清洗）、[Tracesmith](https://github.com/will21133/tracesmith)（从图表图片取数）、[Phylo Studio](https://github.com/will21133/phylo-studio)（系统发育树）。

## 许可证

[GPL-3.0 或更高版本](../LICENSE)。
