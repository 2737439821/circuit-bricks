# 并发编辑与「AI 画板、人同时看」的调研

- 日期：2026-12-06
- 问题：AI 在云端 EDA 工程里写原理图/PCB 时，人能不能同时打开同一个工程看？
- 结论：**可以看，但不要同时写同一个工程/同一张图页。** 官方 EDA 只有「严格模式 + 签出」才提供页级互斥；开源 EDA 基本不提供实时同编，协作靠 Git 分支/副本。AI 与人的并发要靠工程锁、只读查看或隔离副本来解决。

## 一、嘉立创 / EasyEDA 专业版

官方文档把工程协作分成两种模式：

- **自由模式**：不需要签入签出，多人编辑保存同一页会相互覆盖。
- **严格模式**：需要签出获取编辑权限，不能多人同时签出同一页。

来源：[工程协作（中文）](https://prodocs.easyeda.com/cn/project/project-collaboration/index.html)、[Project Collaboration（英文）](https://prodocs.easyeda.com/en/project/project-collaboration/)、[私有部署基本操作](https://prodocs.lceda.cn/cn/private/designer/basic-operations.html)

官方还有「多人实时协作」页面，说明实时协作是产品能力，但上面两种模式的约束仍然存在：[多人实时协作](https://prodocs.easyeda.com/cn/project/real-time-multi-person-collaboration/)

对我们的含义：

- 个人工程默认没有「签出」这一步；AI 的无头 Source API 写入也不走团队协作的签出流程。
- 同一个云工程同时开在人窗口和无头会话里，相当于自由模式的两个写者：谁最后保存谁覆盖，甚至可能互相卡住。
- 我们实测到的 300 秒放置超时、后续导入失败，和这个模型一致。

## 二、开源 EDA 的做法

### KiCad：文件锁是「劝告式」的，同一块板不能同时编辑

- KiCad 的文件锁类明确说锁是操作系统级的，用来证明写文件的进程已经不在了；[FILE_LOCK 文档](https://docs.kicad.org/doxygen/classKIPLATFORM_1_1IO_1_1FILE__LOCK.html)
- 社区讨论里说得很直接：锁文件只是提示只读/警告，**同一个板子同时编辑基本不可行**；[KiCad 论坛](https://forum.kicad.info/t/kicad8-project-lock-file-issue-on-multiple-pcs/51766/9)
- 团队协作靠 Git、分支、PR，而不是实时同编；[KiCad 团队库/工作区文档](https://docs.kicad.org/master/en/design_workspace/design_workspace.html)

### LibrePCB：文件为版本控制设计

- 所有库和工程都是人类可读文本，强调最小 diff、自包含，方便 Git 查看和合并；[LibrePCB File Format](https://librepcb.org/features/file-format/)
- 没有实时同编能力，协作 = 版本控制。

### Horizon EDA：池和工程都用 Git 管理

- 官方池文档直接建议用 Git clone/pull/push 来维护 pool；[Horizon pool setup](https://github.com/horizon-eda/horizon-docs/blob/5f6bf6dc14dbb0b61053cb4b040f9a469e2a4f27/pool-setup.rst)
- 工程和池是 JSON，适合 diff/merge，但仍是「各自工作副本 + 合并」，不是多人同时改同一份。

### KiCad Prism：Git-native 的查看、评审、发布

- 在 KiCad + Git 外面加项目工作区、只读 viewer、语义 diff/评审、发布流程；[KiCad Prism 介绍](https://pretalx.kicad.org/media/kicon-europe-2026/submissions/CVGKRE/resources/KiCAD-Prism_ea24YTv.pdf)
- 这是「写的人独占、看的人只读、评审后合并」的典型：查看和编辑分离，不靠实时同编。

## 三、AI Agent 与人的并发怎么做

- **gawt / gitagent**：一个共享 worktree，多会话/多 agent 写入前先拿**按文件锁**，锁有 TTL（默认 15 秒回收孤儿锁）；拿到别人的新鲜锁会返回「被占用」而不是硬写。另有语义意图、局部快照等机制；[gawt](https://pypi.org/project/gawt/0.6.3/)
- 常见 coding agent 做法：**每个 agent 一个 Git worktree/分支**，人看主分支或 diff，最后合并；不共享同一份工作文件。
- 共同点：要么**锁**，要么**隔离副本**，没有「两个人同时写同一个文件还安全」的方案。

## 四、模式总结

| 模式 | 代表 | 优点 | 风险 |
|---|---|---|---|
| 页级签出/锁 | 嘉立创严格模式 | 不会互相覆盖 | 需要团队协作配置；个人工程/API 不自动走 |
| 自由模式 | 嘉立创自由模式 | 不打断 | 同页保存互相覆盖 |
| 文件锁 + TTL | gawt | 适合 agent 并发 | 锁粒度、孤儿锁、锁服务本身要可靠 |
| Git 分支/工作副本 | KiCad、LibrePCB、Horizon、Prism | 可评审、可回滚 | 不是实时；需要合并 |
| 只读 viewer | KiCad Prism、EDA 网页预览 | 人可以实时看 | 不能改；预览与编辑器状态可能不同步 |

## 五、对 CircuitBricks 的结论

1. **人可以看，但不要和 AI 同时写同一个工程/同一页。**
   - 需要实时看：只读查看（网页预览、截图/报告），不要进编辑器点保存。
   - 需要改：等 AI 这一阶段结束、保存并关闭会话后再打开。
2. **AI 写入默认独占。**
   - 操作前做工程占用检查：读 `lceda-pro session list` 的窗口标题/工程名，目标工程已打开就拒绝执行。
   - 每个阶段结束输出报告、截图，再让人验收。
3. **长期方案是隔离，不是实时同编。**
   - 离线 `.eprj3` 用 Git 分支/工作副本；云端工程用副本/版本，AI 在副本写，人看主工程。
   - CBB 是共享个人库，必须单写者；同名替换只能在无人打开时做。
4. **不要依赖自由模式的「最后保存者赢」。**
   - 我们对同一云工程的实测已经出现挂起和导入失败，不能当成可靠的并发模型。

## 参考

- [嘉立创EDA 工程协作](https://prodocs.easyeda.com/cn/project/project-collaboration/index.html)
- [EasyEDA Project Collaboration](https://prodocs.easyeda.com/en/project/project-collaboration/)
- [嘉立创EDA 私有部署基本操作](https://prodocs.lceda.cn/cn/private/designer/basic-operations.html)
- [多人实时协作](https://prodocs.easyeda.com/cn/project/real-time-multi-person-collaboration/)
- [KiCad FILE_LOCK](https://docs.kicad.org/doxygen/classKIPLATFORM_1_1IO_1_1FILE__LOCK.html)
- [KiCad 论坛：同一工程多机打开](https://forum.kicad.info/t/kicad8-project-lock-file-issue-on-multiple-pcs/51766/9)
- [KiCad 团队工作区](https://docs.kicad.org/master/en/design_workspace/design_workspace.html)
- [LibrePCB File Format](https://librepcb.org/features/file-format/)
- [Horizon EDA pool setup](https://github.com/horizon-eda/horizon-docs/blob/5f6bf6dc14dbb0b61053cb4b040f9a469e2a4f27/pool-setup.rst)
- [KiCad Prism](https://pretalx.kicad.org/media/kicon-europe-2026/submissions/CVGKRE/resources/KiCAD-Prism_ea24YTv.pdf)
- [gawt / gitagent](https://pypi.org/project/gawt/0.6.3/)
