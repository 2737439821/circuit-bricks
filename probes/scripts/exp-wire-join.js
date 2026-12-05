// 探测 2 实验 A：相接的导线组是否连通。
// 在当前图页的空白处临时放一个电阻、四段导线和两个电源符号，读回每段的网络名，结束时清理。
// 用法（projectId 必填；x、y 是空白处左下角，默认 60,150，占用约 160 x 60）：
//   lceda-pro invoke --session <id> --code-file probes/scripts/exp-wire-join.js \
//     --args '{"projectId":"<工程编号>","schematicName":"Schematic1","pageName":"P1"}'
// 预期：四段导线各自的网络名不同，说明端点重合的导线组不会合并。
const A = __CLI__.args || {};
if (!A.projectId || !A.schematicName || !A.pageName) throw new Error('缺少 --args，需要传入 {"projectId":"...","schematicName":"...","pageName":"..."}');
const ID = { projectId: A.projectId, schematicName: A.schematicName, pageName: A.pageName };
const X0 = Number(A.x || 60);
const Y0 = Number(A.y || 150);
const out = { origin: [X0, Y0] };
const sleep = (ms) => new Promise((resolve) => eda.sys_Timer.setTimeoutTimer(`exp-a-${Date.now()}-${Math.random()}`, ms, resolve));
function must(r, what) {
  if (!r || !r.ok) throw new Error(`${what} 失败：${JSON.stringify(r).slice(0, 300)}`);
  return r.value;
}
const created = { wires: [], flags: [], comps: [] };
const region = { minX: X0 - 40, minY: Y0 - 90, maxX: X0 + 200, maxY: Y0 + 90 };
async function netsOf() {
  await eda.sch_Document.waitForAllDocsConsistent({ projectId: ID.projectId, timeoutMs: 30000 });
  await sleep(1500);
  const r = await eda.sch_Document.getElementsInRegion({ ...ID, region });
  // 返回值有时是数组，有时是带 value 的对象，两种都兼容
  const list = Array.isArray(r) ? r : (r && (r.elements || r.value)) || [];
  return list.filter((e) => e.type === 'Wire').map((e) => ({ net: e.net, line: e.line }));
}
try {
  // 画布接口（sch_PrimitiveWire.create）要求图页已打开并激活，否则会一直等待直到调用超时
  if (!A.pageUuid) {
    const pages = await eda.dmt_Schematic.getAllSchematicPagesInfo(ID.projectId);
    const page = (Array.isArray(pages) ? pages : []).find((p) => p.name === A.pageName);
    if (!page) throw new Error(`找不到图页 ${A.pageName}`);
    A.pageUuid = page.uuid;
  }
  const tabId = await eda.dmt_EditorControl.openDocument(A.pageUuid);
  await eda.dmt_EditorControl.activateDocument(tabId);
  await eda.sch_Document.waitForAllDocsConsistent({ projectId: ID.projectId, timeoutMs: 30000 });
  const lib = await eda.lib_LibrariesList.getSystemLibraryUuid();
  const comp = must(await eda.sch_SourcePrimitiveComponent.add({ ...ID, libraryUuid: lib, name: '0603WAF5101T5E', x: X0, y: Y0, designator: 'EXP_R99' }), '放置电阻');
  created.comps.push(comp.primitiveId);
  await sleep(1200);
  // 器件右脚 (X0+20, Y0) 向右接 a、b 两段，c 向上接电源符号 TX1，d 从 a、b 的接点向上接电源符号 TX2
  for (const pts of [[[X0 + 20, Y0], [X0 + 60, Y0]], [[X0 + 60, Y0], [X0 + 100, Y0]], [[X0 + 100, Y0], [X0 + 100, Y0 + 30]], [[X0 + 60, Y0], [X0 + 60, Y0 + 30]]]) {
    created.wires.push(must(await eda.sch_SourcePrimitiveWire.add({ ...ID, line: pts }), '创建导线').primitiveId);
  }
  for (const [net, x, y] of [['EXP_TX1', X0 + 100, Y0 + 30], ['EXP_TX2', X0 + 60, Y0 + 30]]) {
    created.flags.push(must(await eda.sch_SourcePrimitiveComponent.addNetFlag({ ...ID, type: 'Power', net, x, y }), '放置电源符号').primitiveId);
  }
  out.sourceAdd = await netsOf();
  // 删掉后用画布接口按同样的几何重画，对比
  for (const id of created.wires) must(await eda.sch_SourcePrimitiveWire.remove({ ...ID, primitiveId: id }), '删除导线');
  created.wires = [];
  await sleep(1200);
  for (const line of [[X0 + 20, Y0, X0 + 60, Y0], [X0 + 60, Y0, X0 + 100, Y0], [X0 + 100, Y0, X0 + 100, Y0 + 30], [X0 + 60, Y0, X0 + 60, Y0 + 30]]) {
    created.wires.push((await eda.sch_PrimitiveWire.create(line)).getState_PrimitiveId());
  }
  await sleep(1200);
  out.canvasCreate = await netsOf();
  out.mergedGroups = new Set(created.wires).size;
} catch (e) {
  out.error = String(e && e.message ? e.message : e).slice(0, 300);
}
// 清理：导线删除后，落在导线上的电源符号要单独删
for (const id of created.wires) { try { await eda.sch_SourcePrimitiveWire.remove({ ...ID, primitiveId: id }); } catch (e) { out.cleanupError = String(e && e.message ? e.message : e).slice(0, 200); } }
await sleep(800);
for (const id of created.flags) { try { await eda.sch_SourcePrimitiveComponent.removeNetFlag({ ...ID, primitiveId: id }); } catch (e) { out.cleanupError = String(e && e.message ? e.message : e).slice(0, 200); } }
for (const id of created.comps) { try { await eda.sch_SourcePrimitiveComponent.remove({ ...ID, primitiveId: id, withWires: false }); } catch (e) { out.cleanupError = String(e && e.message ? e.message : e).slice(0, 200); } }
await sleep(1500);
out.leftover = await netsOf();
return out;
