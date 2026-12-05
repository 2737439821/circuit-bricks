# 探测 7：提炼读取

对应清单第 7 项：`getElementsInRegion`、`findPrimitives`、`getNetlist` 能否读回完整数据，`.esch2` 和 `.epcb2` 能否按记录解析。2026-12-04 完成，对象是官方示例工程，未登录，无头会话。

## 结论

1. **子电路可以按区域读出来。** 给一个矩形，`sch_Document.getElementsInRegion` 返回里面的器件、导线、网络标识、文本等元素，每个带坐标和网络名。一块以 U4 为中心的区域读出 8 个器件、8 根导线，以及跨出边界的 7 个网络。
2. **引脚到网络的关系是现成的。** 网表里每个器件的 `pinInfoMap` 直接给出「引脚号 → 网络名」，不需要再从导线推。
3. **PCB 图元按条件查询可用，画布框选式的接口在无头模式下不可靠。** `pcb_Primitive.findPrimitives` 按 bbox、网络、锁定状态过滤都正常；`pcb_Document.getPrimitivesInRegion` 只要区域里有图元就报错。
4. **文档源码就是 `.eprj3` 的记录流，能整份读出。** 原理图 699 行，PCB 633 行，每行的结构是 `{外层}||{内层}|`。器件和走线的坐标、角度、锁定状态都在记录里。
5. **复用模块的三个属性字段在网表里可见。** `Reuse Block`、`Group ID`、`Channel ID` 是器件属性，会随网表输出。这是探测 5「从文本识别模块实例」的入手点。

## 对象与命令

- 对象：安装目录自带的示例工程 `示例工程_快速入门.eprj2`，拷到临时目录后打开。1 块板「波形变换电路」，1 页原理图，1 个 PCB。
- 脚本：[scripts/sch-read.js](scripts/sch-read.js)、[scripts/pcb-read.js](scripts/pcb-read.js)。运行方法见[总览](README.md#复现方法)。

## 原理图

画布类接口的前提是先打开图页：`dmt_EditorControl.openDocument(pageUuid)` 返回标签页 ID，`waitForDocumentReady` 返回 `true`，再 `activateDocument`。

| 读取 | 结果 |
|---|---|
| `sch_PrimitiveComponent.getAllPrimitiveId()` | 58 个器件类图元，含网络标识 |
| 器件对象的读取器 | 22 个 `getState_*`，含位号、坐标、旋转、镜像、厂商料号、供应商编号、唯一 ID、是否进 BOM、是否转 PCB |
| `sch_Netlist.getNetlist(ESYS_NetlistType.JLCEDA_PRO)` | 92,769 字符的 JSON |
| `sch_Netlist.getNetlist(ESYS_NetlistType.PROTEL2)` | 34,413 字符的文本网表 |

JLCEDA 网表的结构：

- 顶层键：`version`、`projectId`、`components`、`designRule`、`netClass`、`differentialPair`、`equalLengthNetGroup`、`differentialPairGroups`。
- `components` 是以唯一 ID（`gge1`、`gge2`…）为键的对象，不是数组。示例里有 33 个器件、82 个引脚、17 个网络。
- 每个器件有 `props`、`altLibs`、`pinInfoMap` 三部分。`props` 有 34 个键，其中包括 `Reuse Block`、`Group ID`、`Channel ID`。
- `pinInfoMap` 按引脚号索引，条目字段是 `name`、`number`、`net`、`pinClass`、`pinDifferentialPairClass`、`props`。

文档里有一条要注意：默认格式返回的 JSON 没有顶层 `nets` 字段，要按网络分组得自己从 `pinInfoMap` 归并。

## 按区域取元素

```javascript
const res = await eda.sch_Document.getElementsInRegion({
  projectId, schematicName, pageName,
  region: { minX, minY, maxX, maxY },
  types: Object.values(ESCH_SourceElementType),
});
// res 是 { ok: true, value: 元素数组 } 或 { ok: false, error: { code } }
```

元素字段：`primitiveId`、`type`、`designator`、`x`、`y`、`rotation`、`mirror`、`net`、`line`、`text`、`geometry`、`parentId`。导线带折点数组 `line`，网络标识带网络名和位置。

| 范围 | 元素数 | 构成 |
|---|---|---|
| 整页 | 103 | 器件 34、导线 34、网络标识 18、文本 11、多边形 5、网络标签 1 |
| U4 为中心，边长 240 | 19 | 器件 8、导线 8、网络标识 2、网络标签 1 |

后一个区域里的器件是 C1、C2、C4、C5、D3、R5、R8、U4，涉及的网络是 GND、VCC、VO1 和 4 个未命名网络。跨出区域边界的网络就是这一块子电路与外界的接口。

## PCB

| 读取 | 结果 |
|---|---|
| `pcb_Net.getAllNets()` | 17 个网络，字段 `net`、`color`、`length` |
| `pcb_Net.getNetlist(ESYS_NetlistType.JLCEDA_PRO)` | 66,677 字符的 JSON，顶层键与原理图网表一致 |
| `pcb_PrimitiveComponent.getAll()` | 33 个器件，20 个读取器，含层、坐标、旋转、锁定、封装、焊盘、3D 模型 |
| `pcb_Primitive.findPrimitives({ bbox, limit: 1000 })` | 929 个图元，`hasMore:false` |
| `pcb_Primitive.findPrimitives({ locked: true })` | 4 个 |
| `pcb_Primitive.findPrimitives({ net: 'GND' })` | 95 个：焊盘 20、铺铜填充 74、铺铜框 1 |
| `pcb_Document.getPrimitivesInRegion(…)` | 报错「单多边形验证不通过」 |
| `pcb_Document.getPrimitiveAtPoint(x, y)` | 正常返回图元对象 |

`findPrimitives` 返回的摘要字段：`primitiveId`、`type`、`layerId`、`net`、`bbox`、`locked`、`componentId`、`designator`。整板 929 个图元的构成是：折线 215、填充 185、区域 120、直线 98、属性 99、焊盘 83、铺铜填充 74、器件 33、文本 19、图像 2、铺铜框 1。

`getPrimitivesInRegion` 的表现：远离板子的空区域返回 0，不报错；框住任意一个器件的小区域、以及整板范围，都报同一个错，`top` 和 `bottom` 两种顺序都试过。推测它依赖画布的框选计算，在无头渲染下不成立。可见窗口里是否正常，没有测。区域读取先用 `findPrimitives`。

## 坐标系

| 位置 | 单位 | 备注 |
|---|---|---|
| 原理图接口和文件 | 10 mil | 文档写明。示例里 U4 在 `(1240, 770)` |
| PCB 接口和文件 | mil | 文档写明。示例器件的 X 范围 190 到 3022，Y 是负数 |
| PCB 前端显示 | 画布坐标 | 与数据坐标差一个原点偏移，示例里偏移为 0 |

`findPrimitives` 的 `bbox` 是 `{ left, right, top, bottom }`，`top` 要传数值较大的 Y。传反了报 `min > max is not permitted`。

## 文档源码

`sys_FileManager.getDocumentSource()` 返回当前激活文档的完整记录流。

| 文档 | 字符数 | 行数 | 主要记录类型 |
|---|---|---|---|
| 原理图 | 221,202 | 699 | `ATTR` 489、`COMPONENT` 58、`LINE` 97、`WIRE` 34、`TEXT` 11、`POLY` 5、`OBJ` 3 |
| PCB | 322,397 | 633 | `LINE` 98、`TEARDROP` 84、`ATTR` 74、`COMPONENT` 33、`POLY` 24、`STRING` 19、`PAD_NET` 82 |

每行是 `{ "type", "id", "ticket" }||{ 数据 }|`，与安装目录 `docs/easyeda-format.md` 描述的一致。两条样例：

```text
{"type":"COMPONENT","ticket":443,"id":"e0"}||{"partitionId":"","groupId":0,"layerId":1,"x":466.1575,"y":-1950.7677,"angle":0,"attrs":{…},"locked":false,…}
{"type":"LINE","ticket":211,"id":"e3"}||{"netName":"$1N6954","layerId":1,"startX":540.1575,"startY":-1458.2677,"endX":290.1575,"endY":-1458.2677,"width":15,"locked":false,"zIndex":3}
```

验收项 A1.3 要求比对「模块包内 PCB 图元的相对坐标与源工程一致」，需要的就是 `COMPONENT` 记录里的 `x`、`y`、`angle` 和走线的起止坐标。

## 未测

- `lceda-pro format validate` 校验生成的源文本。只对客户端自己写出的文件跑过，结果见下。
- 可见窗口里 `getPrimitivesInRegion` 是否正常。

## 补充：直接解析 `.eprj3` 文件

2026-12-04 晚些时候有了真实的 `.eprj3` 文件夹工程（官方练习的板子），补上了「`.esch2` 和 `.epcb2` 直接按记录解析」这一项。

- 两个文件都是每行一条记录，格式与文档源码一致。原理图页 3512 行，PCB 1625 行，表头全部能解析。
- 文件由多份文档首尾相接组成，内嵌工程库里的符号、封装、器件副本。
- 器件坐标、导线、走线、铺铜的几何都在记录正文里。验收项 A1.3 要的 `COMPONENT` 的 `x`、`y`、`angle` 和 `LINE` 的起止坐标都能直接读。
- 删除的对象保留为空正文的记录，解析时必须跳过。
- `lceda-pro format validate`：原理图文件通过；PCB 文件报 4 个 `SCHEMA_REQUIRED`，是校验器与客户端写入格式不一致，不能当作门槛。

记录类型、行数和样例见 [p02](p02-official-practice.md#eprj3-文件的记录结构)。

## 补充：模块内容的属性取值

示例工程里 33 个器件的 `Reuse Block` 都是空的，`Channel ID` 对普通器件也有值，当时留下一个悬案：模块实例的这三个属性是什么样。2026-12-04 登录之后，把一个复用模块铺进测试工程，读到了真实取值：

| 对象 | `Reuse Block` | `Group ID` | `Channel ID` |
|---|---|---|---|
| 铺入的电阻 | 模块名加副本序号 | `1` | `$1I1` |
| 铺入的 LED | 同上 | `1` | `$1I5` |
| 铺入内容里的网络标识 | 空 | 空 | 空 |
| 同一页手工放的器件 | 空 | 空 | 空 |

所以判据是 `Reuse Block` 非空，不是 `Channel ID`。铺入的器件还归在一个以模块命名的 `GROUP` 里，这是文件层的第二个判据。完整的记录结构见[探测 5](p05-import-from-file.md)。
