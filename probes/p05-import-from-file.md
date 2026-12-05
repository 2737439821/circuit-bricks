# 探测 5：从文件导入模块与文件里的模块标记

对应清单第 5 项：有没有从文件导入模块的接口；模块进了工程之后，在文件里靠什么识别。2026-12-04 完成，EDA 已登录，版本 4.1.126。12-05 补测了导入工程文件的 `importProjectByProjectFile`，见 [p09](p09-import-export-and-file-io.md)。

## 结论

1. **从归档文件放置模块的接口在 4.1.126 里没有实现。** `sch_SourcePrimitiveComponent.addCbbSymbolFromFile` 的类型定义是公开的，帮助里标为 alpha、查不到签名，实际调用返回 `NOT_IMPLEMENTED`。
2. **`importLibrary` 没有测。** 它只接受 `.elibz`、`.elibz2` 库文件，手头没有带模块的这种文件，也没找到导出库文件的接口。
3. **模块能导出成 `.epro2` 归档，归档是普通工程同一套记录流。** 个人账号下 `getCbbFileByCbbUuid` 可用，没有被「下载模块」权限拦住。
4. **模块进了用户工程后，文件里有明确的标记。** 每份模块副本是一组文档，`META.source` 记着来源；用户图页上，铺入的器件带 `Reuse Block` 属性，并归在一个以模块命名的 `GROUP` 里。
5. **从文件导入走不通，但文件里的标记足以支撑识别和校验。** 读取这一侧没有障碍，写入这一侧要靠直接写工程文件，还没有验证。

## 导入与导出接口的实测

| 接口 | 文档 | 实测 |
|---|---|---|
| `sch_SourcePrimitiveComponent.addCbbSymbolFromFile` | alpha，help 查不到签名 | `NOT_IMPLEMENTED` |
| `sys_FileManager.importLibrary(库编号, 文件)` | 接受 `.elibz`、`.elibz2`，返回值含 `cbbs` | 未测 |
| `sys_FileManager.importProjectByProjectFile(工程文件, …)` | 导入工程文件，`saveTo` 支持新建工程、已有工程、客户端本地路径三种形态 | **可用**（4.1.126，半离线）：存成 `Offline Client Local Path` 时落出 `.eprj3` 文件夹工程，返回 `{ itemType, uuid, friendlyName, teamUuid }`，`uuid` 是工程文件绝对路径的 SHA-256。目标目录已有同名工程会报错，不覆盖。见 [p09](p09-import-export-and-file-io.md) |
| `sys_FileManager.getCbbFileByCbbUuid(模块编号, 库编号?, { fileName, fileType })` | 写明需要「下载模块」权限 | 可用，一两秒返回 |
| `sys_FileManager.getProjectFileByProjectUuid(工程编号, 文件名?, 密码?, fileType)` | 写明需要「下载工程」权限 | 可用 |
| `sys_FileManager.getSchematicFile` | 需要当前打开着原理图图页 | 没打开图页时返回 `undefined` |

`addCbbSymbolFromFile` 的入参类型写明了设计意图，留在这里备查：入参是工程、原理图、图页、归档文件 `source`（`.epro` 或 `.epro2`）和落点坐标，可选来源库、来源模块编号、同名处理策略（`REJECT` 或 `RENAME`）。判重按模块工程编号加内容哈希，模块总是导入当前工程的工程库。返回值是图元编号、位号、落库后的模块名、模块编号和符号编号。

导出时落盘用 `sys_FileSystem.saveFileToFileSystem(uri, fileData, fileName?)`：`uri` 结尾带斜杠时按目录处理，文件名由 `fileName` 决定；结尾不带斜杠时按完整文件名处理，`fileName` 会被忽略。12-05 的导出用「目录 + 文件名」形式，返回 `true`。12-04 记的「传目录会返回 `false`」是因为目录没带结尾斜杠，被当成了完整文件名。

## 模块归档的结构

`.epro2` 是一个 zip 包，里面三样东西：

| 条目 | 内容 |
|---|---|
| `project2.json` | `title`、`cbb_project`（固定为 `true`）、`editorVersion`、`introduction`、`description`、`custom_tags` |
| `IMAGE/` | 若干 `.webp`，推测是器件图片和 3D 模型的预览，没有逐个核对 |
| `<模块名>.epru` | 工程数据 |

`.epru` 与 `.esch2`、`.epcb2` 是同一套 JSON 记录流：每行 `{外层}||{内层}|`，文档之间用 `DOCHEAD` 记录分隔。删除的对象同样是空正文的记录，形如 `{"type":"LINE",…}|||`。

一个空的模块有 9 个文档：符号 2 个、器件 1 个，板、原理图、图页、PCB、配置、二进制各 1 个。系统库里的一个真实模块有 234 个文档，多出来的是它用到的 96 个器件、96 个符号、39 个封装的副本。

两点要注意：

- `DOCHEAD` 里带作者账号的编号、用户名和昵称。从系统库复制来的模块，原作者的账号信息也原样带着。经验库对外分发模块前要考虑去掉。
- 系统库里那款降压模块的 PCB 文档只有一条 `META`，没有布局。官方模块不一定都带 PCB。

## 模块在用户工程里的记录

把模块铺进一个在线工程后，用 `getProjectFileByProjectUuid` 导出整个工程来分析。

**每份模块副本是一组文档。** 板、原理图、图页、PCB 四个文档，加一个模块符号文档（符号的 `META.docType` 是 `17`）。原理图、图页、PCB、模块符号这四个文档的 `META.source` 都是 `<源文档编号>|<模块工程编号>`。

**用户图页上的标记。** 以铺入的一节 LED 电路为例：

| 记录 | 字段 | 取值 |
|---|---|---|
| `COMPONENT` | `groupId` | 指向下面这条 `GROUP` |
| `GROUP` | `title` | `cb-probe-新建-空模块_10_1`，是模块副本名加序号 |
| `ATTR` | `Reuse Block` | `cb-probe-新建-空模块_10`，是模块副本名 |
| `ATTR` | `Group ID` | `1` |
| `ATTR` | `Channel ID` | 每个器件一个值，电阻是 `$1I1`，LED 是 `$1I5` |

同一页上手工放的器件，这三个属性都是空。铺入内容里的网络标识，这三个属性也是空。

**PCB 里的标记。** 对应器件的 `groupId` 指向一条 `GROUP`，`groupName` 与原理图里的一致。PCB 的器件上没有 `Reuse Block` 属性。

由此，识别模块内容的判据是：原理图器件的 `Reuse Block` 非空，或者器件落在以模块名命名的 `GROUP` 里。不要只看 `Channel ID`，[探测 7](p07-extraction-read.md) 记过普通器件也可能有值。

验收项要的「模块内 PCB 图元相对坐标与源工程一致」，就是拿这组器件和走线，减去同一个基准点的坐标再比对。[探测 3](p03-reuse-module-chain.md) 里的脚本做的是同一件事。

## 对技术路线的影响

- **经验库的模块要进 EDA，现在只有「建到个人库」这一条路**，需要登录和联网。以文件分发、离线导入的设想在 4.1.126 上没有现成接口。
- **备选路线是直接写 `.eprj3` 工程文件。** 普通工程的记录流已经能解析（见[探测 2](p02-official-practice.md)），模块副本的文档结构和标记也摸清了。但「照着写出一份模块副本，编辑器认不认」没有验证。
- **校验这一侧可以直接读文件。** `Reuse Block`、`GROUP`、`META.source` 三个标记足够把模块内容和其余电路分开。

## 未测

- `importLibrary` 导入带模块的 `.elibz`，返回的 `cbbs` 是否完整。
- 直接往工程文件里写模块副本，编辑器是否识别。
- 半离线模式下 `.eprj3` 文件夹工程里，模块副本的形态。在线工程导出的归档和 `.eprj3` 是同一套记录流，结构应该一致，没有实测。
