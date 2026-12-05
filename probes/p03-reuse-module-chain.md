# 探测 3：复用模块全链路

对应清单第 3 项：用接口建模块、打开模块工程、画模块内容、在另一个工程里放模块，确认 PCB 是否真带着模块的布局布线。2026-12-04 完成，EDA 已登录，版本 4.1.126。

## 结论

1. **模块能用接口建、能画。** `lib_Cbb.create` 在个人库建一个模块，自带一块板（一页原理图、一个 PCB、一个空符号）。`lib_Cbb.openProjectInEditor` 打开后，画原理图和 PCB 的方法与普通工程完全一样。
2. **模块符号不会跟着原理图生成，也没法用接口补上。** 在模块原理图里放了网络标识并保存，符号仍是 0 个引脚。在符号编辑器里用 `sch_PrimitivePin.create` 加引脚、用 `lib_Symbol.updateDocumentSource` 写回，两步都返回成功，但关掉标签页就丢，重新打开模块工程是 0 个引脚，导出的归档里也没有引脚记录。
3. **模块符号实例放不上。** `createCbbSymbol` 对系统库模块、个人库自建模块、从系统库复制到个人库的模块各试过，无头会话和可见窗口结果一样：调用不报错，图页上却没有实例，网表不变。可见窗口里返回的对象类型是 `block_symbol`，无头会话里连图元编号都没有。`libraryUuid` 传 `'project'` 时调用一直不返回。
4. **`createCbbSymbol` 有副作用。** 每调用一次，就把模块复制一份进当前工程：工程树里多一块以模块命名的板，重名时加 `_1`、`_2` 后缀。本次探测调了十几次，测试工程里留下十几份副本。
5. **走得通的实例化方式是 `placeCbbSchematicPage`。** 它把模块图页的内容铺到当前图页上：器件、导线、网络标识都出现，并归入一个以模块命名的组，器件带上 `Reuse Block`、`Group ID`、`Channel ID` 三个属性。模块同时被复制进工程。
6. **PCB 同步时，模块的布局和走线整块带出，相对坐标不变。** 在一块干净的板上铺入模块图页后执行 `importChanges`，两个器件的相对位置是 (300, 0)，与模块 PCB 里一致；模块内部那段顶层走线也原样搬了过来。这是验收项「模块内布局与模块包一致」的前提，成立。
7. **系统库模块的描述用固定模板。** 格式是「功能｜…　关键参数｜…　接口｜…　供电｜…　封装｜…　应用要点｜…」，各段之间空一行。经验库的模块描述可以直接沿用。

## 步骤与接口

测试模块是一节 LED 指示灯：电源经 1k 电阻接到 LED，再接地，接口是 `LED_VCC` 和 `GND` 两个网络标识。

| 步骤 | 做法 | 结果 |
|---|---|---|
| 建模块 | `lib_Cbb.create(个人库, 名称, [], 描述)` | 返回模块编号；工程树里是 `CBB Project`，带一块板 |
| 复制模块 | `lib_Cbb.copy(系统库模块, 系统库, 个人库, [], 新名称)` | 成功。刚复制完 `get` 可能返回 `undefined`，稍后正常 |
| 读结构 | `lib_Cbb.get`、`dmt_Project.getCurrentProjectInfo` | `boards[0]` 里有原理图和 PCB 的编号；原理图下挂 `cbbSymbol`（`type: 17`） |
| 打开模块 | `lib_Cbb.openProjectInEditor(模块, 个人库)` | 返回 `true`；会丢弃当前工程未保存的修改 |
| 画原理图 | `sch_SourcePrimitiveComponent.add`、`addNetFlag`、`sch_PrimitiveWire.create`、`sch_Drc.check`、`sch_Document.save` | 与[探测 2](p02-official-practice.md) 相同，DRC 0 条 |
| 画 PCB | 打开 PCB，`importChanges`，`modify` 摆位，`pcb_PrimitiveLine.create` 画一段走线，`save` | 正常 |
| 读符号 | `lib_Symbol.getGeometry(符号编号, 'project')` | 可读。按个人库读返回 `undefined` |
| 加引脚 | `lib_Cbb.openSymbolInEditor`，`sch_PrimitivePin.create` | 当时能读到 2 个引脚，落库失败，见结论 2 |
| 放符号实例 | `sch_PrimitiveComponent.createCbbSymbol({ libraryUuid, cbbUuid }, x, y, 0, false)` | 失败，见结论 3、4 |
| 铺图页 | `sch_PrimitiveComponent.placeCbbSchematicPage({ libraryUuid, cbbUuid, uuid: 图页编号 }, x, y)` | 返回 `true`，内容落位并成组 |
| 同步 PCB | `pcb_Document.importChanges(原理图编号, true)` | 布局和走线原样带出 |

## 踩到的坑

**`createCbbSymbol` 静默失败。** 可见窗口里，返回的对象大多能读到 `primitiveId`、位置、位号 `CBB?`，看起来像成功，头几次则是空的。拿这个编号去读图元是 `PRIMITIVE_NOT_FOUND`，`getAllPrimitiveId` 里没有它，网表里也没有。对照实验：同一个图页上用画布接口 `sch_PrimitiveComponent.create` 放一个普通电阻，能正常落到图页。所以问题只在模块符号这一条链路上。可见窗口里截图看过，没有弹窗挡着。接口清单里没有执行菜单命令的能力，编辑器自己的「放置复用模块」没法从接口触发。

**`libraryUuid` 传 `'project'` 会挂起。** 模块已经在工程的工程库里之后，想按工程库引用来放，调用 45 秒不返回。模块虽然被复制进了工程，`lib_Symbol.get`、`getGeometry` 按工程库查模块符号仍是 `undefined`。

**符号引脚不落库。** 见结论 2。连符号框的尺寸修改也一样丢失，重新打开是默认的 140 × 140。

**`placeCbbSchematicPage` 的锚点不符合直觉。** X 方向按内容包围盒的左缘对齐，Y 方向相反，还带一个偏移。实测：锚点给 (900, 600) 时，模块里的 (240, 430) 落在 (905.5, −520.5)；锚点给 (300, 400) 时，模块里的 (300, 400) 落在 (365.5, −350.5)。两次试放就能反推出线性映射，再按映射反推锚点，落位是准的。按直觉给锚点，内容会落到图框下方，DRC 报 `OBJECTOUTSIDESHEET`。

**铺入后的坐标带半个单位。** 包围盒左缘是 234.5，所以落位后器件坐标是 365.5 这种值，接上去的导线会报 `NETOBJECTONGRID`。锚点的 X 给成 `.5` 结尾可以避开。

**模块里的网络标识按名字并入工程。** 模块里的 `LED_VCC`、`GND` 到了用户图页上就是这两个网络，和其他模块、外电路靠名字连通，不需要再画线。

**`getGeometry` 返回的是数组。** 不是带 `pins` 字段的对象，按对象取会得到空。

**可见窗口被最小化后，画布接口会一直等。** 在命令行开的可见窗口里跑脚本，窗口一旦被最小化，`invoke` 就超时。无头会话没有这个问题，画布接口在无头下也都能用。

**在线工程会自带一块板。** 文档说 `createProject` 不初始化任何文档，实测新建的在线工程里有 Board1（含 Schematic1 和 PCB1）和 Panel1。

**测试工程删不掉。** `dmt_Project.deleteProject` 在无头、可见、是否打开该工程的几种组合下都返回 `false`，工程仍在。

## 对技术路线的影响

- **组装阶段放模块用 `placeCbbSchematicPage`，再 `importChanges`。** 前提是模块在个人库里，也就是要登录、联网。
- **模块的器件进 PCB 后默认没有锁定。** 要在 `importChanges` 之后补一步锁定，做法和效果见[探测 6](p06-layout-protection.md)。
- **经验库的模块要进 EDA，目前只有「建到个人库」一条路。** 从文件导入的接口没有实现，见[探测 5](p05-import-from-file.md)。
- **实例是展开的，不是块符号。** 模块内容直接铺在用户图页上，图面会满一些，但网表和 BOM 直接可见，便于校验。

## 复现方法

[scripts/exp-module-pcb-carry.js](scripts/exp-module-pcb-carry.js) 在一个已打开的工程里新建一块干净的板，铺入指定模块的图页，同步到 PCB 后输出两个器件的相对位置和走线，与模块 PCB 对照。

```bash
lceda-pro invoke --session <sessionId> --code-file probes/scripts/exp-module-pcb-carry.js \
  --args '{"projectId":"<工程编号>","cbbUuid":"<模块编号>","pageUuid":"<模块图页编号>","a":"R1","b":"LED1","dx":300,"dy":0}'
```

实测返回：`relativeImported` 是 `[300, 0]`，`match` 是 `true`；`tracksRelativeToA` 里是模块那段走线相对 R1 的坐标 `(29.7, 0)` 到 `(258.7, 0)`，与模块 PCB 里的一致。

脚本要求模块在个人库里、工程已在会话中打开。副作用是工程里多出一块新板和一份模块副本。

## 未测

- 在编辑器界面里手动放模块符号是否正常。这决定「块符号加隐藏图页」这种实例能不能靠直接写文件得到。
- 同一张图页铺两次同一模块时，位号重复怎么处理。推测会重复，没有试。
- 更高版本里 `createCbbSymbol` 是否修复。
- 半离线模式下个人库的模块能不能用。
