// 探测 7：PCB 侧的读取能力。只读，不写入任何数据。
// 用法：在已打开含 PCB 的工程会话里执行
//   lceda-pro invoke --session <id> --code-file probes/scripts/pcb-read.js
const out = {};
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
const pcbs = await eda.dmt_Pcb.getAllPcbsInfo();
out.tree = { pcbCount: pcbs.length, pcbNames: pcbs.map((p) => p.name) };
if (!pcbs.length) {
  out.note = '工程内没有 PCB，后续步骤跳过';
  return out;
}

await step('openFirstPcb', async () => {
  const tabId = await eda.dmt_EditorControl.openDocument(pcbs[0].uuid);
  if (!tabId) throw new Error('openDocument 返回空');
  const ready = await eda.dmt_EditorControl.waitForDocumentReady(tabId, 30000);
  await eda.dmt_EditorControl.activateDocument(tabId);
  return { pcbName: pcbs[0].name, ready };
});
if (!(out.openFirstPcb && out.openFirstPcb.ok)) return out;

await step('nets', async () => {
  const nets = await eda.pcb_Net.getAllNets();
  return { count: nets.length, entryKeys: nets[0] ? Object.keys(nets[0]) : [], first5: nets.slice(0, 5).map((n) => n.net) };
});
await step('netlist_JLCEDA', async () => {
  const text = await eda.pcb_Net.getNetlist(ESYS_NetlistType.JLCEDA_PRO);
  const p = JSON.parse(text);
  return { chars: text.length, topKeys: Object.keys(p), componentCount: Object.keys(p.components || {}).length };
});

// 器件对象的读取器与坐标范围（数据坐标，单位 mil）
const comps = await eda.pcb_PrimitiveComponent.getAll();
const xs = comps.map((c) => c.getState_X());
const ys = comps.map((c) => c.getState_Y());
await step('components', async () => {
  const c = comps[0];
  const names = Object.getOwnPropertyNames(Object.getPrototypeOf(c)).filter((n) => n.startsWith('getState_')).sort();
  const sample = {};
  for (const n of names) {
    try {
      const v = await c[n]();
      sample[n] = v && typeof v === 'object' ? '<object>' : typeof v === 'string' ? v.slice(0, 60) : v;
    } catch (e) {
      sample[n] = '<error>';
    }
  }
  return { count: comps.length, getterCount: names.length, sample, extent: { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) } };
});

// 按条件分页查询。bbox 的 top 是数值较大的 Y、bottom 是较小的 Y，传反会报 min > max
const margin = 3000;
const bbox = { left: Math.min(...xs) - margin, right: Math.max(...xs) + margin, top: Math.max(...ys) + margin, bottom: Math.min(...ys) - margin };
const countByType = (items) => {
  const byType = {};
  for (const it of items) byType[it.type] = (byType[it.type] || 0) + 1;
  return byType;
};
await step('findPrimitives_bbox', async () => {
  const r = await eda.pcb_Primitive.findPrimitives({ bbox, limit: 1000 });
  return { total: r.total, hasMore: r.hasMore, itemCount: (r.items || []).length, byType: countByType(r.items || []), first: r.items && r.items[0] ? JSON.parse(JSON.stringify(r.items[0])) : null };
});
await step('findPrimitives_locked', async () => {
  const r = await eda.pcb_Primitive.findPrimitives({ locked: true, limit: 10 });
  return { total: r.total, byType: countByType(r.items || []) };
});
await step('findPrimitives_net', async () => {
  // 优先查 GND，没有就退到第一个网络
  const names = await eda.pcb_Net.getAllNetsName();
  const netName = names.includes('GND') ? 'GND' : names[0];
  const r = await eda.pcb_Primitive.findPrimitives({ net: netName, limit: 1000 });
  return { net: netName, total: r.total, byType: countByType(r.items || []) };
});
// 画布框选式接口，在无头模式下只要区域内有图元就报错，这里保留结果作为对照
await step('getPrimitivesInRegion', async () => {
  const c = comps[0];
  const x = c.getState_X();
  const y = c.getState_Y();
  const r = await eda.pcb_Document.getPrimitivesInRegion(x - 200, x + 200, y + 200, y - 200, false);
  return { total: r.length };
});
await step('getPrimitiveAtPoint', async () => {
  const r = await eda.pcb_Document.getPrimitiveAtPoint(comps[0].getState_X(), comps[0].getState_Y());
  return { primitiveType: r && typeof r.getState_PrimitiveType === 'function' ? r.getState_PrimitiveType() : null };
});
await step('canvasOrigin', async () => eda.pcb_Document.getCanvasOrigin());

// DRC 三种返回：分组树、布尔门禁、展平明细
await step('drc_verbose', async () => {
  const d = await eda.pcb_Drc.check(true, false, true);
  if (!Array.isArray(d)) return { notArray: typeof d };
  return { categoryCount: d.length, categories: d.map((g) => ({ entryKeys: Object.keys(g), name: g.name, title: g.title, count: g.count })) };
});
await step('drc_bool', async () => eda.pcb_Drc.check(true, false, false));
await step('drc_detailed', async () => {
  const r = await eda.pcb_Drc.checkDetailed();
  return { state: r.state, totalCount: r.totalCount, failedItems: r.failedItems, entryKeys: Object.keys(r), groups: r.groups, violationEntryKeys: r.violations && r.violations[0] ? Object.keys(r.violations[0]) : [], firstViolation: r.violations && r.violations[0] ? JSON.parse(JSON.stringify(r.violations[0])) : null };
});

// 当前 PCB 的记录流
await step('documentSource', async () => {
  const text = await eda.sys_FileManager.getDocumentSource();
  const lines = text.split('\n');
  const recordTypes = {};
  for (const line of lines) {
    const m = line.match(/^\{"type":"([A-Z_]+)"/);
    if (m) recordTypes[m[1]] = (recordTypes[m[1]] || 0) + 1;
  }
  const firstOf = (type) => (lines.find((l) => l.startsWith(`{"type":"${type}"`)) || '').slice(0, 260);
  return { chars: text.length, lineCount: lines.length, recordTypes, sampleComponent: firstOf('COMPONENT'), sampleLine: firstOf('LINE') };
});
return out;
