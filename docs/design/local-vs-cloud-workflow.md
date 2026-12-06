# 本地工程与云端工程的工作方式

- 日期：2026-12-06
- 问题：本地项目可以直接建工作目录；云端项目怎么给 AI 用，人又怎么看？

## 一、本地工程：直接复制工作目录

本地 `.eprj3` / `.epro2` 就是文件，最适合 AI：

```
work/<project>/
├── source/            原始导出或复制的工程
├── modules/           提炼出的模块包
├── checks/            检查报告
└── scripts/           sync / assemble 脚本
```

- AI 在副本上提炼、检查、生成脚本，人看原件。
- 用 Git 管理 `work/` 之外的模块包和文档；`work/` 默认不进仓库。
- 本地模式不能放云端 CBB，也不能用 `placeCbbSchematicPage`；最终落工程必须回云端。

## 二、云端工程：没有“本地工作目录”，只有三种做法

### 1. 导出快照，离线分析（推荐做提炼/检查）

官方支持「导出工程到本地」：[导出工程到本地](https://prodocs.easyeda.com/cn/project/file-save-as-local/)

流程：

1. 在 EDA 里打开云端工程，导出 `.epro2` / `.eprj3` 到 `work/<project>/source/`。
2. AI 用 `cb inspect` / `cb extract` / `cb check` 离线跑。
3. 需要改云端时，走下面的「单写者」流程，不要试图把导出的文件直接同步回去。

注意：导出是**快照**，不是双向同步；云端改了要重新导出。

### 2. 单写者：AI 直接写云端工程

适合 `sync` 和 `assemble`，因为 CBB 和落工程只能在云端做。

流程：

1. 人关掉目标工程。
2. AI `cb checkout <工程名>`，检查 `session list` 有没有同工程窗口。
3. AI 执行 `sync` / `assemble` 生成的 EDA 脚本。
4. AI `cb release <工程名>`。
5. 人再打开工程验收。

这就是我们按立创 EDA 严格模式做的本地签出，详见 [concurrency-strict-mode.md](concurrency-strict-mode.md)。

### 3. 副本：人要同时看，就让 AI 写另一个工程

如果人必须边看边等：

1. 在云端把工程**复制/另存为副本**，例如 `261205Test-AI`。
2. AI 只写副本，人看原工程。
3. AI 写完后，人对比副本和原工程，决定是否手工合入。

云端复制/另存为的具体入口随版本变化，工程列表和工程菜单里都有；核心是让两个工程 UUID 不同，避免两个客户端写同一份。

### 4. 版本快照：写之前留退路

官方有工程版本控制：[版本控制](https://prodocs.easyeda.com/cn/project/file-version-control/)、[创建/切换版本](https://prodocs.easyeda.com/cn/project/file-backup-recovery/)

AI 写入前先创建一个版本（或让用户手动创建），写坏了可以切回。版本快照不能让人和 AI 同时编辑同一份工程，只是回滚手段。

## 三、哪种操作需要云端

| 操作 | 本地快照 | 云端工程 |
|---|---|---|
| `inspect` / `extract` / `check` | 可以 | 可以（先导出） |
| `sync` 建 CBB | 不行 | 必须 |
| `assemble` 铺模块、导入 PCB | 不行 | 必须 |
| DRC / 制造文件 | 可以离线看文件 | 通常云端跑 |
| 人同时查看 | 可以看本地副本 | 同一工程不建议 |

## 四、推荐默认流程

1. **分析阶段**：导出云端快照到 `work/<project>/source/`，AI 离线提炼、检查，产出模块包和报告。
2. **写入阶段**：人关闭目标工程，AI `checkout` → 写云端 → `release`，人再打开验收。
3. **需要并行看**：复制云端工程给 AI，人看原工程；不要两个客户端写同一个 UUID。
4. **每次写入前**：创建云端版本快照，留回滚点。

## 参考

- [导出工程到本地](https://prodocs.easyeda.com/cn/project/file-save-as-local/)
- [版本控制](https://prodocs.easyeda.com/cn/project/file-version-control/)
- [创建/切换版本](https://prodocs.easyeda.com/cn/project/file-backup-recovery/)
- [工程协作](https://prodocs.easyeda.com/cn/project/project-collaboration/index.html)
- [并发编辑调研](../research/concurrent-eda-collaboration.md)
- [工程签出](concurrency-strict-mode.md)

## AI 建工程：必须用 FREE 模式

实测 dmt_Project.createProject：

- collaborationMode = STRICT：能建工程、能铺模块，但 pcb_Document.importChanges 一直返回 false，PCB 里没有器件。
- collaborationMode = FREE：建工程、铺两个模块、导入 PCB 都成功（17 器件、89 段走线）。

所以 AI 自己建工程时用 FREE；如果一定要 STRICT，需要先解决签出/导入的配合，当前 v0 不支持。
