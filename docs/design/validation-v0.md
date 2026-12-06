# 验证分层 v0

- 状态：草案，2026-12-06
- 命令：`check`（离线模块检查）、`validate`（整板 ERC/DRC）
- 原则：**验收只看整板，模块级 DRC 只做冒烟**

## 为什么要分层

模块 CBB 的 DRC 是在一个只有模块自身的小板上跑的：

- 没有整板板框、铺铜和规则；
- 没有模块间的连接和间距；
- 少量混合封装焊盘会一直报未连接。

所以 CBB 的 DRC 2 条、21 条都**不能**当作 A2.2 的证据。A2.2 要求的是最终整板工程：

- 原理图 ERC 0 错误；
- PCB DRC 0 错误；
- 覆盖工程里的每一块板。

## 三层

| 层 | 命令 | 作用 | 能否作为验收证据 |
|---|---|---|---|
| 模块静态检查 | `cb check` | 位号、焊盘、板框、本体重叠、原理图风险 | 不能，作为入库前审查 |
| CBB 冒烟 | `cb sync` 后跑 DRC | 模块自身能否建库、导入 | 不能，只用于开发诊断 |
| 整板验证 | `cb validate <projectUuid>` | 遍历工程所有板，跑 ERC + PCB DRC | 可以，A2.2 只认这一层 |

## validate

```bash
node src/cli.ts validate <工程 UUID> --out out/validate
lceda-pro invoke --session <id> --code-file out/validate/<工程UUID>.js --timeout 240000
```

脚本做的事：

1. 打开目标工程；
2. `dmt_Board.getAllBoardsInfo()` 拿全部板；
3. 对每块板：打开原理图图页，跑 `sch_Drc.check(true, false, true)`；打开 PCB，跑 `pcb_Drc.checkDetailed({ includeGroups: true })`；
4. 汇总每块板的 ERC 违规数、DRC 状态和总数；
5. `passed` 只有在**所有板** ERC 违规数为 0、PCB DRC 状态为 `passed` 且总数为 0 时才为 true。

输出是 JSON，可以直接作为验收报告的一部分。

## 注意

- ERC 严格模式下 warning 也算不通过；报告会分别给 errors / warnings。
- 浮动引脚、刻意保留的未连接项也会被算进去；如果确有设计意图，需要在报告里单独说明，不能直接当成通过。
- 整板 DRC 通过后，还要单独检查 Gerber/BOM/坐标文件（A2.4），validate 不覆盖制造文件。
- CBB 的 DRC 数字只写在开发记录里，不写进验收表。

## 已知问题：CBB 放置会带出模块板

在 `261206test` 上实测，`placeCbbSchematicPage` 放两个模块后，工程里出现了 `usb-c-5v-input`、`555-breathing-led` 两块额外的板，和拼好的 `Board1` 并列。`cb validate` 会按“整个工程”遍历，所以这三块板都会被检查：

| 板 | ERC | DRC |
|---|---|---|
| Board1（拼好的板） | 105 warnings | 26 |
| usb-c-5v-input（模块板） | 1 | 2 |
| 555-breathing-led（模块板） | 3 | 18 |

整板报告 `passed=false`。下一步要先合并/清理模块板，让整个工程只剩拼好的板；否则整板验证会把模块板也算进去。

## 警告：不要在工程打开时删模块板

实测在 `261206test` 里用 API 删除 `usb-c-5v-input`、`555-breathing-led` 两块模块板后，Board1 的 PCB 文档变成 `notLoaded`，`waitForDocumentReady` 永远 false，PCB DRC 报“画布内没有相关订阅”。这个工程已经需要重建。

正确顺序要么不删模块板，要么先验证删除后 PCB 仍能加载；当前 v0 没有安全的合并方式。
