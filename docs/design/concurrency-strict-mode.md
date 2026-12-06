# 工程签出：按立创 EDA 严格模式做

- 状态：v0，2026-12-06
- 代码：`src/lock/session.ts`、`src/lock/checkout.ts`
- 命令：`checkout` / `release`

## 背景

嘉立创 EDA 专业版的严格模式要求先签出再编辑，同一页不能多人同时签出；自由模式则谁最后保存谁覆盖。我们的 AI 无头会话不走团队签出流程，所以要在 CLI 里补一个本地签出协议：

- 目标工程已经出现在任何存活 EDA 会话标题里 → 拒绝签出；
- 签出后在 `.circuitbricks/locks/` 写锁文件；
- AI 写完执行 `release`；
- 人看到锁就不要打开同一工程。

这不能替代云端的真正互斥，但能把「AI 和人在同一个工程上同时写」这个已知风险挡在操作前。

## 用法

```bash
# AI 写入前
node src/cli.ts checkout 261205Test

# 执行 sync / assemble 脚本
lceda-pro invoke --session <id> --code-file out/sync/usb-c-5v-input.js --timeout 180000

# 写完释放
node src/cli.ts release 261205Test
```

- 如果 `session list` 里已经有 `261205Test` 的窗口，`checkout` 直接失败，并列出窗口。
- 锁文件默认 2 小时视为新鲜；残留锁需要 `--force` 覆盖。
- `--force` 只跳过锁和窗口检查，仍然会把当前打开的会话记录到锁文件里。

## 限制

- 靠会话标题匹配工程名，标题里没有工程名时判断不到；这种情况下只能靠人遵守。
- 签出之后人仍然可以打开工程，CLI 拦不住；所以它是协议 + 检查，不是强锁。
- 云工程真正的编辑互斥仍由 EDA 的协作模式决定；个人工程默认没有签出。
- 锁只在本地，换机器看不到。

## 和 sync / assemble 的关系

`sync` 的 CBB 名称、`assemble` 的目标工程名都可以作为 checkout 的工程名。推荐流程：

1. `checkout <工程名>`
2. 执行生成的 EDA 脚本
3. `release <工程名>`
4. 人再打开工程验收

如果要在 CI 里用，可以要求 `checkout` 成功后才执行脚本，并在脚本结束后 `release`。
