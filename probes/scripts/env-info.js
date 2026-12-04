// 探测 1 / 4 / 9：运行环境、运行模式、登录状态。只读，不写入任何数据。
// 用法：lceda-pro invoke --session <id> --code-file probes/scripts/env-info.js
// 名称类信息（用户名、工作区名、库 UUID）只回报有无与长度，不回报内容，便于把结果写进公开仓库。
const out = {};
async function step(key, fn) {
  const t0 = Date.now();
  try {
    out[key] = { ok: true, ms: Date.now() - t0, value: await fn() };
  } catch (e) {
    out[key] = { ok: false, ms: Date.now() - t0, error: String(e && e.message ? e.message : e).slice(0, 300), code: e && e.code };
  }
}
// undefined 在 JSON 里会被丢弃，统一转成字符串
const has = (v) => (v === undefined ? '<undefined>' : v === null ? '<null>' : v === '' ? '<empty string>' : { present: true, length: String(v).length });
// 会话刚建立约 2 秒内库列表还在初始化，搜索类接口会抛 DOCUMENT_NOT_READY，等 1.5 秒后重试
const retry = async (fn, times = 3) => {
  let last;
  for (let i = 0; i < times; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      if (e && e.code === 'DOCUMENT_NOT_READY' && i < times - 1) {
        await new Promise((resolve) => eda.sys_Timer.setTimeoutTimer(`env-info-retry-${Date.now()}-${i}`, 1500, resolve));
        continue;
      }
      throw e;
    }
  }
  throw last;
};

const env = eda.sys_Environment;
await step('isClient', () => env.isClient());
await step('isJLCEDAProEdition', () => env.isJLCEDAProEdition());
await step('isOnlineMode', () => env.isOnlineMode());
await step('isHalfOfflineMode', () => env.isHalfOfflineMode());
await step('isOfflineMode', () => env.isOfflineMode());
await step('editorVersion', () => env.getEditorCurrentVersion());
await step('editorCompiled', () => env.getEditorCompliedDate());
await step('userInfo', async () => {
  const u = await env.getUserInfo();
  return { hasObject: !!u, fieldNames: u && typeof u === 'object' ? Object.keys(u) : [] };
});
await step('edaPath', () => eda.sys_FileSystem.getEdaPath());
// 这两个接口只在半离线 / 全离线客户端可用，在线模式会直接报错，报错文本本身就是结论
await step('projectsPaths', () => eda.sys_FileSystem.getProjectsPaths());
await step('librariesPaths', () => eda.sys_FileSystem.getLibrariesPaths());

const libs = eda.lib_LibrariesList;
await step('librariesReadyState', () => libs.getLibrariesReadyState());
await step('systemLibraryUuid', async () => has(await libs.getSystemLibraryUuid()));
await step('personalLibraryUuid', async () => has(await libs.getPersonalLibraryUuid()));
await step('allLibraries', async () => {
  const list = await libs.getAllLibrariesList();
  return { count: Array.isArray(list) ? list.length : '<not array>' };
});
await step('workspaces', async () => {
  const list = await eda.dmt_Workspace.getAllWorkspacesInfo();
  return { count: Array.isArray(list) ? list.length : '<not array>', items: (Array.isArray(list) ? list : []).map((w) => ({ itemType: w.itemType, uuidLength: w.uuid ? String(w.uuid).length : 0 })) };
});
await step('allProjects', async () => {
  const list = await eda.dmt_Project.getAllProjectsUuid();
  return { count: Array.isArray(list) ? list.length : '<not array>' };
});
// 系统库在未登录时是否可用：器件搜索与复用模块搜索各查一次，互为对照
await step('deviceSearch_0402', async () => {
  const r = await retry(() => eda.lib_Device.search('0402', undefined, undefined, undefined, 5, 1));
  return { count: r.length, firstSupplierIds: r.slice(0, 3).map((d) => d.supplierId) };
});
await step('cbbSearch_systemLibrary', async () => {
  const systemUuid = await libs.getSystemLibraryUuid();
  const r = await retry(() => eda.lib_Cbb.search('', systemUuid, undefined, 20, 1));
  return { count: r.length };
});
await step('cbbSearch_allLibraries', async () => {
  const r = await retry(() => eda.lib_Cbb.search('', undefined, undefined, 20, 1));
  return { count: r.length };
});
return out;
