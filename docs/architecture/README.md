# 架构图

`circuitbricks-architecture.*` 是 CircuitBricks 的目标架构图，2026-12-05 用 Archify 3.0.1 生成，同日晚按两部分架构重渲染。图描述的是设计目标，功能尚未实现，进度以[目标验收表](../acceptance.md)为准。

## 这版画了什么

- 主链路：用户 → Agent Skill / CLI → 规划 → **契约闸门** → 组装 → **校验门栈** → 工程与制造文件。
- 模型判断：**模型适配层**统一对接模型厂商 API，规划、提炼边界识别、校验后修复建议都走它；模型只做判断，不直接改工程。
- EDA 接入：**EDA 网关**封装会话、模式切换、文件读写范围和标签页激活，向上只暴露 CLI 调用。
- 经验库：模块经验库分个人库和公开库，包含模块、规则和配方，由提炼/入库补充，新子电路和失败修复回流入库。
- 卡片补了新手链路（配方、覆盖判定、安全闸门）和 4.1.126 的硬限制；经验生命周期的独立图后面再出。

| 文件 | 用途 |
|---|---|
| `circuitbricks-architecture.html` | 交互版，单文件。下载后用浏览器直接打开（GitHub 不渲染 HTML）。支持缩放、路径高亮、深色主题和导出 |
| `circuitbricks-architecture.png` | 静态预览图，README 引用 |
| `circuitbricks-architecture.json` | Archify 源文件，改图后重新生成用 |

每个节点带 `sources`，指向 README、目标验收表、探测记录和调研笔记的对应行。证据固定在生成时的提交 `8f8cbd4`，仓库是 https://github.com/2737439821/circuit-bricks 。

## 重新生成

在仓库根目录执行：

```bash
node <archify>/bin/archify.mjs finalize architecture docs/architecture/circuitbricks-architecture.json docs/architecture/circuitbricks-architecture.html --repo-root . --quality showcase
```

源文件里的 `meta.output` 保留的是生成时的临时目录，重新生成前改成 `docs/architecture/circuitbricks-architecture.html`。`<archify>` 是 Archify Skill 的安装目录。

PNG 是页面在 2048×1320、浅色主题下的渲染截图，裁掉了页头、说明卡片和节点索引。
