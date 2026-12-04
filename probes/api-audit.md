# 复用模块相关 API 清点

对应清单第 3 项和第 5 项里「接口有没有」的部分。这一层只查文档，真机验证要等登录后进行。2026-12-04 完成。

## 结论

| 问题 | 结论 | 依据 |
|---|---|---|
| 生成或更新模块符号 | **没有** | `symbol` 搜索的 29 条结果里，与模块有关的只有放置和打开两类 |
| 导入复用模块文件 | **有**，效果待验证 | `sys_FileManager.importLibrary` 的返回类型含 `cbbs` 字段 |
| 批量复用 | **没有** | `batch` 只命中器件批量搜索，`channel` 没有相关结果 |
| 从模板更新布局布线 | **没有** | `template` 只命中 BOM 模板 |
| 导出复用模块文件 | 有，需要权限 | `sys_FileManager.getCbbFileByCbbUuid` |
| 按区域取网表 | 类型在，方法不在 | 有入参和返回类型，`eda` 命名空间里没有对应方法 |
| 复用模块的文件格式字段 | 文档里没有 | `doc format` 搜 `reuse`、`block`、`channel` 都是 0 条 |

「导入复用模块文件」这一条修正了立项调研的结论。当时记的是「没找到的 API：导入复用模块文件」，现在应改为「接口在，能否带上符号、原理图、PCB 待验证」。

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

| 方法 | 用途 | 要点 |
|---|---|---|
| `create(libraryUuid, cbbName, classification?, description?)` | 创建模块，返回模块 UUID | 示例以个人库为目标 |
| `search(key, libraryUuid?, classification?, itemsOfPage?, page?)` | 搜索模块 | 冷启动约 2 秒内抛 `DOCUMENT_NOT_READY` |
| `get`、`modify`、`copy`、`delete` | 读、改、复制、删 | |
| `openProjectInEditor(cbbUuid, libraryUuid)` | 在编辑器里打开模块工程 | 会丢弃当前工程未保存的修改 |
| `openSymbolInEditor` | 在编辑器里打开模块符号 | |

放置相关的两个方法在 `SCH_PrimitiveComponent` 上：

| 方法 | 用途 | 要点 |
|---|---|---|
| `createCbbSymbol(cbbSymbol, x, y, rotation?, mirror?)` | 放模块符号 | 示例注释写「符号 uuid 可省略，由模块默认提供」 |
| `placeCbbSchematicPage(cbbSchematicPage, x, y)` | 放模块原理图图页 | 返回布尔值 |

`cbbSymbol` 的字段是 `libraryUuid`、`cbbUuid`、`uuid`。

## 导入与导出

| 方法 | 签名要点 | 备注 |
|---|---|---|
| `sys_FileManager.importLibrary` | `(libraryUuid, libraryFile: File)` | 只接受 `.elibz` 和 `.elibz2`。目标库只能是个人库或团队库。v4.1.103 起新增 |
| `sys_FileManager.importProjectByProjectFile` | `(projectFile, fileType?, props?, saveTo?, librariesImportSetting?)` | 导入工程文件 |
| `sys_FileManager.getCbbFileByCbbUuid` | `(cbbUuid, libraryUuid?, props?)` | `fileType` 只有 `epro` 和 `epro2`。需要「团队模块 > 下载模块」权限，否则始终抛错 |

`importLibrary` 的返回类型 `ILIB_LibraryFileImportResult` 字段如下，其中包含复用模块：

```text
libraryUuid  libraryName  mode
devices[]    symbols[]    footprints[]    models3D[]    cbbs[]    panelLibraries[]
```

同名的条目会被覆盖，不会出现在新增列表里。

## 其它相关接口的存在性

| 能力 | 结论 |
|---|---|
| 锁定 | PCB 的各类图元（直线、折线、焊盘、过孔、器件、覆铜等）都有 `getState_PrimitiveLock` 和 `setState_PrimitiveLock`；`PCB_Layer` 有 `lockLayer`。原理图侧没有 |
| 原理图转 PCB | `pcb_Document.importChanges`；反向是 `sch_Document.importChanges` |
| 比较 | `sys_Tool.netlistComparison`、`schematicComparison`、`pcbComparison`，签名未细读 |
| 模块符号生成 | `lib_Symbol.generateSymbolByWizard` 是普通符号的向导，不是模块符号 |
| 工程格式转换 | `sys_FormatConversion` 只有 Altium Designer 和 DISA 的库转换 |
| `DMT_Source*` 系列 | 不在类清单里，仍然不要依赖 |
| 源码读写 | `sys_FileManager.getDocumentSource` 读；`setDocumentSource` 不要用，立项调研记录过它会让工程卡死 |

## 文件格式参考里没有复用模块

`doc format` 是 `.eprj3` 文本格式的字段说明。按 `reuse`、`block`、`channel` 搜索都是 0 条。复用模块实例在文件里靠哪些字段识别，文档没有覆盖。

真机上读到的线索是：器件属性里有 `Reuse Block`、`Group ID`、`Channel ID` 三个字段，会出现在网表里。详见 [p07](p07-extraction-read.md)。

## 登录后要验证的顺序

1. 在本地工程会话里调 `createProject`，确认新工程是不是 `.eprj3` 文件夹。
2. `lib_Cbb.search('')` 复查系统库里有没有现成的复用模块。
3. `lib_Cbb.create` 建一个测试模块，`openProjectInEditor` 打开，放器件和导线，确认模块符号是否自动生成。
4. 在另一个工程里 `createCbbSymbol` 放置，`pcb_Document.importChanges`，确认 PCB 是否带着模块的布局布线。
5. 导出一个模块文件，再用 `importLibrary` 导入，确认 `cbbs` 里有内容，内容是否完整。
