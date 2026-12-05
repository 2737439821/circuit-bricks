# 模块包格式 v0

- 状态：草案，2026-12-05 随第一个提炼切片落地，案例 1 期间会调整
- 代码：`src/extract/extract.ts`、`src/format/module.ts`
- 产物：`out/modules/<name>/`

## 目录结构

```
<name>/
├── module.yaml              摘要：接口、器件、布局包围盒、来源、证据
├── layout.json              完整布局：器件、焊盘、走线、过孔
└── evidence/
    └── extraction.json      提炼证据：源文件哈希、计数、校验结果
```

v0 只从 `.eprj3` / `.epru` / `.epro2` 的 PCB 文档提炼，不复制原理图和封装库文档。原理图切片、BOM 和规则引用在后续版本补。

## module.yaml 字段

| 字段 | 含义 |
|---|---|
| `schema` | 固定 `circuitbricks/module/v0` |
| `name` / `version` / `title` / `description` | 模块标识与说明 |
| `license` | 模块许可证，默认 MIT；来源工程许可证在入库前必须确认 |
| `tags` | 预留 |
| `rules` | 预留，引用 `library/rules/` 里的规则编号 |
| `source.file` | 来源工程，仓库内路径用正斜杠；绝对路径会转成相对路径或只留文件名 |
| `source.sha256` | 来源文件哈希，保证可追溯 |
| `source.designators` | 提炼时选中的位号 |
| `source.extracted_at` | 提炼时间（UTC） |
| `layout.units` | 固定 `mil` |
| `layout.bbox` | 模块局部包围盒 `[0, 0, w, h]` |
| `layout.anchor` | 模块锚点在源工程里的绝对坐标；源坐标减锚点得到模块坐标 |
| `layout.margin` | 包围盒相对器件范围的边距，默认 100 mil |
| `interfaces[].net` | 接口网络名 |
| `interfaces[].direction` | v0 统一 `bidirectional`，后续按模块契约细化 |
| `interfaces[].pins` | 模块侧的焊盘：器件位号 + 焊盘号 |
| `interfaces[].peers` | 模块外接在同一网络上的焊盘，用于确认接口对接关系 |
| `nets.interface` / `nets.internal` | 接口网络与模块内部网络 |
| `components[]` | 位号、器件名、相对坐标、角度、层 |
| `counts` | 器件、焊盘、网络、走线、过孔计数；区分接口网络和内部网络 |
| `evidence.level` | v0 固定 `L1`（结构 + 网表，未做 ERC/DRC） |
| `evidence.validation` | `pass` / `fail` |
| `evidence.checks` | 逐项校验结果 |

## layout.json

`components`、`pads`、`tracks`、`vias` 的完整数组，坐标相对 `layout.anchor`。`pads` 只有位号、焊盘号和网络，没有焊盘几何；v0 的接口用焊盘号表达，不依赖坐标。

## 提炼规则

1. **选器件**：按位号选，至少一个；位号必须在 PCB 文档里存在。
2. **模块网络**：选中器件所有焊盘上的非空网络。
3. **接口网络**：同时出现在未选中器件焊盘上的网络；其余为内部网络。
4. **布局包围盒**：器件坐标的最小/最大值，四边各加 `--margin`（默认 100 mil）。
5. **走线和过孔**：只在「器件包围盒 ± `--track-margin`（默认 20 mil）」内截取，且网络属于模块网络。这样避免把同网络但属于别的电路的铜皮带进来；代价是接口网络在模块边缘会留下短 stub。
6. **相对坐标**：源坐标减锚点，保留 3 位小数；不翻转 Y 轴。

## 校验

| 检查 | 说明 |
|---|---|
| `designators-found` | 所有位号都能找到 |
| `pads-present` | 每个选中器件都有焊盘网络记录 |
| `interfaces-non-empty` | 至少有一个接口网络 |
| `tracks-inside-bbox` | 走线都落在截取范围内 |
| `layout-bbox` | 包围盒尺寸为正 |
| `relative-roundtrip` | 相对坐标加锚点能还原源坐标（抽样） |

任何一项失败，CLI 以退出码 1 结束，不写模块包。

## v0 的限制

- 不包含原理图切片和封装库，模块包暂时只能用于 PCB 布局复用。
- 没有焊盘几何和坐标，接口只能按「位号 + 焊盘号」表达。
- 接口网络的铜皮是区域截取的结果，接边处是 stub，装配时需要重连。
- 共享网络（GND、VBUS 等）在截取范围内可能带入邻近电路的铜皮，v0 接受这个近似。
- 等级只到 L1：还没做 ERC/DRC、网表断言和布局比对。

## 下一步

1. 从封装文档补焊盘几何，导出接口端口坐标。
2. 切片原理图图页，把 `sch/` 加进模块包。
3. 生成 BOM，带嘉立创料号。
4. 加网表断言和 DRC，把等级推到 L2。
5. 定义 `library/index.json` 和规则条目格式。
