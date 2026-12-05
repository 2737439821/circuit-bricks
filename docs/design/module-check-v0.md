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
| `body-overlap` | `review` | 器件丝印/本体包围盒重叠，需要用户决定是否调整布局 |
| `body-bbox-missing` | `warn` | 模块没有器件本体包围盒，无法做重叠检查 |
| `pad-disconnected` | `warn` | 焊盘没有同网络走线端点，可能靠覆铜连接，也可能漏连 |
| `outline-coverage` | `error` | 焊盘或器件落在板框外 |
| `outline-missing` | `error` | 模块缺少板框 |
| `interface-port-missing` | `warn` | 接口没有 port 坐标 |
| `manifest-unreadable` | `error` | `module.yaml` 读不出来 |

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
| `555-breathing-led` | 1 条 `body-overlap`（7 对），`decisionRequired=true` |
| `usb-c-5v-input` | 1 条 `body-overlap`（2 对），`decisionRequired=true` |

两个模块的焊盘连通性和板框覆盖都通过。

## 策略

- 模块内布局是源工程的事实，检查只报告，不自动移动器件。
- 用户可以选择“保留源布局”，接受这些重叠；也可以选择“修改模块”，那会改变模块与源工程的一致性，需要重新验证。
- 后续 `assemble` 可以在铺模块前要求每个模块的检查报告已确认；这一步还没接。
