# 真机探测记录

> 这里是第一周真机探测清单的记录。每一项写明命令、关键返回值和结论。
> 结论只对记录时的环境成立。标「文档」的条目来自 `lceda-pro doc` 的内置参考，没有在真机上跑过。

- 探测日期：2026-12-04
- 环境：Windows 11，嘉立创EDA专业版 4.1.123（构建 `e61f456f`，2026-12-03 编译），`lceda-pro` 命令行，Git Bash
- 探测时 EDA **未登录**，所有探测都在不可见的无头会话里完成，没有弹出任何窗口

## 状态总览

| 编号 | 探测项 | 状态 | 记录 |
|---|---|---|---|
| 1 | CLI 版本与命令清单 | 完成 | [p01](p01-cli-and-headless.md) |
| 2 | 官方练习提示词（555 呼吸灯板） | 未开始 | |
| 3 | 复用模块全链路 | 阻塞：要在 EDA 里登录后才能建模块 | [api-audit](api-audit.md)（文档层结论） |
| 4 | 运行模式与模块工程的磁盘形态 | 部分：模式行为已确认，磁盘形态未测 | [p01](p01-cli-and-headless.md)、[p04](p04-run-mode-and-login.md) |
| 5 | 从文本导入模块 | 阻塞：需要登录；文档层确认有导入接口 | [api-audit](api-audit.md) |
| 6 | 布局保护 | 未开始：需要登录后建测试工程 | |
| 7 | 提炼读取 | 完成：基于官方示例工程的只读部分 | [p07](p07-extraction-read.md) |
| 8 | 校验与导出 | 完成：DRC 回读与三种制造文件导出 | [p08](p08-validation-export.md) |
| 9 | 无头模式 | 完成 | [p01](p01-cli-and-headless.md) |
| 10 | 技术路线定稿 | 未开始：等 3、5、6 完成 | |

## 目前的结论

1. **提炼和校验需要的读取接口都可用，而且不需要登录。** 原理图用 `sch_Document.getElementsInRegion` 按区域取元素，网表用 `sch_Netlist.getNetlist`；PCB 用 `pcb_Primitive.findPrimitives` 按条件取图元。DRC 结果能按结构化明细读回，Gerber、BOM、坐标文件能直接写到本地目录。
2. **复用模块的原生接口仍然缺四样。** 没有生成或更新模块符号的接口，没有批量复用，没有从模板更新布局布线，也没有区域网表的公开方法。这与立项前的调研一致。
3. **导入复用模块文件有了接口。** `sys_FileManager.importLibrary` 接受 `.elibz` 和 `.elibz2`，返回值里有 `cbbs` 字段。立项前调研的结论是「没找到」，现在要改成「接口在，效果待验证」。
4. **`open --path` 打开本地工程会把应用切到半离线模式，不持久化。** 在线模式下 `createProject` 会忽略文件格式参数，半离线模式下默认就是 EPRJ3。所以用本地工程会话建工程，有机会直接得到 `.eprj3` 文本文件夹，不必手动切模式。
5. **卡点是登录。** 未登录时没有个人库，系统库里搜不到复用模块。探测 3、5、6 都要在个人库里建模块，需要先在 EDA 界面登录。

## 复现方法

以下命令在 Git Bash 里执行。PowerShell 不能直接捕获 `lceda-pro` 的输出，要用管道或重定向。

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

# 4. 收尾：关闭会话并停掉后台服务
lceda-pro session close --session <sessionId> --destroy
lceda-pro stop
```

四个脚本在 `scripts/` 下。`env-info`、`sch-read`、`pcb-read` 只读；`pcb-export` 会在 `outDir` 下写 3 个文件，工程本身不改。整套流程跑完约 30 秒。

示例工程和它的导出物没有开放许可证，不进仓库，只在本地临时使用。
