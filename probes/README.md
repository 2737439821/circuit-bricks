# 真机探测记录

> 这里是第一周真机探测清单的记录。每一项写明命令、关键返回值和结论。
> 结论只对记录时的环境成立。标「文档」的条目来自 `lceda-pro doc` 的内置参考，没有在真机上跑过。

- 探测日期：2026-12-04
- 环境：Windows 11，嘉立创EDA专业版，`lceda-pro` 命令行，Git Bash。探测 1、4、7、8、9 和官方练习在 4.1.123（构建 `e61f456f`）上完成；探测 3、5、6 在升级后的 4.1.126（构建 `e878aa07`）上完成
- 探测 1、4、7、8、9 在不可见的无头会话里完成，没有弹出任何窗口，当时 EDA **未登录**。官方练习中途客户端重启，后半在用户打开的可见窗口会话里完成。探测 3、5、6 在 EDA 登录后进行，用的是命令行另开的无头会话；排查模块符号放置时短暂开过一个可见窗口
- 第二轮：2026-12-05，4.1.126，半离线（导入、改版）和在线（云端同步）都用过，记录在 [p09](p09-import-export-and-file-io.md)

## 状态总览

| 编号 | 探测项 | 状态 | 记录 |
|---|---|---|---|
| 1 | CLI 版本与命令清单 | 完成 | [p01](p01-cli-and-headless.md) |
| 2 | 官方练习提示词（555 呼吸灯板） | 完成：从空工程做到 Gerber/BOM/坐标文件 | [p02](p02-official-practice.md) |
| 3 | 复用模块全链路 | 完成：能建模块，能把模块铺进工程并带上 PCB 布局布线；模块符号实例放不上 | [p03](p03-reuse-module-chain.md) |
| 4 | 运行模式与模块工程的磁盘形态 | 部分：模式行为、普通工程的落盘形态、模块归档的导出已确认；半离线下的模块未测 | [p01](p01-cli-and-headless.md)、[p04](p04-run-mode-and-login.md)、[p05](p05-import-from-file.md) |
| 5 | 从文本导入模块 | 完成：从文件放置的接口没有实现；文件里的模块标记已确认；`importLibrary` 未测 | [p05](p05-import-from-file.md) |
| 6 | 布局保护 | 完成 | [p06](p06-layout-protection.md) |
| 7 | 提炼读取 | 完成 | [p07](p07-extraction-read.md)、[p02](p02-official-practice.md) |
| 8 | 校验与导出 | 完成：DRC 回读与三种制造文件导出 | [p08](p08-validation-export.md) |
| 9 | 无头模式 | 完成 | [p01](p01-cli-and-headless.md) |
| 10 | 技术路线定稿 | 完成，结论在[仓库 README](../README.md#技术路线) | |

### 第二轮：改版与文件接口（2026-12-05）

| 项 | 结果 | 记录 |
|---|---|---|
| 导入 `.epro2`、改版、导出制造文件、回环校验 | 完成，PCB DRC 0 条、飞线 0 条 | [p09](p09-import-export-and-file-io.md) |
| 文件接口的读写范围 | 完成：读只认临时目录和 EDA 自己的目录，写不限 | [p09](p09-import-export-and-file-io.md) |
| 原理图、PCB 写入接口与踩坑 | 完成 | [p09](p09-import-export-and-file-io.md) |

## 结论

**读取和出板**

1. **提炼和校验需要的读取接口都可用，而且不需要登录。** 原理图用 `sch_Document.getElementsInRegion` 按区域取元素，网表用 `sch_Netlist.getNetlist`；PCB 用 `pcb_Primitive.findPrimitives` 按条件取图元。DRC 结果能按结构化明细读回，Gerber、BOM、坐标文件能直接写到本地目录。
2. **从空工程到制造文件的整条流程不依赖登录。** 官方练习的 20 器件双层板全部在本地完成：原理图 DRC 0 条，内置自动布线约 14 秒布通，PCB DRC 0 违规。详见 [p02](p02-official-practice.md)。
3. **用接口画原理图有三个与文档不符的地方。** Source 接口画的导线组之间不连通，要用画布接口；`update` 移动器件会丢器件绑定，要用「删除 + 重新放置」；`getGeometry` 回读的电源符号包围盒上下颠倒。写完必须读网表核对。

**复用模块**

4. **模块能用接口建、能画，能铺进工程。** `placeCbbSchematicPage` 把模块图页的内容铺到用户图页上，PCB 同步时模块的布局和走线整块带出，相对坐标不变。验收项「模块内布局与模块包一致」的前提成立。详见 [p03](p03-reuse-module-chain.md)。
5. **模块符号这条路在 4.1.126 上走不通。** 模块符号不会跟着原理图生成，用接口补的引脚不落库；`createCbbSymbol` 放不上实例，每调一次还往工程里复制一份模块；从归档文件放置的 `addCbbSymbolFromFile` 返回 `NOT_IMPLEMENTED`。立项前查到的另外三样缺口不变：没有批量复用，没有从模板更新布局布线，没有区域网表的公开方法。
6. **模块内容在文件里有标记。** 铺入的器件带 `Reuse Block` 属性，归在一个以模块命名的 `GROUP` 里；模块副本各文档的 `META.source` 记着来源。归档 `.epro2` 里的 `.epru` 和 `.esch2` 是同一套记录流。详见 [p05](p05-import-from-file.md)。
7. **布局保护可用。** 锁定的器件不会被自动布局移动。`RoutingNets` 能让自动布线只布点名的网络。布线器本来就不重布已经连通的线，模块内的走线原样保留。覆铜重算正常，DRC 0 违规。详见 [p06](p06-layout-protection.md)。

**运行环境**

8. **`open --path` 打开本地工程会把应用切到半离线模式。** 在线模式下 `createProject` 会忽略文件格式参数，半离线模式下默认就是 EPRJ3，建出来的就是 `.eprj3` 文件夹，不需要登录。
9. **`.eprj3` 文件可以直接解析。** 器件坐标、导线、走线、铺铜都在记录正文里，删除的对象是空正文记录。离线提炼不需要打开工程。

**卡点**

10. **现在的卡点不是登录，是三件事。** 一是模块必须先进云端个人库，离线分发模块没有接口；二是模块符号实例放不上，只能用铺开的方式；三是没有在界面里验证过手动放置模块符号，这一步需要人来做。

**第二轮补充**

11. **导入工程文件的接口可用。** `importProjectByProjectFile` 配「客户端本地路径」能把 `.epro2` 落成本地 `.eprj3` 文件夹工程，需要半离线模式。返回的 `uuid` 是文件绝对路径的 SHA-256，同名工程不覆盖。
12. **文件接口的读和写范围不一样。** 读只认系统临时目录和 `Documents\LCEDA-Pro` 下 EDA 自己的目录；项目文件夹在 E 盘，能写、能列目录，但读返回 `undefined`。要让 EDA 读文件，先拷到临时目录或 EDA 的工程目录。
13. **从导入到导出的链路走通了。** 在本地工程上改版后，BOM、坐标文件、Gerber、工程留档、预览图都能生成并落盘；导出前要先激活 PCB 标签页。

## 复现方法

以下命令在 Git Bash 里执行。PowerShell 不能直接捕获 `lceda-pro` 的输出，要用管道或重定向。

文件要放在 EDA 读得到的位置：系统临时目录或 `Documents\LCEDA-Pro` 下。项目文件夹只能写不能读，原因见 [p09](p09-import-export-and-file-io.md)。

```bash
# 1. 把官方示例工程拷到临时目录，避免改动 EDA 数据目录里的原件
cp "$USERPROFILE/Documents/LCEDA-Pro/example-projects/示例工程_快速入门.eprj2" /tmp/probe-quickstart.eprj2

# 2. 无头打开，记下返回的 sessionId
lceda-pro open --path "<临时目录>/probe-quickstart.eprj2" --headless

# 3. 依次运行探测脚本（路径用正斜杠，outDir 以斜杠结尾）
lceda-pro invoke --session <sessionId> --code-file probes/scripts/env-info.js
lceda-pro invoke --session <sessionId> --code-file probes/scripts/sch-read.js
lceda-pro invoke --session <sessionId> --code-file probes/scripts/pcb-read.js
lceda-pro invoke --session <sessionId> --code-file probes/scripts/pcb-export.js --args '{"outDir":"<输出目录>/"}'

# 4. 收尾：关闭自己开的会话。stop 会停掉整个后台服务，只在该停的时候用
lceda-pro session close --session <sessionId> --destroy
```

前四个脚本在 `scripts/` 下。`env-info`、`sch-read`、`pcb-read` 只读；`pcb-export` 会在 `outDir` 下写 3 个文件，工程本身不改。整套流程跑完约 30 秒。

另外三个是实验脚本，各自说明一个结论，参数和预期结果见对应的记录：

| 脚本 | 说明什么 | 记录 |
|---|---|---|
| [exp-wire-join.js](scripts/exp-wire-join.js) | Source 接口画的导线组不连通，画布接口画的会合并 | [p02](p02-official-practice.md#复现方法) |
| [exp-update-binding.js](scripts/exp-update-binding.js) | `update` 移动器件后 DRC 报 `MISSDEVICE`、`MISSFOOTPRINT` | [p02](p02-official-practice.md#复现方法) |
| [exp-module-pcb-carry.js](scripts/exp-module-pcb-carry.js) | 模块铺入图页后，PCB 带着模块的布局和走线 | [p03](p03-reuse-module-chain.md#复现方法) |

第二轮的脚本更多，作为本地探测材料不入库，要紧的几个列在 [p09](p09-import-export-and-file-io.md)。

官方 skill 的约定：`origin` 为 `user` 的会话是用户自己打开的窗口，不要关闭或强制结束；`stop`、`session abort`、`activate` 只在用户明确要求时执行。排查需要可见窗口时，用 `lceda-pro open` 另开一个自己的窗口，用完 `session close --destroy` 关掉。

示例工程和它的导出物没有开放许可证，不进仓库，只在本地临时使用。

## 清理测试数据

探测 3、5、6 在账号里建过一个测试工程和两个测试模块。模块用 `lib_Cbb.delete` 删掉了。工程用 `dmt_Project.deleteProject` 删不掉，返回 `false`，要在界面里手动删除。往账号里建测试数据之前，先想好怎么删。
