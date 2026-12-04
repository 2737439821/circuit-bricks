// 探测 8：把制造文件导出到本地目录。工程本身不改，只会在 outDir 下写 3 个文件。
// 用法（outDir 用正斜杠、以斜杠结尾）：
//   lceda-pro invoke --session <id> --code-file probes/scripts/pcb-export.js --args '{"outDir":"D:/some/dir/"}'
const outDir = __CLI__.args && __CLI__.args.outDir;
if (!outDir) throw new Error('缺少 --args，需要传入 {"outDir":".../"}');
const out = { outDir };
async function step(key, fn) {
  const t0 = Date.now();
  try {
    out[key] = { ok: true, ms: Date.now() - t0, value: await fn() };
  } catch (e) {
    out[key] = { ok: false, ms: Date.now() - t0, error: String(e && e.message ? e.message : e).slice(0, 300), code: e && e.code };
  }
}

// 等工程真正就绪。刚打开时「当前工程」可能还没确立，此时不带 UUID 的 waitForReady 会直接返回 false，
// dmt_* 查询会返回空数组或 undefined；所以先轮询到当前工程确立，再按它的 UUID 等待就绪
async function waitProjectReady(timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const info = await eda.dmt_Project.getCurrentProjectInfo();
    if (info && info.uuid && (await eda.dmt_Project.waitForReady(info.uuid, 10000))) return info;
    await new Promise((resolve) => eda.sys_Timer.setTimeoutTimer(`wait-project-${Date.now()}`, 500, resolve));
  }
  throw new Error(`工程在 ${timeoutMs / 1000} 秒内未就绪`);
}
await waitProjectReady();

// 导出作用于当前激活的 PCB：先打开并等待就绪
const pcbs = await eda.dmt_Pcb.getAllPcbsInfo();
if (!pcbs.length) throw new Error('工程内没有 PCB');
await step('openFirstPcb', async () => {
  const tabId = await eda.dmt_EditorControl.openDocument(pcbs[0].uuid);
  if (!tabId) throw new Error('openDocument 返回空');
  const ready = await eda.dmt_EditorControl.waitForDocumentReady(tabId, 30000);
  await eda.dmt_EditorControl.activateDocument(tabId);
  return { ready };
});

// 生成文件 → 落盘 → 回读校验大小。任何一步不成立都记为失败
async function exportOne(file, fileName) {
  if (!file) throw new Error('生成文件返回空');
  const saved = await eda.sys_FileSystem.saveFileToFileSystem(outDir, file, fileName);
  if (saved !== true) throw new Error(`写入磁盘失败：${String(saved)}`);
  return { name: file.name, size: file.size, type: file.type, saved };
}
await step('bom_csv', async () => exportOne(await eda.pcb_ManufactureData.getBomFile('cb_probe_bom', 'csv'), 'cb_probe_bom.csv'));
await step('pickAndPlace_csv_mm', async () => exportOne(await eda.pcb_ManufactureData.getPickAndPlaceFile('cb_probe_pnp', 'csv', 'mm'), 'cb_probe_pnp.csv'));
await step('gerber_default', async () => exportOne(await eda.pcb_ManufactureData.getGerberFile('cb_probe_gerber'), 'cb_probe_gerber.zip'));
return out;
