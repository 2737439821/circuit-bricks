# 模块可靠性检查 v0

- 状态：草案，2026-12-06 落地
- 代码：`src/check/module.ts`
- 命令：`node src/cli.ts check <模块目录> [--out out/checks] [--strict]`
- 产物：`out/checks/<module>.json`

## 目的

在模块被引用、入库或同步成 CBB 之前，把已知风险列出来，由用户决定是否调整模块。检查不会自动改模块，也不会静默通过。

## 检查项

| code | 级别 | 含义 |
|---|---|---|
| `body-overlap` | `review` | 器件本体框重叠，需要用户决定是否调整布局；报告会区分焊盘是否也重叠 |
| `body-bbox-missing` | `warn` | 模块没有器件本体包围盒，无法做重叠检查 |
| `pad-disconnected` | `warn` | 焊盘没有同网络走线端点，可能靠覆铜连接，也可能漏连 |
| `outline-coverage` | `error` | 焊盘或器件落在板框外 |
| `outline-missing` | `error` | 模块缺少板框 |
| `interface-port-missing` | `warn` | 接口没有 port 坐标 |
| `manifest-unreadable` | `error` | `module.yaml` 读不出来 |
| `sch-pcb-designator-mismatch` | `error` | 原理图和 PCB 的位号不一致 |
| `schematic-empty` | `error` | 原理图切片没有器件 |
| `schematic-wire-without-net` | `warn` | 所有导线都没有网络名 |
| `single-pin-net` | `warn` | 网络只连了一个焊盘，可能是测试点或漏连 |
| `no-ground-net` | `warn` | 模块没有 GND 网络 |
| `review-pending` | `review` | 有风险但还没有人工复审 |
| `review-rejected` | `error` | 人工复审拒绝 |
| `library-review-missing` | `warn` | 没有复审记录，不能入库 |

## 输出

```json
{
  "module": "555-breathing-led",
  "decisionRequired": true,
  "summary": { "error": 0, "warn": 0, "review": 1 },
  "issues": [
    {
      "code": "body-overlap",
      "level": "review",
      "message": "7 对器件丝印/本体包围盒重叠，需要用户决定是否调整模块布局",
      "details": ["C3-C5", "C3-R6", "C3-U2", "C9-U2", "D1-R8", "Q1-Q2", "R5-R6"]
    }
  ]
}
```

- `error`：模块有结构性问题，不应该继续使用。
- `warn`：可能是设计选择，也可能是漏连，需要人工确认。
- `review`：已知风险，必须由用户决定“保留”还是“修改”；`decisionRequired` 为 `true`。
- `--strict`：有 `error` 或需要用户决定时退出码为 1，适合放进 CI 或组装前的闸门。

## 当前两个模块的结果

| 模块 | 结果 |
|---|---|
| `555-breathing-led` | 1 对本体框重叠（C9-U2），焊盘不重叠；`decisionRequired=true`，`libraryReady=false` |
| `usb-c-5v-input` | 没有重叠；没有人工复审，`libraryReady=false` |

本体框优先取 `Component Shape` 层（48），没有时回退到顶层丝印。555 用丝印文字框会报 7 对，换成物理外形框后只剩 1 对 C9-U2，且焊盘不重叠——这是本体/庭院间距问题，不是短路风险。

## 人工复审

```bash
node src/cli.ts review out/modules/555-breathing-led --approve \
  --reviewer "张三" --note "接受 C9-U2 的本体间距"
node src/cli.ts review out/modules/555-breathing-led --reject \
  --reviewer "张三" --note "需要移动 C9 并重新布线"
```

- `review.json` 写在模块包根目录，跟着模块走。
- 批准后 `decisionRequired` 变 false；再次 `check` 时 `libraryReady` 才会变 true。
- 有 `error` 时不能直接批准，需要 `--force` 并写清原因。
- 入库前必须 `libraryReady=true`；目前 `library` 命令还没实现，这一步是后续闸门。

## 策略

- 模块内布局是源工程的事实，检查只报告，不自动移动器件。
- 用户可以选择“保留源布局”，接受这些重叠；也可以选择“修改模块”，那会改变模块与源工程的一致性，需要重新验证。
- 后续 `assemble` 可以在铺模块前要求每个模块的检查报告已确认；这一步还没接。
