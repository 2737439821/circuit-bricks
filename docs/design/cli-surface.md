# CLI 命令面 v0

- 状态：草案，2026-12-05
- 入口：`node src/cli.ts <command>`，Node.js 24 直接运行 TypeScript，不需要构建

## 约定

- 所有命令接收一个工程路径：`.eprj3` 文件夹、`.epcb2`、`.epru` 或 `.epro2`。
- 输出用 JSON，便于测试和后续模型调用；不交互、不读 stdin。
- 失败退出码非 0，错误信息写 stderr。
- 路径参数用系统原生写法；模块包里的来源路径统一转成正斜杠的相对路径。

## inspect

列出工程里的器件、器件名、坐标、角度和焊盘网络，用来挑提炼边界。

```bash
node src/cli.ts inspect "board.epro2"
node src/cli.ts inspect "board.epro2" --designator U2
```

输出包含 `source`、`sha256`、`stats` 和 `components[]`。

## extract

按位号切出一个模块包。

```bash
node src/cli.ts extract "board.epro2" \
  --designators J1,R1,R2,C1,C7 \
  --name usb-c-5v-input \
  --title "USB-C 5V 输入" \
  --description "USB-C 取电、CC 下拉与 5V 输入滤波" \
  --out out/modules
```

| 参数 | 默认 | 说明 |
|---|---|---|
| `<工程>` | 必填 | 工程路径 |
| `--designators` | 必填 | 逗号分隔的位号 |
| `--name` | 必填 | 模块名，也是输出目录名 |
| `--out` | `out/modules` | 输出根目录 |
| `--version` | `0.1.0` | 模块版本 |
| `--title` | 同 name | 标题 |
| `--description` | 空 | 说明 |
| `--license` | `MIT` | 许可证 |
| `--margin` | `100` | 布局包围盒边距（mil） |
| `--track-margin` | `20` | 走线/过孔截取边距（mil） |
| `--sch-margin` | `30` | 原理图包围盒边距（10 mil） |

输出：

```json
{
  "output": "out/modules/usb-c-5v-input",
  "name": "usb-c-5v-input",
  "counts": { "components": 5, "pads": 24, "nets": 4, "interfaceNets": 2, "tracksInModule": 24, "tracksTotal": 191, "viasInModule": 0, "viasTotal": 16, "schComponents": 5, "schWires": 18, "schPorts": 2, "bomItems": 4 },
  "interfaces": ["GND", "VBUS"],
  "internalNets": ["$1N1", "$1N2"],
  "sch": { "components": 5, "wires": 18, "ports": 2 },
  "bom": 4,
  "validation": "pass"
}
```

模块包格式见 [module-format-v0.md](module-format-v0.md)。

## sync

把模块包整理成同步计划，生成给 EDA 无头会话执行的 invoke 脚本。命令本身不连 EDA、不需要登录。

```bash
node src/cli.ts sync out/modules/usb-c-5v-input \
  --cbb-name usb-c-5v-input \
  --out out/sync
```

| 参数 | 默认 | 说明 |
|---|---|---|
| `<模块目录>` | 必填 | 含 `module.yaml`、`layout.json`、`sch/schematic.json` |
| `--cbb-name` | 模块名 | CBB 名称前缀；执行时会追加时间戳 |
| `--offset` | `300` | 原理图坐标偏移，避免压在原点 |
| `--out` | `out/sync` | 脚本输出目录 |

输出：

```json
{
  "module": "usb-c-5v-input",
  "version": "0.1.0",
  "cbbName": "usb-c-5v-input",
  "script": "out/sync/usb-c-5v-input.js",
  "counts": { "components": 5, "wires": 31, "ports": 2, "tracks": 24, "vias": 0, "outline": 11 }
}
```

生成的脚本做这些事：建 CBB、放器件、读实际引脚坐标后给每个引脚放网络标签、保存原理图、导入 PCB、按 `layout.json` 的 PCB 坐标落位、画板框、放覆铜/走线/过孔、保存、回读。原理图不照搬源图的导线坐标；网络标签按实际引脚放置，源工程里的 `$1N1` 这类名字会映射成 `NET1` 这类安全名，PCB 走线/覆铜也同步映射。

CBB 名称是固定的：执行前会删除个人库里同名 CBB，再新建一个。名称稳定，但 uuid 每次都会变；组装阶段要按名称解析最新 uuid。

```bash
lceda-pro open --headless true
lceda-pro invoke --session <id> --code-file out/sync/usb-c-5v-input.js --timeout 180000
```

注意：同一个云端工程不要同时开在两个客户端里，否则保存/放置可能一直等。

## assemble

读装配计划 `board.yaml`，生成在目标空工程里铺模块 CBB、再导入 PCB 的 EDA invoke 脚本。命令本身不连 EDA。

```bash
node src/cli.ts assemble boards/usb-555-demo.yaml --out out/assemble
```

| 参数 | 默认 | 说明 |
|---|---|---|
| `<board.yaml>` | 必填 | 目标工程 UUID、模块 CBB 名称和放置位置 |
| `--out` | `out/assemble` | 脚本输出目录 |

计划格式和当前限制见 [assembly-plan-v0.md](assembly-plan-v0.md)。

## check

对模块包做离线可靠性检查，输出风险清单；不会自动修改模块。

```bash
node src/cli.ts check out/modules/555-breathing-led --out out/checks
node src/cli.ts check out/modules/555-breathing-led --strict
```

| 参数 | 默认 | 说明 |
|---|---|---|
| `<模块目录>` | 必填 | 模块包目录 |
| `--out` | `out/checks` | 报告输出目录 |
| `--strict` | 关 | 有 error 或需要用户决定时退出码 1 |

检查项和级别见 [module-check-v0.md](module-check-v0.md)。`body-overlap` 是 `review` 级别，会设 `decisionRequired=true`，由用户决定保留源布局还是修改模块。

## review

记录人工复审结论，写入模块包根目录的 `review.json`。批准后 `check` 的 `decisionRequired` 变 false，`libraryReady` 才会变 true。

```bash
node src/cli.ts review out/modules/555-breathing-led --approve --reviewer "张三" --note "接受 C9-U2 间距"
node src/cli.ts review out/modules/555-breathing-led --reject --reviewer "张三" --note "需要移动 C9"
```

| 参数 | 说明 |
|---|---|
| `--approve` / `--reject` | 二选一 |
| `--reviewer` | 必填，复审人 |
| `--note` | 复审说明 |
| `--force` | 有 error 时仍批准，需写清原因 |

## checkout / release

按立创 EDA 严格模式的思路，在 AI 写入前做本地工程签出；同一工程已经被别的窗口打开时拒绝签出。

```bash
node src/cli.ts checkout 261205Test
node src/cli.ts release 261205Test
```

| 参数 | 说明 |
|---|---|
| `<工程名>` | 会话标题里能匹配到的工程名 |
| `--force` | 跳过窗口检查和旧锁，仍记录当前打开的会话 |

锁文件在 `.circuitbricks/locks/`，默认 2 小时新鲜。细节和限制见 [concurrency-strict-mode.md](concurrency-strict-mode.md)。

## validate

生成整板验证脚本：遍历工程里的每一块板，跑原理图 ERC 和 PCB DRC。模块 CBB 的 DRC 不能替代这一层。

```bash
node src/cli.ts validate <工程 UUID> --out out/validate
lceda-pro invoke --session <id> --code-file out/validate/<工程UUID>.js --timeout 240000
```

`passed` 只有在所有板 ERC 违规数为 0、PCB DRC 状态为 `passed` 且总数为 0 时才为 true。分层和限制见 [validation-v0.md](validation-v0.md)。

## 测试与类型检查

```bash
npm install
npm test
npm run typecheck
```

测试用合成的小板（`tests/fixture.ts`），不依赖用户的工程文件，也不把账号信息带进仓库。

## 后续命令

| 命令 | 作用 | 状态 |
|---|---|---|
| `sync` | 模块包 → CBB 同步脚本 | 已实现（v0 生成脚本，执行需登录 EDA） |
| `assemble` | 装配计划 → 铺模块/导入 PCB 脚本 | 已实现脚本生成；整板导入待空工程复验 |
| `check` | 模块包可靠性检查 | 已实现 |
| `review` | 记录人工复审结论 | 已实现 |
| `checkout` / `release` | 本地工程签出/释放 | 已实现 |
| `validate` | 整板 ERC + DRC 报告脚本 | 已实现脚本生成 |
| `plan` | 需求 → 装配计划 `board.yaml` | 未实现 |
| `assemble` | 装配计划 → 整板工程 | 未实现 |
| `validate` | 契约、ERC/DRC、网表、布局比对 | 未实现 |
| `library` | 索引、校验、目录生成 | 未实现 |
