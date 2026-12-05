# 探测 2：官方练习（555 呼吸灯板）

对应清单第 2 项：按报名前的必做练习「做一块锂电池供电的 555 呼吸灯板，要能 Type-C 充电」，用 `lceda-pro` 命令行从空工程做到制造文件。2026-12-04 完成。

## 结论

1. **整条流程不需要登录，全部在本地完成。** 半离线模式下，建 `.eprj3` 工程、从系统库选器件、画原理图、导入 PCB、布局、自动布线、铺铜、DRC、导出 Gerber/BOM/坐标文件都可用。EDA 全程未登录。
2. **内置自动布线器可用。** `pcb_Document.startAutoRouting` 启动后约 14 秒完成，20 个器件、14 个网络全部布通，139 段走线，PCB DRC 0 违规。这给「模块间布线」提供了一个现成的手段。
3. **Source 接口画的导线不会互相连通，和文档描述不符。** `sch_SourcePrimitiveWire.add` 每次调用都生成一个独立的导线组，端点精确重合也不合并，保存后关闭重开也不合并。电气连通只看是否在同一个导线组里。需要分叉、汇合的导线必须用画布接口 `sch_PrimitiveWire.create`，它会把新导线并入已有的组。
4. **`sch_SourcePrimitiveComponent.update` 会弄坏器件绑定。** 用它移动器件后，属性值看起来没变，但 DRC 报 `MISSDEVICE` 和 `MISSFOOTPRINT`，网表里器件名变成空。删除后重新放置可以恢复。
5. **`.eprj3` 文件可以直接按记录解析。** 原理图和 PCB 都是 JSON 记录流，器件坐标、导线、走线、铺铜都在正文里；删除的对象以空正文记录保留。文件里还内嵌了工程库的符号、封装、器件副本。

## 做出的板子

- 工程：`555呼吸灯板`，本地 `.eprj3` 文件夹，1 块板（Board1 → Schematic1 / PCB1）。
- 电路：USB-C 取电（两组 5.1k CC 下拉）→ TP4056（4.7k 设定约 255 mA，TEMP 接地，CHRG 接红色指示灯）→ 2.54 mm 电池座 → TLC555 无稳态（R6 470k、R5 10k、C5 4.7 µF，周期约 3.1 s）→ RC 平滑（10k、47 µF）→ 绿色 LED。共 20 个器件，全部选自系统库的基本件。
- 原理图：20 个器件、24 个电源/地符号、8 个网络标签、7 个不连接标记、41 组导线。原理图 DRC 0 条，网表 14 个网络与设计一致。
- PCB：2000 × 1000 mil（约 50.8 × 25.4 mm），双层，139 段走线，顶层和底层各一块 GND 覆铜，DRC 0 违规，剩余飞线 0。
- 导出：BOM 16 行覆盖 20 个位号，贴片坐标文件 20 行，Gerber 压缩包 14 个文件。

## 关键步骤与接口

| 步骤 | 做法 | 结果 |
|---|---|---|
| 建工程 | 半离线的本地工程会话里调用 `dmt_Project.createProject` | 直接得到 `.eprj3` 文件夹；模板自动建好 Board1 / Schematic1 / PCB1 |
| 选器件 | `lib_Device.search(名称)`、`lib_Device.getByLcscIds`、`lib_Symbol.getGeometry` | 拿到器件名、唯一编号和引脚相对坐标 |
| 放器件 | `sch_SourcePrimitiveComponent.add`，按器件名从系统库放置 | 20 个全部成功 |
| 电源、标签、不连接 | `addNetFlag`、`addNetLabel`、`sch_SourcePin.setNoConnect` | 正常 |
| 导线 | `sch_PrimitiveWire.create([x1,y1,x2,y2,…])`，不传网络名 | 相接的导线并入同一组，T 型处自动打断并画出结点 |
| 校验 | `sch_Drc.check(true, false, true)`、`sch_Netlist.getNetlist('Protel2')` | 明细 0 条；网表按网络分组，便于核对 |
| 导入 PCB | `pcb_Document.importChanges(原理图编号, true)` | 需要原理图和 PCB 同属一块板 |
| 布局 | `pcb_PrimitiveComponent.modify(器件, { x, y, rotation })` | 正常 |
| 板框 | `pcb_PrimitivePolyline.create('', 11, 多边形, 10, false)` | 板框层必须用折线 |
| 布线 | `pcb_Document.startAutoRouting({ layers: [1, 2], cornerStyle: 0, optimization: 1 })`，`getAutoJobStatus` 轮询 | `completed` |
| 铺铜 | `pcb_PrimitivePour.create('GND', 层, 多边形, 'solid', false, 名称, 0, 10, false)`，`rebuildAllCopperRegions` | 正常 |
| 导出 | `pcb_ManufactureData.getBomFile`、`getPickAndPlaceFile`、`getGerberFile`，再用 `sys_FileSystem.saveFileToFileSystem` 落盘 | 三个文件都已核对内容 |
| 看图 | 原理图 `sch_Document.renderRegion`；PCB `getCurrentRenderedAreaImage` | 能导出 PNG，用来检查文字重叠和朝向 |

## 踩到的坑

**导线不连通（第 3 条结论）。** 第一版原理图用 Source 接口画了 55 段导线，图面上看是连着的，DRC 也只有悬空警告，但网表里 USB-C 外壳 4 个脚各自孤立，电池座和 C2 没接进 `BAT+`，555 的充放电回路断开。对照实验：四段首尾相接的导线，每段之间等 2 秒和连续快速写入，结果一样，各自一个网络；保存后关闭图页再打开，仍然不合并。改用画布接口重画后，网表与设计一致，DRC 清零。实验脚本见 [scripts/exp-wire-join.js](scripts/exp-wire-join.js)，它把两种接口的结果放在一起对比。

**画布接口需要图页处于打开状态。** 调用前先 `dmt_EditorControl.openDocument(图页编号)`。

**画导线的顺序。** 不传网络名时，新导线会跟随它落到的已有网络。让每一段在创建时只接触一个已有网络：先画接到引脚或电源符号的那一段，再从它向外延伸。一段导线同时落到两个不同网络上会创建失败。

**移动器件丢绑定（第 4 条结论）。** 对照实验：新放一个 10k 电阻，DRC 干净；用 `update` 挪 10 个单位后，出现 `MISSDEVICE` 和 `MISSFOOTPRINT`。实验脚本见 [scripts/exp-update-binding.js](scripts/exp-update-binding.js)。需要挪位置时用「删除 + 重新放置」；`replace` 接口没有测。

**原理图和 PCB 必须同属一块板。** 清理模板重复板之后，原理图成了游离状态，`importChanges` 返回 `false`。处理办法：`dmt_Pcb.createPcb()` 新建一个游离 PCB，回读确认 `parentBoardName` 为空，再 `dmt_Board.createBoard(原理图编号, PCB编号)` 关联成板。没有接口能把已有的原理图移入已有的板。

**改名要等工程树刷新。** 建板后紧接着连续调用三个改名接口，结果 PCB 的名字改到了原理图上。改成每改一次就 `waitForReady` 并回读后，三个名字都正确。

**电源符号的朝向。** `rotation: 0` 时电源符号朝上、地符号朝下；旋转 90° 是逆时针，地符号 90° 朝右、270° 朝左，180° 反向。`sch_SourcePin.getGeometry` 回读的电源符号包围盒上下颠倒，不能用来判断朝向，要看渲染图。

**图幅和网格。** 新建图页默认 A4，可用范围约 1169 × 827，纵轴向上。画布网格是 5 个单位，网络对象不在 5 的倍数上会报 `NETOBJECTONGRID` 警告。

**3D 预览页会让 PCB 接口落空。** 窗口里激活的是 PCB 的 3D 预览标签页时，DRC、飞线、导出等接口报「对应画布没有相关订阅」，BOM 生成卡了 5 分钟。每次调用前先打开并激活可编辑的 PCB 画布。

**覆铜轮廓不能用矩形快捷写法。** `createPolygon(['R', x, y, 宽, 高, 0, 0])` 建出的覆铜重算后没有铜皮；改成显式闭合折线后正常。

**客户端重启会丢掉命令行会话。** 练习中途客户端重启过一次，原因没有查明。之前用 `open --headless` 开的会话不复存在，之后的工作改为在用户打开的窗口会话里执行 `invoke`。

## `.eprj3` 文件的记录结构

| 文件 | 行数 | 主要记录 |
|---|---|---|
| 原理图页 `p1.esch2` | 3512 | `ATTR` 2154、`LAYER` 313、`LINE` 169、`POLY` 129、`WIRE` 124、`COMPONENT` 78、`PIN` 61 |
| PCB `pcb1.epcb2` | 1625 | `LAYER` 373、`ATTR` 289、`LINE` 139、`POLY` 124、`PAD_NET` 67、`PIN` 59、`POURED` 4 |

- 每个文件由多份文档首尾相接组成。原理图文件里有 19 份符号、9 份封装、19 份器件、1 个 `BLOB` 和 1 页图纸；PCB 文件里有 16 份符号、9 份封装、16 份器件和 1 份 PCB。符号、封装、器件都是工程库里的副本，所以单个文件就能自洽地打开。
- 导线：`WIRE` 记录代表一个导线组，`LINE` 记录带 `startX`、`startY`、`endX`、`endY` 和 `lineGroup`。PCB 走线的 `LINE` 还带 `netName`、`layerId`、`width`。
- 删除的对象保留为空正文的记录。原理图里有 83 条空的 `WIRE`、99 条空的 `LINE`，正是被删掉的旧导线。解析时要跳过空正文，否则会把已删除的对象当成现存对象。
- `lceda-pro format validate`：原理图文件通过，0 个错误、1 个警告（`COMPANION_MISSING`）；PCB 文件报 4 个 `SCHEMA_REQUIRED`（`PREFERENCE` 缺 `preferenceConfig`，`PRIMITIVE` 缺 `display`）。两个文件都是客户端自己写出的，说明校验器与写入格式在这个版本里不完全一致，不能把它当成 PCB 文件的门槛。

## 对技术路线的影响

- **组装不能只靠 Source 接口。** 放器件、电源符号、标签可以用 Source 接口，连线要用画布接口，所以组装阶段需要一个打开并激活的图页。无论用哪种方式，写完都必须读网表核对连接。
- **模块间布线可以调内置自动布线器。** `startAutoRouting` 支持用 `RoutingNets` 指定网络。先锁定模块内布局，只布模块间的网络，再用 DRC 验收。实测见[探测 6](p06-layout-protection.md)。
- **离线提炼可行。** 模块包需要的器件坐标、导线、走线、铺铜都能从 `.eprj3` 文件里直接读出来，不依赖打开工程。

## 复现方法

实验脚本在当前打开的图页上操作，会在图纸空白处临时放一个电阻和几段导线，跑完自动清理。两个脚本都需要 `--args` 传入 `projectId`、`schematicName`、`pageName`，可以用 `x`、`y` 指定空白处的位置，默认 `(60, 150)`。

```bash
lceda-pro invoke --session <sessionId> --code-file probes/scripts/exp-wire-join.js \
  --args '{"projectId":"<工程编号>","schematicName":"Schematic1","pageName":"P1"}'
lceda-pro invoke --session <sessionId> --code-file probes/scripts/exp-update-binding.js \
  --args '{"projectId":"<工程编号>","schematicName":"Schematic1","pageName":"P1","x":260}'
```

`exp-wire-join` 返回两组读数。`sourceAdd` 是 Source 接口画的四段导线，网络名各不相同（两个电源名加两个自动名）；`canvasCreate` 是删掉后按同样几何用画布接口重画的结果，四段并成了一组。`mergedGroups` 是画布接口返回的不同导线组数量，实测为 1。`exp-update-binding` 返回移动前后的 DRC 规则列表：移动前为空，移动后是 `MISSDEVICE` 和 `MISSFOOTPRINT`。

两个脚本都要求对应的图页处于打开并激活的状态，脚本内部会先打开图页。调用超时时代码可能仍在运行、来不及清理，这时要检查图纸并手动删掉位号以 `EXP_` 开头的器件和网络名以 `EXP_` 开头的符号。

出板流程本身没有留下脚本：练习工程的编号都是一次性的。上表列出了每一步的接口和参数。

## 未测

- `sch_PrimitiveComponent.replace` 能否在保留唯一 ID 的前提下换位置或换型号。
- 无头会话里 `renderRegion` 导出图之后约一分钟客户端重启过一次，是否由它引起没有查明。之后的渲染都在可见窗口里进行，没有再出现问题。另外，登录后用命令行开的会话里（无头和可见两种），`renderRegion` 导出的图都是全黑的，看图要用 `dmt_EditorControl.getCurrentRenderedAreaImage`。
