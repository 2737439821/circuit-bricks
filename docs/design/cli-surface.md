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
| `plan` | 需求 → 装配计划 `board.yaml` | 未实现 |
| `assemble` | 装配计划 → 整板工程 | 未实现 |
| `validate` | 契约、ERC/DRC、网表、布局比对 | 未实现 |
| `library` | 索引、校验、目录生成 | 未实现 |
