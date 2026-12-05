# 装配计划 v0

- 状态：草案，脚本生成已实现；整板导入还没在干净工程里复验
- 代码：`src/assemble/plan.ts`、`src/assemble/script.ts`
- 产物：`out/assemble/<board>.js`（EDA invoke 脚本）

## board.yaml

```yaml
name: usb-555-demo
project: 27b78b40da4149ba94748c886719d624
modules:
  - cbb: usb-c-5v-input
    at: [0, 0]
  - cbb: 555-breathing-led
    at: [1500, 0]
```

| 字段 | 说明 |
|---|---|
| `name` | 板子名称，也是脚本输出名 |
| `project` | 目标云端工程 UUID |
| `modules[].cbb` | 个人库里 CBB 的固定名称，必须先跑过 `cb sync` |
| `modules[].at` | 原理图放置位置，单位 10 mil；两个模块要留出间距 |

## 命令

```bash
node src/cli.ts assemble boards/usb-555-demo.yaml --out out/assemble
```

输出脚本后，在登录的无头会话里执行：

```bash
lceda-pro invoke --session <id> --code-file out/assemble/usb-555-demo.js --timeout 240000
```

## 脚本做什么

1. 打开目标工程，取第一张原理图、第一个图页和第一块 PCB。
2. 对每个模块：按名称在个人库找到 CBB，打开它拿到图页 UUID，再切回目标工程，用 `placeCbbSchematicPage` 铺到 `at` 位置，保存原理图。
3. 全部铺完后，重新打开目标工程，在 PCB 上执行 `importChanges(目标原理图, true)`，回读器件和走线。

## v0 的假设

- 目标工程是**空工程**：一块板、一张图页、一块 PCB，没有旧器件/走线/模块。
- 不要在脚本外先清空或新建板；目前清空/新建板之后 `importChanges` 会返回 `false`（见 CBB spike 记录）。
- 模块 CBB 已经在个人库，且名称与 `board.yaml` 一致。
- EDA 已登录、ONLINE 模式。

## 还没验证的

- 两个模块铺进同一个空工程后，`importChanges` 能否成功把 17 个器件和两套布局带进 PCB。
- 模块之间的连线、板框合并、整板 DRC 还没做；v0 只验证“能放进来、能导入”。

## 下一步

1. 用一个新的空工程复验上面的流程。
2. 通过后加模块间网络连接（按接口网络名合并）。
3. 再加板框合并、整板 DRC 和报告。
