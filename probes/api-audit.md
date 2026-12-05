# 复用模块相关 API 清点

对应清单第 3 项和第 5 项里「接口有没有」的部分。先在 4.1.123 上查了文档，同日登录后在 4.1.126 上做了真机验证，结果并入各表。2026-12-04 完成。

## 结论

| 问题 | 文档层 | 实测（4.1.126） |
|---|---|---|
| 生成或更新模块符号 | **没有**。`symbol` 搜索的 29 条结果里，与模块有关的只有放置和打开两类 | 符号编辑器里能加引脚，但不落库 |
| 放置模块符号实例 | `createCbbSymbol` | **放不上**，每调一次还往工程里复制一份模块 |
| 铺入模块图页 | `placeCbbSchematicPage` | 可用，PCB 带着模块的布局和走线 |
| 导入复用模块文件 | `importLibrary` 的返回类型含 `cbbs` 字段 | `addCbbSymbolFromFile` 返回 `NOT_IMPLEMENTED`；`importLibrary` 未测 |
| 批量复用 | **没有**。`batch` 只命中器件批量搜索，`channel` 没有相关结果 | |
| 从模板更新布局布线 | **没有**。`template` 只命中 BOM 模板 | |
| 导出复用模块文件 | `getCbbFileByCbbUuid` | 个人账号下可用 |
| 按区域取网表 | 类型在，方法不在 | |
| 复用模块的文件格式字段 | **文档里没有**。`doc format` 搜 `reuse`、`block`、`channel` 都是 0 条 | 实测摸清，见[探测 5](p05-import-from-file.md) |

「导入复用模块文件」这一条的结论改过两次。立项调研记的是「没找到的 API」。查文档时发现 `importLibrary` 的返回类型含 `cbbs`，一度改成「接口在，效果待验证」。真机验证后要再改回来：从归档文件放置的接口没有实现，从库文件导入的接口没有条件测，「没找到可用的接口」在 4.1.126 上仍然成立。

## 查询方法

```bash
lceda-pro doc api                      # 列出 eda 命名空间的全部类型，共 728 个
lceda-pro doc api --search cbb         # 按关键词找类和方法
lceda-pro doc api --class-name LIB_Cbb # 列出一个类的方法
lceda-pro doc api --class-name LIB_Cbb --method-name create   # 看一个方法的完整签名
lceda-pro doc format                   # 列出文件格式类型，共 199 个
lceda-pro doc format --search stroke
```

`doc` 不需要后台服务，EDA 没运行时也能查。输出是 JSON。

## 复用模块的接口

`LIB_Cbb` 共 8 个方法，全部标 beta。

| 方法 | 用途 | 实测 |
|---|---|---|
| `create(libraryUuid, cbbName, classification?, description?)` | 创建模块，返回模块 UUID | 可用，自带一块板 |
| `search(key, libraryUuid?, classification?, itemsOfPage?, page?)` | 搜索模块 | 可用。冷启动约 2 秒内抛 `DOCUMENT_NOT_READY` |
| `get`、`modify` | 读、改 | 可用。刚复制完 `get` 可能返回 `undefined` |
| `copy` | 复制 | 可用。目标库不能传工程编号，会抛 `TypeError` |
| `delete(cbbUuid, libraryUuid)` | 删除 | 可用 |
| `openProjectInEditor(cbbUuid, libraryUuid)` | 在编辑器里打开模块工程 | 可用，会丢弃当前工程未保存的修改 |
| `openSymbolInEditor` | 在编辑器里打开模块符号 | 可用，返回标签页编号 |

放置相关的两个方法在 `SCH_PrimitiveComponent` 上：

| 方法 | 用途 | 实测 |
|---|---|---|
| `createCbbSymbol(cbbSymbol, x, y, rotation?, mirror?)` | 放模块符号。示例注释写「符号 uuid 可省略，由模块默认提供」 | 失败，见[探测 3](p03-reuse-module-chain.md) |
| `placeCbbSchematicPage(cbbSchematicPage, x, y)` | 放模块原理图图页，返回布尔值 | 可用，锚点的坐标映射要试放校准 |

`cbbSymbol` 的字段是 `libraryUuid`、`cbbUuid`、`uuid`。画布类接口都要求图页已打开并激活。

另外有一个文档里没有的方法：`sch_SourcePrimitiveComponent.addCbbSymbolFromFile`。它在帮助里标为 alpha、查不到签名，类型定义是公开的，4.1.126 里调用返回 `NOT_IMPLEMENTED`。

## 导入与导出

| 方法 | 签名要点 | 实测 |
|---|---|---|
| `sys_FileManager.importLibrary` | `(libraryUuid, libraryFile: File)`。只接受 `.elibz` 和 `.elibz2`，目标库只能是个人库或团队库。v4.1.103 起新增 | 未测 |
| `sys_FileManager.importProjectByProjectFile` | `(projectFile, fileType?, props?, saveTo?, librariesImportSetting?)`，导入工程文件。`saveTo` 支持新建工程、已有工程、客户端本地路径三种形态 | 可用（4.1.126，半离线）：`Offline Client Local Path` 落成 `.eprj3` 文件夹工程，返回 `{ itemType, uuid, friendlyName, teamUuid }`，`uuid` 为工程文件绝对路径的 SHA-256。见 [p09](p09-import-export-and-file-io.md) |
| `sys_FileManager.getCbbFileByCbbUuid` | `(cbbUuid, libraryUuid?, props?)`。`fileType` 只有 `epro` 和 `epro2`。文档写需要「团队模块 > 下载模块」权限 | 个人账号下可用，没有被权限拦住 |
| `sys_FileManager.getProjectFileByProjectUuid` | `(projectUuid, fileName?, password?, fileType?)`。文档写需要「下载工程」权限 | 可用 |

落盘用 `sys_FileSystem.saveFileToFileSystem(uri, fileData, fileName?)`：`uri` 结尾带斜杠按目录处理，文件名由 `fileName` 决定；不带斜杠按完整文件名处理。两种写法都可用，12-05 的导出用「目录 + 文件名」形式，返回 `true`。

`importLibrary` 的返回类型 `ILIB_LibraryFileImportResult` 字段如下，其中包含复用模块：

```text
libraryUuid  libraryName  mode
devices[]    symbols[]    footprints[]    models3D[]    cbbs[]    panelLibraries[]
```

同名的条目会被覆盖，不会出现在新增列表里。

## 其它相关接口的存在性

| 能力 | 结论 |
|---|---|
| 锁定 | PCB 的各类图元（直线、折线、焊盘、过孔、器件、覆铜等）都有 `getState_PrimitiveLock` 和 `setState_PrimitiveLock`；`PCB_Layer` 有 `lockLayer`。原理图侧没有。实测锁定的器件不会被自动布局移动，见[探测 6](p06-layout-protection.md) |
| 原理图转 PCB | `pcb_Document.importChanges`；反向是 `sch_Document.importChanges` |
| 比较 | `sys_Tool.netlistComparison`、`schematicComparison`、`pcbComparison`，签名未细读 |
| 模块符号生成 | `lib_Symbol.generateSymbolByWizard` 是普通符号的向导，不是模块符号 |
| 工程格式转换 | `sys_FormatConversion` 只有 Altium Designer 和 DISA 的库转换 |
| `DMT_Source*` 系列 | 不在类清单里，仍然不要依赖 |
| 源码读写 | `sys_FileManager.getDocumentSource` 读；`setDocumentSource` 不要用，立项调研记录过它会让工程卡死 |

## 文件格式参考里没有复用模块

`doc format` 是 `.eprj3` 文本格式的字段说明。按 `reuse`、`block`、`channel` 搜索都是 0 条。复用模块实例在文件里靠哪些字段识别，文档没有覆盖。

真机上读到的线索是：器件属性里有 `Reuse Block`、`Group ID`、`Channel ID` 三个字段，会出现在网表里。详见 [p07](p07-extraction-read.md)。登录之后摸清了完整的标记，见[探测 5](p05-import-from-file.md)。

## 登录后要验证的顺序

| 顺序 | 验证内容 | 结果 |
|---|---|---|
| 1 | 在本地工程会话里调 `createProject`，新工程是不是 `.eprj3` 文件夹 | 是，见[p02](p02-official-practice.md) |
| 2 | `lib_Cbb.search('')` 复查系统库里有没有现成的复用模块 | 5 个 |
| 3 | `lib_Cbb.create` 建测试模块，放器件和导线，模块符号是否自动生成 | 不生成，见[p03](p03-reuse-module-chain.md) |
| 4 | 在另一个工程里 `createCbbSymbol` 放置，`pcb_Document.importChanges`，PCB 是否带着模块的布局布线 | `createCbbSymbol` 失败；改用 `placeCbbSchematicPage` 成功，布局和走线都带出来了 |
| 5 | 导出一个模块文件，再用 `importLibrary` 导入，确认 `cbbs` 里有内容 | 导出成功；导入没有条件测，见[p05](p05-import-from-file.md) |
