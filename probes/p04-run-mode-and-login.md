# 探测 4：运行模式与登录状态

对应清单第 4 项的前半：「运行模式」和「个人账号下能不能导出模块」的前置条件。2026-12-04 完成模式部分，磁盘形态和导出部分未测。

## 结论

1. **`open --path` 打开本地工程时，CLI 会把正在运行的应用切到半离线模式。** 这个切换是全局的，但不持久化：服务重启后又回到原来的在线模式。用户的设置没有被改动。
2. **探测时 EDA 未登录。** 没有个人库，系统库里搜不到复用模块。探测 3、5、6 需要先在 EDA 界面登录。
3. **未登录时系统库的器件搜索可用。** 这给了一个不依赖登录就能放器件做测试的前提。

## 运行模式对照

同一个服务进程内依次执行，每一步都用 `lceda-pro mode query` 和会话内的 `sys_Environment.isOnlineMode()` / `isHalfOfflineMode()` 读取：

| 场景 | 模式 |
|---|---|
| 全新启动的服务，什么都不打开 | `ONLINE` |
| 空编辑器会话（`open --headless`） | `ONLINE` |
| 本地工程会话（`open --path <x>.eprj2 --headless`） | `HALF_OFFLINE` |
| 关闭会话、`stop`、再启动一个全新服务 | `ONLINE` |

半离线模式下两个变化：

- `sys_FileSystem.getProjectsPaths()` 可用，返回 `%USERPROFILE%\Documents\LCEDA-Pro\projects` 和同目录下的 `example-projects`。在线模式下它直接报错「非半、全离线客户端环境无法调用本接口！」。
- `sys_FileSystem.getLibrariesPaths()` 仍然报错「非全离线客户端环境无法调用本接口！」，它只在全离线模式可用。

## 对技术路线的影响

`dmt_Project.createProject` 的最后一个参数是文件格式，文档写明：默认 `EPRJ3`，「仅在客户端半离线 / 全离线模式生效，在线环境将忽略该参数」。

由此可以推断：在用 `open --path` 打开的本地工程会话里调用 `createProject`，文件格式参数会生效，新工程会以 `.eprj3` 文本文件夹的形式落在 `projects` 目录下。**这一点还没有实测**，登录后第一批要验证的就是它。

`lceda-pro open --help` 还写明 `.eprj3` 文件夹工程与编辑器保持双向同步：磁盘上的改动自动重新加载，编辑器保存自动落盘。同样未实测。

## 登录状态

在空编辑器会话和本地工程会话里各读了一次，结果一致：

| 调用 | 返回 | 含义 |
|---|---|---|
| `sys_Environment.getUserInfo()` | `{}`，没有任何字段 | 未登录 |
| `lib_LibrariesList.getPersonalLibraryUuid()` | `undefined` | 没有个人库 |
| `lib_LibrariesList.getAllLibrariesList()` | 长度 0 | 没有可见的库 |
| `dmt_Workspace.getAllWorkspacesInfo()` | 1 个工作区，UUID 只有 8 位 | 不是云端工作区 |
| `lib_Device.search('0402', …)` | 5 条，带供应商编号 | 系统库可用 |
| `lib_Cbb.search('')` | 0 条，指定系统库也是 0 条 | 搜不到复用模块 |

立项调研时记录「系统库里有现成的复用模块，可以 `copy` 过来研究」。在未登录状态下搜不到，登录后要复查。

## 未测

- 模块工程在半离线模式下的磁盘形态：是不是 `.eprj3` 文本。
- `sys_FileManager.getCbbFileByCbbUuid` 在个人账号下能否导出。文档写明需要「团队模块 > 下载模块」权限，没有权限会直接抛错。
- 在线模式下 `mode switch` 能否切到半离线。帮助文本写的是在线模式既不能作为切换目标、也不能在处于在线模式时切换。
