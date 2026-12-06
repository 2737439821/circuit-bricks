# CircuitBricks · 电路积木

可验证的电路模块经验库 + AI 模块化电路组装。

参赛话题：#嘉立创EDA AI生态热身赛 #嘉立创EDA CLI API AI硬件开发工具生态热身赛

> **项目状态：开发中，2026-12-05 已提交报名立项（审核中）。**
> 本文的「目标」和「计划」描述的是立项目标；目前提炼切片、CBB 同步和装配脚本生成已落地（见「本地开发」），整板导入、校验和回流还没有端到端验证。完成情况以[目标验收表](docs/acceptance.md)为准，只有通过验证的项目才会标记为已验证并附上证据。

## 这是什么

CircuitBricks 让 AI 出板时不再每次从零画电路，而是用**经过验证的标准电路模块**组装整板。

| 部分 | 位置 | 内容 |
|---|---|---|
| 模块化组装 | 仓库根目录（Agent Skill / CLI） | 规划、组装、校验：选模块、适配接口、落工程、整板复验，输出工程、制造文件和验证报告 |
| 模块经验库 | `library/` | 提炼、入库维护的纯文本模块包：原理图、PCB 布局布线、BOM、接口契约、来源许可证、验证记录；规则和配方后续加入 |

分工很简单：经验库回答「有什么可复用的」，规划、组装、校验回答「怎么拼成一块能打样的板」，提炼和入库把新子电路和失败修复送回库里。用得越久，可复用的模块越多，出板越稳。

## 解决什么问题

- **AI 现画电路不稳定。** 每次生成的网表都可能不同，需要大量人工核对和调试。
- **成熟设计无法复用。** 验证过的子电路散落在各个工程里，新项目不能直接拿来用。
- **模块拼起来没人管接缝。** 现有的“AI 找模块、放模块”止步于原理图，模块之间的接口、PCB 上的拼接和整板复验没有工具覆盖。

## 与官方“复用模块AI助手”的分工

| | 官方复用模块AI助手 | CircuitBricks |
|---|---|---|
| 找模块、放单个模块 | 支持 | 支持 |
| 从原理图选中电路建模块 | 支持，需要画布可见 | 从 `.eprj3` 工程离线提炼，连同 PCB 布局布线和 BOM |
| 用多个模块拼出整板 | 不涉及 | 一句需求出发，含模块间布局布线 |
| 接口契约校验 | 不涉及 | 不兼容的组合会被明确报告 |
| 整板 ERC/DRC 复验与制造文件 | 不涉及 | 支持 |
| 模块的来源、许可证、验证等级 | 不涉及 | 每个模块必填 |
| 开源模块库 | 不涉及 | 独立仓库，接受社区贡献 |

## 工作原理

| 步骤 | 做什么 | 模型是否介入 |
|---|---|---|
| 提炼 | 从已有 `.eprj3` 工程离线抽取子电路，原理图、PCB 布局布线、BOM 一起带走 | 识别模块边界 |
| 规划 | 需求转规格，选模块，决定接口如何适配 | 是 |
| 组装 | 通过 `lceda-pro` 命令行落工程：拼原理图、模块布局块落位、模块间布线和铺铜 | 否 |
| 校验 | 接口契约检查、全板 ERC/DRC、模块内布局与模块包比对、网表断言 | 读结果提修复建议 |
| 入库 | 新板子的子电路沉淀为模块包，带来源、许可证和验证等级 | 否 |

模型只做判断，不做计算。参数值、布局、落工程和校验都由确定性代码完成，所以同一份输入可以复现，也便于横向对比不同厂商的模型。

## 架构

目标架构如下图。图里的模块是设计目标，已落地的只有提炼切片；进度以[目标验收表](docs/acceptance.md)为准。

图分两块：下方是模块经验库，上方主链路是模块化组装。主链路上加了**契约闸门**和**校验门栈**；模型判断统一走**模型适配层**，EDA 调用收在 **EDA 网关**里。

![CircuitBricks 目标架构](docs/architecture/circuitbricks-architecture.png)

- 交互版（下载后用浏览器打开；GitHub 不渲染 HTML）：[circuitbricks-architecture.html](docs/architecture/circuitbricks-architecture.html)
- 图的说明、源文件与重新生成方法：[docs/architecture/](docs/architecture/README.md)

## 技术路线

2026-12-04 在嘉立创EDA专业版 4.1.126 上做完了第一周的真机探测，依据见[探测记录](probes/README.md)。下面是据此定下的做法。落工程、组装和校验的代码还没写；提炼切片已经落地，见「本地开发」。

**落工程**

- 原理图：用 Source 接口放器件和网络标识，用画布接口连线。Source 接口画的导线互不连通，`update` 会丢器件绑定。写完必须读网表核对。
- 模块：把模块铺进图页（`placeCbbSchematicPage`），再从原理图导入 PCB。模块的布局和走线会整块带出，相对坐标不变。
- PCB：导入之后锁定模块内的器件和走线，只对模块间的网络自动布线，铺铜重算，跑 DRC。

**校验**

- 文件里能认出模块内容：铺入的器件带 `Reuse Block` 属性，归在以模块命名的 `GROUP` 里。
- 「模块内布局与模块包一致」的比对方法是：模块里的图元坐标减去同一个基准点，与模块包逐一比对。

**在 4.1.126 上的限制**

- 模块必须先进云端个人库，要登录联网。从归档文件放置模块的接口没有实现，离线分发模块暂时没有接口可用。
- 模块符号实例放不上，模块只能展开铺在图页上，不能收成一个块符号。
- 模块符号不会跟着原理图生成。

**待定**

- 经验库的模块怎么进用户的 EDA。备选做法是直接往 `.eprj3` 工程文件里写模块副本：普通工程和模块归档是同一套记录流。写进去之后编辑器是否识别，还没有验证。
- 在编辑器界面里手动放置模块符号是否正常。这一步需要人来操作。
- 半离线模式下能不能用个人库里的模块。

## 目标验收表

完整表格见 [docs/acceptance.md](docs/acceptance.md)。验收表里还没有标记完成的项目；A1 提炼已有代码，但还没达到验收标准，仍按未开始计。

| 编号 | 目标 | 状态 |
|---|---|---|
| A1 | 模块提炼：从已有工程抽出模块包，网表与布局保持一致 | 未开始 |
| A2 | 模块化出板：一句需求生成完整工程，ERC/DRC 通过，制造文件齐全 | 未开始 |
| A3 | 接口契约校验：不兼容的组合被明确报告 | 未开始 |
| A4 | 可信与回流：模块可追溯，新子电路可入库，模块升级可同步 | 未开始 |
| A5 | 可度量：至少 3 个可复现测试案例，并与“从零生成”做对比 | 未开始 |
| A6 | 实板验证：一块模块化组装的板子打样并实测 | 未开始 |
| A7 | 模型接入：记录模型名称与版本，至少 1 家厂商实测通过 | 未开始 |

## 当前进展

- 2026-12-05：报名立项已提交（审核中），提交稿不入库。
- 真机探测 1–10 完成，记录在 [probes/](probes/README.md)。
- 练习板改版 V2 完成，BOM、坐标文件、Gerber 已导出。
- 目标架构图更新，说明见 [docs/architecture/](docs/architecture/README.md)。
- 提炼切片 v0 落地：离线解析 `.eprj3` / `.epru` / `.epro2`，按位号同时提取 PCB 布局、原理图切片和 BOM，输出模块包；15 个单元测试和类型检查通过，已在 V1/V2 练习板上验证。
- CBB 同步和放置验证通过：把 USB-C 模块（5 器件、31 段导线、2 个端口、24 段走线）重放进个人库的测试复用模块，铺进测试工程 `261205Test` 并导入 PCB，5 个器件相对布局整体保持；测试 CBB 已删除。记录见 [docs/design/cbb-spike-2026-12-05.md](docs/design/cbb-spike-2026-12-05.md)。
- 焊盘几何落地：从 FOOTPRINT 的 PAD 记录算绝对坐标，USB-C 模块 24/24、555 模块 32/32 焊盘都有坐标，接口带 `port`。连通性审计发现 USB-C 有 6 个 GND 焊盘没有走线端点，靠源工程覆铜连接。
- 原理图重放改成**按实际引脚放网络标签**：Source 接口画的导线不会出现在画布/放置结果里，改成在每个引脚上放网络标签；`$1N1` 这类非法标签名映射成 `NET1`，PCB 走线和覆铜同步映射。USB-C CBB 现在有 18 个标签，555 有 31 个。
- 并发签出闸门 v0 落地：`cb checkout <工程名>` 会检查 `lceda-pro session list`，目标工程已打开就拒绝，签出后写本地锁；`cb release` 释放。对应立创 EDA 严格模式的「同一页不能同时签出」，不替代云端互斥，只挡在操作前。说明见 [concurrency-strict-mode.md](docs/design/concurrency-strict-mode.md)。
- 整板验证脚本 v0 落地：`cb validate <工程UUID>` 生成遍历所有板的 ERC + PCB DRC 脚本，`passed` 只在每块板 ERC 0、PCB DRC 0 时为 true。模块 CBB 的 DRC 只算冒烟，不作为验收证据；说明见 [validation-v0.md](docs/design/validation-v0.md)。
- 区域化布局 v0：`planRegions()` 按模块本体 bbox 分配区域，连接器模块贴板框边；USB-C 贴左 + 555 贴右、gap 100 时板宽约 1523 mil、面积约 1.42M mil²，比固定 1500/850 少约 32%。自动组装将改为区域重放，不再整块铺 CBB。说明见 [region-layout-v0.md](docs/design/region-layout-v0.md)。
- 模块可靠性检查 v0 落地：`cb check` 输出 `body-overlap`（review，需用户决定）、`pad-disconnected`、`outline-coverage`、原理图位号/空网/单焊盘网络/GND、接口缺 port 等风险报告；`cb review` 记录人工复审，`libraryReady` 只有在批准后才为 true。实测 555 剩 1 对本体框重叠（C9-U2，焊盘不重叠）、USB-C 无重叠。格式见 [module-check-v0.md](docs/design/module-check-v0.md)。
- `cb assemble` 装配脚本 v0 落地：`board.yaml` 指定目标工程、模块 CBB 和放置位置，生成「铺模块图页 → 导入 PCB」的 EDA 脚本；命令不连 EDA，端到端导入等一个新的空工程复验。格式见 [assembly-plan-v0.md](docs/design/assembly-plan-v0.md)。
- 丝印本体包围盒落地：从 FOOTPRINT 的顶层丝印 POLY/FILL 算每个器件的本体框，随 `components[].bodyBBox` 输出；提炼时报告重叠对数。实测 555 模块源布局已有 7 对重叠（U2-C3、U2-C9、C3-C5、C3-R6、R5-R6、D1-R8、Q1-Q2），USB-C 有 2 对，说明截图里的重叠来自源布局，不是导入漂移。下一步用这些框做组装阶段的模块间距限制。
- CBB 的 DRC 从 44 条降到 **6 条**：包围盒把焊盘外形算进去，覆铜改到走线放完之后重建；剩下 6 条都是 USB-C 混合封装 SMD 端子的未连接，下一步按同号通孔焊盘补短线或标 no-connect。
- `cb sync` 脚本原型落地：模块包加板框，`sync` 生成 EDA invoke 脚本；实测生成脚本能建 CBB、按 PCB 坐标落位、画板框、放 24 段走线和 2 块覆铜，回读 5 个器件、1 条板框、2 块覆铜。DRC 仍未通过，下一步对齐网络。

## 计划的测试案例

| 案例 | 输入 | 预期结果 |
|---|---|---|
| 1 提炼 | 若干带开放许可证的 `.eprj3` 工程，候选来源见[开源广场调研](docs/research/oshwhub-practice-circuit.md) | 抽出至少 6 个模块包，网表与源工程一致，PCB 相对坐标不变 |
| 2 组装 | 一句需求 | 用库中模块拼出整板，ERC 0 错误、DRC 0 错误，模块内布局与模块包一致，制造文件齐全 |
| 3 回流与同步 | 案例 2 的新子电路入库，再修改库中一个模块 | 新模块可被复用；升级后差异只包含预期变更，复验通过 |
| 异常 | 库里缺模块，或接口不兼容 | 明确报告冲突并给出替代方案，不静默通过 |

每个案例都会附运行命令和预期结果，实现后补充到本文。

## 开发计划

| 时间 | 内容 |
|---|---|
| 2026-12-04 至 12-11 | 环境搭建、官方练习、真机探测、技术路线（已完成）；提炼切片提前开始 |
| 12-12 至 12-24 | 模块包格式与提炼，案例 1 |
| 12-25 至 2027-01-07 | 组装与校验闭环，案例 2，冻结打样板设计 |
| 01-08 至 01-14 | 回流与同步、对比实验、多模型验证 |
| 01-15 至 01-21 | 打样板实测与修复 |
| 01-22 至 01-31 | 测试脚本固化、文档、演示视频、提交 |

## 仓库结构

```
circuit-bricks/
├── README.md
├── package.json         Node 项目配置与命令
├── tsconfig.json        类型检查配置
├── docs/
│   ├── acceptance.md    目标验收表
│   ├── architecture/    目标架构图，说明见 docs/architecture/README.md
│   │   ├── circuitbricks-architecture.html  交互版
│   │   ├── circuitbricks-architecture.png   预览图
│   │   └── circuitbricks-architecture.json  Archify 源文件
│   ├── design/          格式与命令面草案
│   │   ├── module-format-v0.md  模块包格式 v0
│   │   ├── cli-surface.md       CLI 命令面 v0
│   │   ├── assembly-plan-v0.md  装配计划 v0
│   │   ├── module-check-v0.md   模块可靠性检查 v0
│   │   ├── concurrency-strict-mode.md 工程签出与并发控制
│   │   ├── local-vs-cloud-workflow.md 本地工程与云端工程的操作方式
│   │   ├── validation-v0.md     整板验证分层
│   │   └── cbb-spike-2026-12-05.md  CBB 同步验证记录
│   └── research/        调研笔记
│       ├── oshwhub-practice-circuit.md     开源广场上的 TP4056 充电与 555 呼吸灯工程
│       ├── component-layout-guidelines.md  板上各器件的布局布线要求
│       └── concurrent-eda-collaboration.md 并发编辑与「AI 画板、人同时看」的调研
├── library/             模块经验库，说明见 library/README.md
├── probes/              真机探测记录，总览见 probes/README.md
│   └── scripts/         探测脚本
├── src/                 提炼与组装核心代码（TypeScript）
│   ├── cli.ts           命令行入口
│   ├── eprj3/           .eprj3 / .epru 记录流解析
│   ├── board/           PCB 与原理图模型
│   ├── extract/         模块提炼
│   ├── format/          模块包输出
│   ├── module/          模块包读取
│   ├── check/           模块可靠性检查与人工复审
│   ├── lock/            工程签出与会话检查
│   ├── sync/            同步计划与 CBB 脚本生成
│   ├── assemble/        装配计划、区域规划与铺模块脚本生成
│   └── validate/        整板 ERC/DRC 脚本生成
├── tests/               单元测试（node:test）
└── LICENSE
```

其余目录会随开发逐步补充。

## 环境要求

当前使用的环境：

- 嘉立创EDA专业版 4.1.126，含 `lceda-pro` 命令行。命令行内置于客户端，不需要单独安装，安装包会把它加入 PATH。官方练习在 4.1.123 上也跑通过
- Node.js 24，直接运行 TypeScript，不需要构建

环境探测记录见 [probes/README.md](probes/README.md)。

## 本地开发

需要 Node.js 24，直接运行 TypeScript，不需要构建。

```bash
npm install
npm test
npm run typecheck
```

`npm test` 跑 25 个单元测试，测试用合成夹具，不依赖用户的工程文件。模块包默认输出到 `out/modules/`，检查报告输出到 `out/checks/`，同步脚本输出到 `out/sync/`，装配脚本输出到 `out/assemble/`，都已在 `.gitignore` 里，不入库。

当前可运行的是提炼切片、可靠性检查、同步脚本生成和装配脚本生成：从工程提取模块包（PCB 布局、原理图切片、BOM），检查模块风险，把模块包整理成 CBB 同步脚本，再按装配计划生成「铺模块 → 导入 PCB」的脚本；这些步骤都不需要打开工程。

```bash
node src/cli.ts inspect "<工程.epro2>"
node src/cli.ts extract "<工程.epro2>" --designators U1,R1 --name my-module --out out/modules
node src/cli.ts check out/modules/my-module --out out/checks
node src/cli.ts review out/modules/my-module --approve --reviewer "张三"
node src/cli.ts checkout 261205Test
node src/cli.ts sync out/modules/my-module --out out/sync
node src/cli.ts assemble boards/usb-555-demo.yaml --out out/assemble
node src/cli.ts validate <工程UUID> --out out/validate
node src/cli.ts release 261205Test
```

同步和装配脚本的执行需要 EDA 登录，命令和注意事项见 [cli-surface.md](docs/design/cli-surface.md)。

## 许可证

[MIT](LICENSE)
