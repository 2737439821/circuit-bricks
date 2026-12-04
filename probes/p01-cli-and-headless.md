# 探测 1、9：CLI 环境与无头模式

对应清单第 1 项（`doctor`、`--help`、版本）和第 9 项（`open --headless` 能否支撑脚本化测试）。2026-12-04 完成。

## 结论

1. 版本满足要求：`lceda-pro` 报告 `4.1.123`，与目标版本一致。
2. 无头模式可以支撑脚本化测试：会话不可见，接口都能用，本地工程不需要登录就能打开，整套流程约 30 秒。
3. CLI 需要桥接时会自动拉起 EDA 后台服务，用完要手动 `stop`，否则后台一直留着 4 个进程。

## 版本

| 来源 | 值 |
|---|---|
| `lceda-pro --help` 首行 | `JLCEDA Pro 4.1.123.e61f456f` |
| 安装目录的 `version` 文件 | `v41.2.1-jlc-sa-win-x64.6` |
| `lceda-pro.exe` 的 ProductVersion | `4.1.123` |
| 会话内 `sys_Environment.getEditorCurrentVersion()` | `4.1.123`，编译日期 `12/03/2026` |

## 命令清单

| 命令 | 用途 |
|---|---|
| `open [--path] [--headless]` | 打开工程并返回会话 ID；不带 `--path` 时打开一个空编辑器 |
| `session list / close / abort` | 列出、关闭、强杀会话 |
| `stop` | 平滑停止后台服务 |
| `doctor` | 探测桥接端点并报告身份 |
| `mode query / switch` | 查询或切换运行模式 |
| `invoke --session --code/--code-file --args --timeout` | 在会话里执行一段 JavaScript |
| `functions --session` | 列出会话里注册的扩展 |
| `doc api / external / format` | 查内置的 API 参考和文件格式参考 |
| `format validate --file` | 校验一份 eprj3 源文本文件 |
| `--search <关键词>` | 模糊查找命令 |

与立项调研时相比，多了 `doc`、`format validate`、`mode`、`stop`，以及 `open` 对 `.eprj3` 文件夹工程的双向同步说明。

## 桥接服务的启动行为

| 命令 | EDA 未运行时的表现 |
|---|---|
| `doctor` | 只探测，不拉起服务。返回 `connected:false` |
| `session list` | 不拉起服务，直接返回 `[]` |
| `mode query`、`open` | 自动拉起后台服务 |

后台服务是 4 个 `lceda-pro.exe` 进程，都没有可见窗口。服务起来后 `doctor` 返回 `connected:true`、`bridgeVersion:"4.1.123.e61f456f"`、`versionMatch:true`。

`lceda-pro stop` 之后进程全部退出。`stop` 前先用 `session list` 确认没有用户自己打开的窗口。

## 无头会话

```bash
lceda-pro open --headless                                   # 空编辑器
lceda-pro open --path "<路径>/probe-quickstart.eprj2" --headless   # 本地工程
```

| 项 | 实测 |
|---|---|
| 返回 | `{"sessionId":"…","renderId":1,"path":"…","headless":true}` |
| 耗时 | 空编辑器 2 到 5 秒；本地工程 0.5 到 1.3 秒 |
| 窗口 | 没有。进程的 `MainWindowHandle` 为 0 |
| `session list` | `origin:"cli"`、`headless:true`、`status:"alive"` |
| 登录 | 不需要。未登录状态下本地工程照常打开 |
| 关闭 | `session close --session <id> --destroy` 返回 `status:"closed"` |

## invoke 的返回与出错形态

- 正常时返回 `{ok, value, logs, durationMs}`。`ok:true` 只表示代码跑完，业务结果要在代码里自己判断，不成立就 `throw`。
- 语法错：`{"ok":false,"error":{"code":"SYNTAX_ERROR",…}}`。
- 运行时抛错：`{"ok":false,"error":{"code":"EXECUTION_ERROR","message":"…"}}`。
- 裸会话里查 `doc external`：`COMMAND_SPACE_NOT_READY`，提示 `_EXTAPI_CLI_COMMAND_SPACE_.help is not available in this render`。`functions --session` 返回 `[]`，说明空编辑器里没有加载任何扩展。

## 写探测脚本时踩的坑

1. **箭头函数里用 `await` 必须加 `async`。** 漏写时 CLI 报的是 `SYNTAX_ERROR: missing ) after argument list`，错误信息不直指病因。
2. **脚本先在本地做一次语法预检。** 把源码当作 async 函数体解析一遍即可，不必送进 EDA 才发现：

   ```bash
   node -e "const fs=require('fs');new Function('return (async function(){'+fs.readFileSync(process.argv[1],'utf8')+'});')" probes/scripts/sch-read.js
   ```

3. **工程刚打开时不要马上查工程树。** 此时「当前工程」可能还没确立，不带 UUID 的 `dmt_Project.waitForReady` 会直接返回 `false`，`dmt_*` 查询返回空数组或 `undefined`。要轮询到 `getCurrentProjectInfo()` 有值，再按它的 UUID 等待就绪。三个依赖工程的脚本里都有这段逻辑。
4. **会话建立后约 2 秒内库列表还在初始化。** 搜索类接口抛 `DOCUMENT_NOT_READY`，等 1.5 秒重试即可。
5. **代码走 `--code-file`，不走 `--code`。** 避开 Windows 约 32KB 的命令行长度限制，也避开 shell 转义。
