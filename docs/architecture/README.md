# 架构图

`circuitbricks-architecture.*` 是 CircuitBricks 的目标架构图，2026-12-05 用 Archify 3.0.1 生成。图描述的是设计目标，功能尚未实现，进度以[目标验收表](../acceptance.md)为准。

| 文件 | 用途 |
|---|---|
| `circuitbricks-architecture.html` | 交互版，单文件。下载后用浏览器直接打开（GitHub 不渲染 HTML）。支持缩放、路径高亮、深色主题和导出 |
| `circuitbricks-architecture.png` | 静态预览图，README 引用 |
| `circuitbricks-architecture.json` | Archify 源文件，改图后重新生成用 |

每个节点带 `sources`，指向 README、目标验收表和调研笔记的对应行。证据固定在生成时的提交 `a2418a6`，仓库是 https://github.com/2737439821/circuit-bricks 。

## 重新生成

在仓库根目录执行：

```bash
node <archify>/bin/archify.mjs finalize architecture docs/architecture/circuitbricks-architecture.json docs/architecture/circuitbricks-architecture.html --repo-root . --quality showcase
```

源文件里的 `meta.output` 保留的是生成时的临时目录，重新生成前改成 `docs/architecture/circuitbricks-architecture.html`。`<archify>` 是 Archify Skill 的安装目录。

PNG 是页面在 2048×1320、浅色主题下的渲染截图，裁掉了页头、说明卡片和节点索引。
