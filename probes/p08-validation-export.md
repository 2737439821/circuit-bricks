# 探测 8：校验与导出

对应清单第 8 项：`sch_Drc.check`、`pcb_Drc.check` 回读结果，比较接口，Gerber、BOM、坐标文件导出。2026-12-04 完成 DRC 回读和导出，比较接口未测。对象是官方示例工程，未登录，无头会话。

## 结论

1. **原理图和 PCB 的 DRC 结果都能按结构化明细读回。** 每条违规有规则名、级别、涉及的图元和解释文字。
2. **「0 错误」不能直接用布尔返回值判断。** 严格模式下 warning 也会让布尔模式返回 `false`。要用详细模式，自己数 `error`。
3. **三种制造文件都能在无头会话里生成并写到本地目录，不需要登录。** BOM、坐标文件、Gerber 包都不是空文件。
4. **示例工程自身有 DRC 问题。** 原理图 1 条 warning，PCB 1 类「Netlist Error」。这是官方示例的现状，不是工具的问题。

## 原理图 DRC

```javascript
await eda.sch_Drc.check(true, false, true);   // 详细模式：返回违规数组
await eda.sch_Drc.check(true, false, false);  // 布尔模式：返回是否通过
```

三个参数是 `strict`、`userInterface`、`includeVerboseError`。非交互执行时 `userInterface` 传 `false`。

| 模式 | 返回 |
|---|---|
| 详细 | 数组，1 条：`{ type: "warn", rule: "ATTRMATCHCODE", primitives: [19 个器件], net: … }` |
| 布尔 | `false` |

违规条目的字段是 `type`、`rule`、`primitives`、`net`。`type` 的取值是 `fatalError`、`error`、`warn`。文档里特别提醒：保留未连接引脚时，即使零 error，布尔门禁也是 `false`。

## PCB DRC

| 调用 | 返回 |
|---|---|
| `pcb_Drc.check(true, false, true)` | 分组树，顶层数组的长度是错误类别数。示例里 1 类，`name: "Netlist Error"`，`count: 1` |
| `pcb_Drc.check(true, false, false)` | `false` |
| `pcb_Drc.checkDetailed()` | `{ state: "failed", totalCount: 1, failedItems: 0, violations: [1 条], groups: … }` |

`checkDetailed` 返回的违规条目字段：`ruleName`、`errorType`、`layerIds`、`position`、`obj1`、`obj1Type`、`obj2`、`obj2Type`、`explanation`、`minDistance`、`clearance`、`globalIndex`。示例里那一条是：

```text
ruleName:     Import Changes
errorType:    Netlist Error
obj1Type:     Schematic Netlist
obj2Type:     PCB Netlist
explanation:  PCB and schematic netlist does not match. …
```

`state` 的取值是 `notChecked`、`checking`、`passed`、`failed`、`incomplete`。文档写明：存在检查失败的规则时会以 `INCOMPLETE_RESULT` 抛错，不能当作通过。

做「读结果提修复建议」时，`checkDetailed` 的展平明细比 `check` 的分组树好用。

## 导出

脚本：[scripts/pcb-export.js](scripts/pcb-export.js)。导出作用于当前激活的 PCB，脚本里先打开并等待就绪。

| 文件 | 调用 | 大小 | 实际格式 |
|---|---|---|---|
| BOM | `getBomFile(name, 'csv')` | 3,678 字节 | UTF-16，制表符分隔 |
| 坐标文件 | `getPickAndPlaceFile(name, 'csv', 'mm')` | 16,610 字节 | UTF-16LE，制表符分隔，返回的文件名不带扩展名 |
| Gerber | `getGerberFile(name)` | 约 1.29 MB | zip 包，13 个文件 |

BOM 的列：序号、数量、注释、位号、封装、值、厂商料号、厂商、供应商编号、供应商。
坐标文件的列：位号、器件、封装、中心坐标、参考点坐标、第一个焊盘坐标、引脚数、层、旋转、是否贴片等。

Gerber 包的内容：

```text
Gerber_TopLayer.GTL              Gerber_BottomLayer.GBL
Gerber_TopSilkscreenLayer.GTO    Gerber_BottomSilkscreenLayer.GBO
Gerber_TopSolderMaskLayer.GTS    Gerber_BottomSolderMaskLayer.GBS
Gerber_BoardOutlineLayer.GKO     Gerber_DocumentLayer.GDL
Gerber_DrillDrawingLayer.GDD     Drill_PTH_Through.DRL     Drill_NPTH_Through.DRL
FlyingProbeTesting.json          一个中文名的 txt
```

写盘用 `sys_FileSystem.saveFileToFileSystem(dir, file, fileName)`。文档写明：写入路径平时受客户端白名单约束，用 CLI `open` 启动的会话凭会话 ID 可以跳过白名单，无头运行时要带 `--ext-uuid eda`（默认值）。实测写入临时目录成功，返回 `true`。

## 未测

- `sys_Tool.netlistComparison`、`schematicComparison`、`pcbComparison` 三个比较接口。
- DRC 全部通过时的返回形态。
- Gerber 内容的正确性。只确认了文件清单和大小非零。
- 坐标文件在 Bash 里显示的中文名乱码是终端编码问题，文件本身是否正常没有核对。
