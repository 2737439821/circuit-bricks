// 探测 2 实验 B：用 sch_SourcePrimitiveComponent.update 移动器件，会不会丢器件绑定。
// 在当前图页的空白处临时放一个 10k 电阻，移动前后各跑一次原理图 DRC，结束时清理。
// 用法（projectId 必填；x、y 是空白处中心，默认 260,150）：
//   lceda-pro invoke --session <id> --code-file probes/scripts/exp-update-binding.js \
//     --args '{"projectId":"<工程编号>","schematicName":"Schematic1","pageName":"P1"}'
// 预期：移动前该器件没有违规，移动后出现 MISSDEVICE 和 MISSFOOTPRINT。
const A = __CLI__.args || {};
if (!A.projectId || !A.schematicName || !A.pageName) throw new Error('缺少 --args，需要传入 {"projectId":"...","schematicName":"...","pageName":"..."}');
const ID = { projectId: A.projectId, schematicName: A.schematicName, pageName: A.pageName };
const X0 = Number(A.x || 260);
const Y0 = Number(A.y || 150);
const DES = 'EXP_R98';
const out = { origin: [X0, Y0] };
const sleep = (ms) => new Promise((resolve) => eda.sys_Timer.setTimeoutTimer(`exp-b-${Date.now()}-${Math.random()}`, ms, resolve));
function must(r, what) {
  if (!r || !r.ok) throw new Error(`${what} 失败：${JSON.stringify(r).slice(0, 300)}`);
  return r.value;
}
// DRC 依赖画布计算：先打开并激活图页，等画布一致
async function drcFor(des) {
  const tabId = await eda.dmt_EditorControl.openDocument(DES_PAGE);
  if (tabId) await eda.dmt_EditorControl.activateDocument(tabId);
  await eda.sch_Document.waitForAllDocsConsistent({ projectId: ID.projectId, timeoutMs: 30000 });
  await sleep(1200);
  const d = await eda.sch_Drc.check(true, false, true);
  return (Array.isArray(d) ? d : []).filter((x) => (x.primitives || []).some((p) => p.name === des)).map((x) => `${x.type}:${x.rule}`);
}
let DES_PAGE = A.pageUuid || '';
let compId = null;
const props = async () => {
  const p = (await eda.sch_SourcePrimitiveComponent.get({ ...ID, primitiveId: compId })).value.properties;
  return { Device: p.Device, Symbol: p.Symbol, Footprint: p.Footprint };
};
try {
  if (!DES_PAGE) {
    // 按名称找到图页编号
    const pages = await eda.dmt_Schematic.getAllSchematicPagesInfo(ID.projectId);
    const page = (Array.isArray(pages) ? pages : []).find((p) => p.name === A.pageName);
    if (!page) throw new Error(`找不到图页 ${A.pageName}`);
    DES_PAGE = page.uuid;
  }
  const lib = await eda.lib_LibrariesList.getSystemLibraryUuid();
  const comp = must(await eda.sch_SourcePrimitiveComponent.add({ ...ID, libraryUuid: lib, name: '0603WAF1002T5E', x: X0, y: Y0, designator: DES }), '放置电阻');
  compId = comp.primitiveId;
  await sleep(1500);
  out.propsBefore = await props();
  out.drcBeforeMove = await drcFor(DES);
  must(await eda.sch_SourcePrimitiveComponent.update({ ...ID, primitiveId: compId, x: X0 + 10, y: Y0 }), '移动器件');
  await sleep(1500);
  out.propsAfter = await props();
  out.drcAfterMove = await drcFor(DES);
} catch (e) {
  out.error = String(e && e.message ? e.message : e).slice(0, 300);
}
if (compId) {
  try { await eda.sch_SourcePrimitiveComponent.remove({ ...ID, primitiveId: compId, withWires: false }); } catch (e) { out.cleanupError = String(e && e.message ? e.message : e).slice(0, 200); }
}
await sleep(1500);
return out;
