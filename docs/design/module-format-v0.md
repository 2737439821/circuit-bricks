# 模块包格式 v0

- 状态：草案，2026-12-05 随第一个提炼切片落地，案例 1 期间会调整
- 代码：`src/extract/extract.ts`、`src/format/module.ts`
- 产物：`out/modules/<name>/`

## 目录结构

```
<name>/
├── module.yaml              摘要：接口、器件、布局包围盒、来源、证据
├── layout.json              完整布局：器件、焊盘、走线、过孔
├── sch/
│   └── schematic.json       原理图切片：器件、导线、网络标识、接口端口
├── bom.csv                  BOM：位号、数量、器件名、嘉立创料号
└── evidence/
    └── extraction.json      提炼证据：源文件哈希、计数、校验结果
```

v0 从 `.eprj3` / `.epru` / `.epro2` 的 PCB 和原理图图页一起提炼，生成 BOM，不复制封装库文档。规则引用在后续版本补。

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
| `layout.outline` | 模块板框：层 11、线宽 10 mil、矩形路径；CBB 的 PCB 用它建板框 |
| `layout.pours` | 模块范围的覆铜：网络、层、名称、矩形路径；v0 用模块包围盒矩形近似源工程的覆铜区 |
| `interfaces[].net` | 接口网络名 |
| `interfaces[].direction` | v0 统一 `bidirectional`，后续按模块契约细化 |
| `interfaces[].pins` | 模块侧的焊盘：器件位号 + 焊盘号 |
| `interfaces[].peers` | 模块外接在同一网络上的焊盘，用于确认接口对接关系 |
| `interfaces[].port` | 接口网络在 PCB 上的第一个焊盘坐标，相对模块锚点；有焊盘几何时才有 |
| `nets.interface` / `nets.internal` | 接口网络与模块内部网络 |
| `components[]` | 位号、器件名、相对坐标、角度、层；`bodyBBox` 是器件外形包围盒（优先 Component Shape 层，回退丝印） |
| `component-body-overlap` | 选中器件的丝印/本体包围盒两两重叠的对数；源工程布局重叠会如实报出，不阻断提炼 |
| `bom[]` | BOM 行：位号列表、数量、器件名、嘉立创料号（能从器件名解析出来时） |
| `counts` | 器件、焊盘、网络、走线、过孔计数；区分接口网络和内部网络；有原理图时带 `schComponents`、`schWires`、`schPorts`；BOM 行数 |
| `sch.units` / `sch.bbox` / `sch.anchor` | 原理图切片的单位（10 mil）、包围盒和锚点 |
| `sch.ports` | 接口端口：网络名 + 原理图局部坐标 |
| `sch.counts` | 原理图器件、导线、线段、裁剪段、网络标识、端口计数 |
| `evidence.level` | v0 固定 `L1`（结构 + 网表，未做 ERC/DRC） |
| `evidence.validation` | `pass` / `fail` |
| `evidence.checks` | 逐项校验结果 |

## layout.json

`components`、`pads`、`tracks`、`vias`、`pours` 的完整数组，坐标相对 `layout.anchor`；`outline` 是模块板框，层 11、矩形路径。`pads` 带焊盘号、网络、绝对坐标（已按器件角度旋转）、宽高、形状、层和是否镀铜；底层器件的镜像还没有处理。`pours` 是模块范围的覆铜矩形，用来恢复 GND 这类靠铺铜连接的网络。

## sch/schematic.json

原理图切片的完整数据，坐标相对 `sch.anchor`，单位是 10 mil：

- `components`：位号、Device 编号、Symbol 编号、相对坐标、旋转、镜像。
- `wires`：导线按 `lineGroup` 分组，每根带网络名和裁剪后的线段。网络名优先取导线自己的 `NET` 属性，取不到时按端点重合 / T 型连接把导线并组，再从网络标识传播过来。
- `labels`：包围盒内的全局网络标识（`Global Net Name`），位置相对锚点。
- `ports`：接口网络在模块边界上的端口。优先用网络标识的位置；没有标识时用导线被裁到包围盒边界的交点。

## bom.csv

表头 `Designator,Qty,Device,LCSC`。按器件名分组，同器件的多个位号用空格连在一起；料号从器件名尾部的 `_C12345` 解析，解析不出来就留空。v0 不查库存、价格，也不补厂商料号。

## 提炼规则

1. **选器件**：按位号选，至少一个；位号必须在 PCB 文档里存在。
2. **模块网络**：选中器件所有焊盘上的非空网络。
3. **接口网络**：同时出现在未选中器件焊盘上的网络；其余为内部网络。
4. **布局包围盒**：器件坐标和焊盘外形的最大/最小值，四边各加 `--margin`（默认 100 mil）。这样板框不会压在焊盘上。
5. **走线和过孔**：只在「器件包围盒 ± `--track-margin`（默认 20 mil）」内截取，且网络属于模块网络。这样避免把同网络但属于别的电路的铜皮带进来；代价是接口网络在模块边缘会留下短 stub。
6. **原理图包围盒**：选中器件在原理图里的坐标最小/最大值，四边各加 `--sch-margin`（默认 30，单位 10 mil）。
7. **原理图裁剪**：导线和网络标识裁到原理图包围盒内；接口网络的端口优先取包围盒内的网络标识，没有标识时取裁剪后的边界交点。
8. **焊盘几何**：从 FOOTPRINT 文档读 PAD 记录，按器件坐标和角度旋转，算出模块局部坐标；接口端口取该网络第一个有几何的焊盘。
9. **覆铜**：源工程的 POUR 记录里，网络属于模块网络且和模块包围盒相交的，按层收进 `layout.pours`，v0 用模块包围盒矩形近似，不裁剪原始多边形。
10. **相对坐标**：源坐标减锚点，保留 3 位小数；不翻转 Y 轴。

## 校验

| 检查 | 说明 |
|---|---|
| `designators-found` | 所有位号都能找到 |
| `pads-present` | 每个选中器件都有焊盘网络记录 |
| `interfaces-non-empty` | 至少有一个接口网络 |
| `tracks-inside-bbox` | 走线都落在截取范围内 |
| `layout-bbox` | 包围盒尺寸为正 |
| `relative-roundtrip` | 相对坐标加锚点能还原源坐标（抽样） |
| `component-body-overlap` | 报告丝印/本体包围盒重叠对数；源布局重叠不阻断，留给组装阶段判断 |
| `schematic-slice` | 有原理图时：选中的位号都在原理图里，切片有导线和接口端口 |

任何一项失败，CLI 以退出码 1 结束，不写模块包。

## v0 的限制

- 不复制原理图符号和 PCB 封装库，模块包还不是能直接导入 EDA 的工程；CBB 同步路径已经验证。
- BOM 只按器件名整理，基础库器件常常没有嘉立创料号，也没有库存和价格。
- 焊盘几何只处理顶层器件；底层器件的镜像规则、焊盘自身的 `padAngle` 还没处理。
- 覆铜用模块包围盒矩形近似，没有裁剪源工程的多边形，也没有带铺铜规则。
- 原理图没有引脚坐标，导线和器件的连接关系靠网络名和几何近似；端口优先取网络标识位置，不是精确的连接点。
- 接口网络的铜皮是区域截取的结果，接边处是 stub，装配时需要重连。
- 共享网络（GND、VBUS 等）在截取范围内可能带入邻近电路的铜皮，v0 接受这个近似。
- 等级只到 L1：还没做 ERC/DRC、网表断言和布局比对。

## 下一步

1. 处理底层器件的镜像焊盘和焊盘自身角度。
2. 把源工程的覆铜（POURED）带进模块包，恢复 GND/VBUS 这类靠铺铜连接的网络。
3. 加网表断言和 DRC，把等级推到 L2。
4. 定义 `library/index.json` 和规则条目格式。

## 路径坐标

layout.outline.path 和 layout.pours[].path 里的坐标是 **Y 向上** 的 PCB 坐标。写入 PCB_MathPolygon / pcb_PrimitivePour 时直接用同样的笛卡尔坐标，用显式 L 路径；**不要做 Y 取反**，也不要依赖 R 模式的左上角语义。
