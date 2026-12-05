# 探测 9：第二轮 —— 导入导出、文件接口与改版闭环

12-05 的第二轮真机工作：把导出的 `.epro2` 导入成本地工程，在工程上改版，重新导出制造文件，再回环校验；过程中摸清了文件接口的读写范围和一批原理图、PCB 接口的细节。环境是 4.1.126，导入和改版在半离线模式下做，云端同步在在线模式下做。对象是练习板的改版（V2）。

## 结论

1. **导入工程文件的接口可用。** `sys_FileManager.importProjectByProjectFile` 配 `saveTo: { operation: 'Offline Client Local Path', folderPath }`，能把 `.epro2` 落成 `.eprj3` 文件夹工程，返回的 `uuid` 是工程文件绝对路径的 SHA-256。目标目录里已有同名工程会报错，不覆盖。需要半离线模式。
2. **文件接口的读和写范围不一样。** 读只认系统临时目录和 `Documents\LCEDA-Pro` 下 EDA 自己的目录；项目文件夹在 E 盘，能写、能列、能判存在，但读返回 `undefined`。所以要让 EDA 读一个文件，先把它拷到临时目录或 EDA 的工程目录。
3. **`saveFileToFileSystem` 有两种写法。** `uri` 以斜杠结尾按目录处理，文件名由 `fileName` 决定；不以斜杠结尾按完整文件名处理，`fileName` 被忽略。12-04 记的「传目录返回 `false`」是目录没带结尾斜杠。
4. **原理图写入要按可重复执行的写法做。** `add()` 返回包装对象 `{ ok, value: { primitiveId, designator } }`；网络标识必须放在导线端点上；写完先读网表逐项核对，再保存。
5. **PCB 上先画走线后加过孔，过孔不连通两层。** 表现为过孔处有一条长度为 0 的飞线。办法是删掉过孔和接在它上面的走线再重画。EDA 还会合并共线同网络的走线，重放后的段数会比文件里少。
6. **导出之前先把 PCB 标签页激活。** BOM、坐标文件、Gerber、工程留档、预览图都是先由接口生成文件对象，再用 `saveFileToFileSystem` 落盘。画布和导出类接口在别的标签页激活时返回空。
7. **`.epro2` 是 zip，`.epru` 是 `DOCHEAD` 分隔的记录流。** 文件里有长度小于 0.1 mil 的 `LINE` 记录，`getAll()` 不返回它们，比对时不要当成缺失。
8. **改版闭环成立。** 导入、改版、导出、回环四步都走通：重新导入导出的 `.epro2` 后 PCB DRC 0 条、飞线 0 条，器件和过孔数与设计一致。

## 导入工程文件

```js
// 需要半离线模式；文件要放在 EDA 读得到的位置（见下一节）
const file = await eda.sys_FileSystem.readFileFromFileSystem('C:/路径/工程.epro2');
const r = await eda.sys_FileManager.importProjectByProjectFile(file, 'JLCEDA Pro', undefined, {
  operation: 'Offline Client Local Path',
  folderPath: 'D:/目标目录',
});
// r = { itemType: 'Project', uuid, friendlyName, teamUuid }
await eda.dmt_Project.openProject(r.uuid);
await eda.dmt_Project.waitForReady(r.uuid, 20000);
```

接口文档写明的语义，与实测一致：

- `uuid` 是本地工程标识，取工程文件绝对路径的 SHA-256，可以用来打开工程。
- `friendlyName` 是本地工程名，`teamUuid` 是本地用户 UUID，`folderUuid` 恒为 `undefined`。
- `saveTo` 另有 `New Project` 和 `Existing Project` 两种形态，没有测。
- 无头会话里 `open --path x.epro2` 不会加载工程，`getCurrentProjectInfo()` 返回空，要拿文件内容只能用这个导入接口或者直接解压。

## 文件接口的读写范围

同一次自检里对四个位置分别读写，结果是：

| 接口 | 系统临时目录 | `Documents\LCEDA-Pro` 下 | E 盘项目文件夹 |
|---|---|---|---|
| `readFileFromFileSystem` | 可读 | 可读 | **读不到，返回 `undefined`** |
| `saveFileToFileSystem` | 可写 | 可写 | 可写 |
| `existsPathInFileSystem` | 可用 | 可用 | 可用 |
| `listFilesOfFileSystem` | 可用 | 可用 | 可用 |

补充：

- 用户目录根下的文件也读不到。读的范围比写窄，这是客户端的路径白名单决定的。
- 由 `open` 命令启动的窗口带会话 id，可用于跳过白名单；无头会话里调用文件接口要加 `--ext-uuid eda`，否则外部交互权限校验不通过。
- 要让 EDA 读项目文件夹里的东西，先把文件拷到系统临时目录或 `Documents\LCEDA-Pro\projects\`，再从那里读。导入 `.epro2`、加载 JSON 数据都适用。
- 自检脚本是 `eda-fs-check.js`（在 `work\cb-probe-scripts\`，本地材料，不进仓库），跑完会留下两个 `_eda-fs-check.txt`，手动删掉。

## 原理图写入

```js
// 幂等：先按位号找已有器件，找到就不再放
must(await eda.sch_SourcePrimitiveComponent.add({
  libraryUuid, uuid, name, x, y, designator, rotation,
}));
await eda.sch_PrimitiveWire.create([x1, y1, x2, y2]);
await eda.sch_SourcePrimitiveComponent.addNetFlag({ type: 'Power', net: 'VBAT', x, y, rotation: 0 });
// 读网表与期望逐项比对，差异为空才保存
const netlist = await eda.sch_Netlist.getNetlist('Protel2');
await eda.sch_Document.save(pid);
await eda.sch_SourceDocument.waitForPersistReady();
```

- `add()` 返回包装对象，编号在 `value.primitiveId` 里。
- 网络标识放在导线端点上，不然不连通。
- 器件查找用 `sch_PrimitiveComponent.getAllPrimitiveId()` 加 `getState_Designator()`。

## PCB 写入

| 操作 | 接口 |
|---|---|
| 改器件位置 | `pcb_PrimitiveComponent.modify(器件, { x, y, rotation })` |
| 读焊盘网络 | `getAllPinsByPrimitiveId(器件编号)`：`getState_PadNumber`、`getState_Net`、`getState_X`、`getState_Y` |
| 读飞线 | `pcb_Document.getRatlines()` → `{ total, items }`，每项有 `net`、`start`、`end`、`length` |
| 查 DRC | `pcb_Drc.checkDetailed()` → `{ state, totalCount, violations }`，每条有 `errorType`、`position`、`obj1`、`obj2`、`minDistance` |
| 建走线 | `pcb_PrimitiveLine.create(网络, 层, x1, y1, x2, y2, 线宽, 锁定)` |
| 建过孔 | `pcb_PrimitiveVia.create(网络, x, y, 孔径, 外径, EPCB_PrimitiveViaType.VIA)`，`VIA` 是通孔 |
| 删图元 | 线、过孔、覆铜各自的 `.delete(对象)` |

注意事项：

- 过孔要在走线之前创建，或者删掉接在过孔上的走线重画，否则过孔不连通两层，飞线里会出现长度为 0 项。
- 「删除全部走线」可能漏段，删完要回读，按坐标再删一次。
- 画布、导出类接口要求 PCB 标签页是当前页：`openDocument` → `waitForDocumentReady` → `activateDocument`，再等一两秒。
- `getState_FootprintName` 不存在，拿不到封装名，只能按焊盘签名分组。
- 保存之前要求 DRC 0 条、飞线 0 条。

## 导出

每次导出之前先激活 PCB 标签页，导出函数返回文件对象，再落盘：

```js
const saved = await eda.sys_FileSystem.saveFileToFileSystem(outDir, file, fileName); // 目录以斜杠结尾
if (saved !== true) throw new Error('写入失败');
```

| 产物 | 接口 |
|---|---|
| BOM | `pcb_ManufactureData.getBomFile(名称, 'csv')` |
| 坐标文件 | `pcb_ManufactureData.getPickAndPlaceFile(名称, 'csv', 'mm')` |
| Gerber | `pcb_ManufactureData.getGerberFile(名称)` |
| 工程留档 | `sys_FileManager.getProjectFileByProjectUuid(工程编号, 名称, undefined, 'epro2')` |
| 预览图 | `pcb_Document.zoomToBoardOutline()` 后 `dmt_EditorControl.getCurrentRenderedAreaImage(标签页)` |
| 原理图 DRC | `sch_Drc.check(true, false, true)` |

BOM 和坐标文件是 UTF-16 编码。

## 文件格式

- `.epro2` 是 zip 包，里面是 `project2.json`、`IMAGE\*.webp` 和一个 `.epru`。
- `.epru` 是记录流，文档之间用 `DOCHEAD` 分隔。PCB 记录里有用的字段：
  - `COMPONENT`：`x`、`y`、`angle`、`layerId`
  - `ATTR`：`key` 为 `Designator` 时 `value` 是位号
  - `LINE`：`netName`、`layerId`、`startX`、`startY`、`endX`、`endY`、`width`
  - `VIA`：`netName`、`centerX`、`centerY`、`holeDiameter`、`viaDiameter`、`viaType`
- 文件里存在长度小于 0.1 mil 的 `LINE` 记录，`getAll()` 不返回，比对时忽略。
- 统计脚本 `pcb-metrics.py` 读不了 `.epro2`，要先解出 `.epru`。

## 闭环验证（V2 改版）

在导入出来的本地工程上改版，导出之后再重新导入，检查结果：

| 项 | 值 |
|---|---|
| 板框 | 1960 × 720 mil，双层 |
| 器件 | 33 个 |
| 走线 | 接口读数 190 段（顶层 178、底层 12，全部 10 mil，总长 314.7 mm）；文件里 192 条，差的是共线合并 |
| 过孔 | 16 个：散热焊盘 9、GND 4、TIMING 2、VBAT 1 |
| 覆铜 | 顶层、底层各一块 GND |
| 检查 | PCB DRC 0 条、飞线 0 条、原理图 DRC 0 条 |
| 网表 | 26 个网络、95 个引脚，与设计一致 |

这一步同时验证了验收项 A1 的读取判据和 A2 的落工程、导出链路。布局质量指标见 README 的「技术路线」和交接文档。

## 本轮踩坑

- **先画线后加过孔，过孔不连通两层。** 删掉过孔和接在它上面的走线，重画。
- **删除全部走线漏了一段。** 遍历删除后仍剩一段旧的 BAT_N 走线，原因没查明。删完回读，按坐标再删一次。
- **EDA 合并共线同网络的走线。** 重放后段数比文件里少，190 对 192，铜皮一致。
- **反斜杠会被吃掉。** 用 heredoc 写的 JS、`--args` 里的 JSON，`\\` 会变成 `\`。脚本用写文件工具写，参数里的路径用正斜杠。
- **`add()` 的返回值是包装对象。** 按 `r.primitiveId` 取编号会得到 `undefined`。
- **当前页不对时 `getAll()` 返回空。** 原理图标签页激活时读 PCB 器件，返回 `null`。
- **比对要走数值。** 用字符串或正则比对坐标，`.0` 的有无会造成假差异。
- **后台调研的报告会随上下文压缩丢失。** 让后台任务把结果写进文件。
- **Git Bash 管道输出的中文是乱码。** 用读文件工具看内容。
- **EDA 读不到 E 盘项目文件夹里的文件。** 写能成功、列目录正常，只有读返回 `undefined`，见前面的读写范围。

## 脚本

本轮的可运行脚本在本机的 `work\cb-probe-scripts\`（本地工作材料，不进仓库）。要紧的几个：

| 脚本 | 做什么 |
|---|---|
| `runx.sh` | 执行器，带 `--ext-uuid eda` |
| `w2-02d-import.js` | 把 `.epro2` 导入成本地工程，本文导入一节的出处 |
| `w2-04-sch-c9.js`、`w2-05-pcb.js` | 改版中的两处修改：原理图加 C9，PCB 挪电容、补走线和过孔 |
| `w2-06-export.js`、`w3-05-export.js` | 导出制造文件，本文导出一节的出处 |
| `w2-08-roundtrip.js` | 把导出的 `.epro2` 重新导入，检查 DRC、飞线、数量 |
| `w3-02-replay.js` | 把最终数据重放到云端工程 |
| `w3-04-fixvia.js` | 修过孔连通，对应「先画线后加过孔」那条 |
| `pcb-metrics.py`、`pcb-detour.py`、`pcb-netlist.py`、`sch-netlist.py` | 从工程文件统计走线、绕行系数、网表 |
| `eda-fs-check.js` | 文件接口读写范围自检 |

## 未测

- `saveTo` 的 `New Project`、`Existing Project` 两种形态。
- `importLibrary` 导入带模块的 `.elibz`（仍是探测 5 的未测项）。
- 可见窗口里 `getPrimitivesInRegion` 是否正常。
- 半离线模式下个人库里的模块能不能铺进本地工程。
