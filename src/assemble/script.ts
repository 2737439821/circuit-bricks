// 生成组装脚本：在目标空工程里依次铺模块 CBB 的原理图图页，再从原理图导入 PCB。
// v0 假设目标工程是空的（一块板、一张图页、一块 PCB），不新建、不清空。

import type { BoardPlan } from "./plan.ts";

export function buildAssembleScript(plan: BoardPlan): string {
  const data = JSON.stringify(plan, null, 2);
  return `// 由 CircuitBricks cb assemble 生成：在目标工程里铺模块 CBB，再导入 PCB。
const PLAN = ${data};
const sleep = (ms) => new Promise((resolve) => eda.sys_Timer.setTimeoutTimer('asm-' + Date.now() + '-' + Math.random(), ms, resolve));
const out = {};
const step = async (key, fn) => {
  try { out[key] = { ok: true, value: await fn() }; }
  catch (e) { out[key] = { ok: false, error: String((e && e.message) || e).slice(0, 400) }; }
  return out[key];
};

const personal = await eda.lib_LibrariesList.getPersonalLibraryUuid();
if (!personal) return { ok: false, error: '没有个人库，先登录 EDA' };

async function openProject(projectId) {
  let opened = false;
  for (let i = 0; i < 10 && !opened; i++) {
    opened = await eda.dmt_Project.openProject(projectId);
    if (!opened) await sleep(1500);
  }
  if (!opened) throw new Error('工程打不开：' + projectId);
  await eda.dmt_Project.waitForReady(60000);
}

async function firstSchematic() {
  const list = await eda.dmt_Schematic.getAllSchematicsInfo();
  const schema = list && list[0];
  const page = schema && schema.page && schema.page[0];
  if (!schema || !page) throw new Error('找不到原理图图页');
  return { schema, page };
}

await step('openTarget', async () => {
  await openProject(PLAN.project);
  const s = await firstSchematic();
  const pcbs = await eda.dmt_Pcb.getAllPcbsInfo();
  const pcb = pcbs && pcbs[0];
  if (!pcb) throw new Error('目标工程没有 PCB');
  out.target = { schema: s.schema.uuid, page: s.page.uuid, pcb: pcb.uuid };
  return out.target;
});
if (!out.openTarget.ok) return out;

await step('modules', async () => {
  const placed = [];
  for (const m of PLAN.modules) {
    const found = (await eda.lib_Cbb.search('', personal, undefined, 200, 1)) || [];
    const cbb = found.find((item) => item.name === m.cbb);
    if (!cbb) throw new Error('个人库里找不到 CBB：' + m.cbb + '，先运行 cb sync');
    const opened = await eda.lib_Cbb.openProjectInEditor(cbb.uuid, personal);
    if (!opened) throw new Error('CBB 打不开：' + m.cbb);
    await eda.dmt_Project.waitForReady(60000);
    const cbbSchema = await firstSchematic();
    const cbbPage = cbbSchema.page.uuid;

    await openProject(PLAN.project);
    const tab = await eda.dmt_EditorControl.openDocument(out.target.page);
    if (!tab) throw new Error('目标图页打不开');
    await eda.dmt_EditorControl.waitForDocumentReady(tab, 30000);
    await eda.dmt_EditorControl.activateDocument(tab);
    await sleep(800);
    const ok = await eda.sch_PrimitiveComponent.placeCbbSchematicPage({ libraryUuid: personal, cbbUuid: cbb.uuid, uuid: cbbPage }, m.at[0], m.at[1]);
    if (!ok) throw new Error('放置失败：' + m.cbb);
    const saved = await eda.sch_Document.save();
    if (!saved) throw new Error('原理图保存失败：' + m.cbb);
    placed.push({ cbb: m.cbb, at: m.at, placed: true });
  }
  return placed;
});
if (!out.modules.ok) return out;

await step('importPcb', async () => {
  await openProject(PLAN.project);
  const pcbTab = await eda.dmt_EditorControl.openDocument(out.target.pcb);
  if (!pcbTab) throw new Error('目标 PCB 打不开');
  await eda.dmt_EditorControl.waitForDocumentReady(pcbTab, 30000);
  await eda.dmt_EditorControl.activateDocument(pcbTab);
  await sleep(1200);
  const imported = await eda.pcb_Document.importChanges(out.target.schema, true);
  await sleep(2500);
  const comps = await eda.pcb_PrimitiveComponent.getAll();
  const lines = await eda.pcb_PrimitiveLine.getAll();
  const saved = await eda.pcb_Document.save();
  return {
    imported,
    saved,
    components: (comps || []).map((c) => ({ designator: c.getState_Designator(), x: c.getState_X(), y: c.getState_Y() })),
    lines: (lines || []).length,
  };
});

return out;
`;
}
