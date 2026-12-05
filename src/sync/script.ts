// 生成 EDA invoke 脚本：把同步计划重放进一个新的云端 CBB。
// v0 每次新建 CBB；更新已有 CBB 后面再做。

import type { SyncPlan } from "./plan.ts";

export function buildSyncScript(plan: SyncPlan): string {
  const data = JSON.stringify(plan, null, 2);
  return `// 由 CircuitBricks cb sync 生成：把模块包重放进云端 CBB。
const PLAN = ${data};
const sleep = (ms) => new Promise((resolve) => eda.sys_Timer.setTimeoutTimer('sync-' + Date.now() + '-' + Math.random(), ms, resolve));
const out = {};
const step = async (key, fn) => {
  try { out[key] = { ok: true, value: await fn() }; }
  catch (e) { out[key] = { ok: false, error: String((e && e.message) || e).slice(0, 400) }; }
  return out[key];
};

const personal = await eda.lib_LibrariesList.getPersonalLibraryUuid();
const system = await eda.lib_LibrariesList.getSystemLibraryUuid();
if (!personal) return { ok: false, error: '没有个人库，先登录 EDA' };
const cbbName = PLAN.cbbName;
let replaced = 0;
const existing = (await eda.lib_Cbb.search('', personal, undefined, 200, 1)) || [];
for (const item of existing) {
  if (item.name === cbbName) {
    await eda.lib_Cbb.delete(item.uuid, personal);
    replaced++;
  }
}
const cbbUuid = await eda.lib_Cbb.create(personal, cbbName, [], 'CircuitBricks module ' + PLAN.name + ' v' + PLAN.version);
if (!cbbUuid) return { ok: false, error: '创建 CBB 返回空' };
out.cbb = { name: cbbName, uuid: cbbUuid, replaced };
const opened = await eda.lib_Cbb.openProjectInEditor(cbbUuid, personal);
if (!opened) return out;
await eda.dmt_Project.waitForReady(60000);

async function identity() {
  for (let i = 0; i < 20; i++) {
    const list = await eda.dmt_Schematic.getAllSchematicsInfo();
    const schema = list && list[0];
    const page = schema && schema.page && schema.page[0];
    if (schema && page) {
      const info = await eda.dmt_Project.getCurrentProjectInfo();
      return { projectId: info.uuid, schematicName: schema.name, pageName: page.name, pageUuid: page.uuid, schUuid: schema.uuid };
    }
    await sleep(500);
  }
  throw new Error('拿不到原理图图页');
}
const id = await identity();
out.identity = { projectId: id.projectId, pageUuid: id.pageUuid };

await step('components', async () => {
  const errors = [];
  for (const c of PLAN.components) {
    const res = await eda.sch_SourcePrimitiveComponent.add({
      ...id,
      libraryUuid: system,
      name: c.deviceName,
      x: c.schX + PLAN.offset,
      y: c.schY + PLAN.offset,
      designator: c.designator,
      rotation: c.schRotation,
      mirror: c.schMirror,
    });
    if (!res.ok) errors.push(c.designator + ': ' + res.error.code + ' ' + res.error.message);
  }
  if (errors.length) throw new Error(errors.slice(0, 4).join(' | '));
  return PLAN.components.length;
});

const pinMap = new Map();
await step('pins', async () => {
  for (const c of PLAN.components) {
    const res = await eda.sch_SourcePrimitiveComponent.get({ ...id, designator: c.designator });
    if (!res.ok) throw new Error(c.designator + ': ' + res.error.code + ' ' + res.error.message);
    for (const pin of res.value.pins || []) {
      pinMap.set(c.designator + '.' + pin.pinNumber, { x: pin.x, y: pin.y });
    }
  }
  return pinMap.size;
});

await step('wires', async () => {
  const byNet = new Map();
  for (const p of PLAN.pads) {
    if (!p.net) continue;
    const pos = pinMap.get(p.designator + '.' + p.pad);
    if (!pos) continue;
    if (!byNet.has(p.net)) byNet.set(p.net, []);
    byNet.get(p.net).push(pos);
  }
  let count = 0;
  const errors = [];
  for (const [net, pins] of byNet) {
    if (pins.length < 2) continue;
    const sorted = [...pins].sort((a, b) => a.x - b.x || a.y - b.y);
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i];
      const b = sorted[i + 1];
      if (a.x !== b.x) {
        const res = await eda.sch_SourcePrimitiveWire.add({ ...id, line: [[a.x, a.y], [b.x, a.y]], net });
        if (res.ok) count++;
        else errors.push(net + ': ' + res.error.code + ' ' + res.error.message);
      }
      if (a.y !== b.y) {
        const res = await eda.sch_SourcePrimitiveWire.add({ ...id, line: [[b.x, a.y], [b.x, b.y]], net });
        if (res.ok) count++;
        else errors.push(net + ': ' + res.error.code + ' ' + res.error.message);
      }
    }
  }
  if (errors.length) throw new Error(errors.slice(0, 4).join(' | '));
  return count;
});

await step('flags', async () => {
  const portNets = new Set(PLAN.ports.map((p) => p.net));
  const seen = new Set();
  for (const p of PLAN.pads) {
    if (!p.net || !portNets.has(p.net) || seen.has(p.net)) continue;
    const pos = pinMap.get(p.designator + '.' + p.pad);
    if (!pos) continue;
    seen.add(p.net);
    const type = p.net === 'GND' ? ESCH_SourcePrimitiveComponentNetFlagType.GROUND : ESCH_SourcePrimitiveComponentNetFlagType.POWER;
    const res = await eda.sch_SourcePrimitiveComponent.addNetFlag({ ...id, type, net: p.net, x: pos.x, y: pos.y });
    if (!res.ok) throw new Error(p.net + ': ' + res.error.code + ' ' + res.error.message);
  }
  return seen.size;
});

await step('saveSch', async () => {
  const tab = await eda.dmt_EditorControl.openDocument(id.pageUuid);
  if (!tab) throw new Error('原理图图页打不开');
  await eda.dmt_EditorControl.waitForDocumentReady(tab, 30000);
  await eda.dmt_EditorControl.activateDocument(tab);
  const saved = await eda.sch_Document.save();
  if (!saved) throw new Error('原理图保存返回 false');
  return saved;
});

const pcb = (await eda.dmt_Pcb.getAllPcbsInfo())[0];
await step('importPcb', async () => {
  const tab = await eda.dmt_EditorControl.openDocument(pcb.uuid);
  if (!tab) throw new Error('PCB 打不开');
  await eda.dmt_EditorControl.waitForDocumentReady(tab, 30000);
  await eda.dmt_EditorControl.activateDocument(tab);
  await sleep(1200);
  const ok = await eda.pcb_Document.importChanges(id.schUuid, true);
  if (!ok) throw new Error('importChanges 返回 false');
  await sleep(2000);
  return ok;
});

await step('layout', async () => {
  const byDesignator = new Map(PLAN.components.map((c) => [c.designator, c]));
  for (const c of await eda.pcb_PrimitiveComponent.getAll()) {
    const target = byDesignator.get(c.getState_Designator());
    if (!target) continue;
    await eda.pcb_PrimitiveComponent.modify(c, { x: target.pcbX, y: target.pcbY, rotation: target.pcbAngle });
  }
  const polygon = eda.pcb_MathPolygon.createPolygon(PLAN.outline.path);
  await eda.pcb_PrimitivePolyline.create('', PLAN.outline.layer, polygon, PLAN.outline.width, false);
  let poured = 0;
  const pourObjects = [];
  for (const p of PLAN.pours) {
    const pourPolygon = eda.pcb_MathPolygon.createPolygon(p.path);
    const pour = await eda.pcb_PrimitivePour.create(p.net, p.layer, pourPolygon, 'solid', false, p.name, 5, 10, false);
    if (pour) pourObjects.push(pour);
  }
  for (const t of PLAN.tracks) {
    await eda.pcb_PrimitiveLine.create(t.net, t.layer, t.start[0], t.start[1], t.end[0], t.end[1], t.width, false);
  }
  for (const v of PLAN.vias) {
    await eda.pcb_PrimitiveVia.create(v.net, v.x, v.y, v.holeDiameter, v.viaDiameter, EPCB_PrimitiveViaType.VIA);
  }
  // 走线放完后再重建覆铜，铺铜才会按最终铜皮留间距
  for (const pour of pourObjects) {
    if (typeof pour.rebuildCopperRegion === 'function') {
      await pour.rebuildCopperRegion();
      poured++;
    }
  }
  await sleep(1500);
  return { components: PLAN.components.length, tracks: PLAN.tracks.length, vias: PLAN.vias.length, pours: poured };
});

await step('savePcb', async () => {
  const ok = await eda.pcb_Document.save();
  if (!ok) throw new Error('PCB 保存返回 false');
  return ok;
});

await step('readback', async () => {
  const comps = await eda.pcb_PrimitiveComponent.getAll();
  const lines = await eda.pcb_PrimitiveLine.getAll();
  const polylines = await eda.pcb_PrimitivePolyline.getAll();
  const pours = await eda.pcb_PrimitivePour.getAll();
  const drc = await eda.pcb_Drc.checkDetailed();
  return {
    components: (comps || []).map((c) => ({ designator: c.getState_Designator(), x: c.getState_X(), y: c.getState_Y() })),
    lines: (lines || []).length,
    polylines: (polylines || []).length,
    pours: (pours || []).length,
    drc: { state: drc.state, total: drc.totalCount },
  };
});

return out;
`;
}
