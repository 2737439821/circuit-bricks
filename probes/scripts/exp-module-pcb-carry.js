// 探测 3 实验：复用模块铺入图页后，PCB 同步是否带着模块自己的布局和走线。
// 在当前打开的工程里新建一块干净的板，把指定模块的图页铺进去，PCB 执行 importChanges 后原样读回，
// 输出两个器件的相对位置和相对走线，供调用方和模块自己的 PCB 对照。跑完不删新建的板。
// 用法（projectId、cbbUuid、pageUuid、a、b 必填；dx、dy 是模块 PCB 里 b 相对 a 的偏移，可省略）：
//   lceda-pro invoke --session <id> --code-file probes/scripts/exp-module-pcb-carry.js \
//     --args '{"projectId":"<工程编号>","cbbUuid":"<模块工程编号>","pageUuid":"<模块图页编号>","a":"R1","b":"LED1","dx":300,"dy":0}'
// 前提：模块在个人库里，工程已在会话中打开。副作用：工程里会多出一块新板和一份以模块命名的模块副本。
// 预期：relativeImported 等于模块内 b 相对 a 的偏移，走线按同一偏移整体平移。
const A = __CLI__.args || {};
for (const k of ['projectId', 'cbbUuid', 'pageUuid', 'a', 'b']) if (!A[k]) throw new Error(`缺少 --args 里的 ${k}`);
const out = {};
const sleep = (ms) => new Promise((resolve) => eda.sys_Timer.setTimeoutTimer(`exp-cbb-${Date.now()}-${Math.random()}`, ms, resolve));
async function step(key, fn) {
  const t0 = Date.now();
  try { out[key] = { ok: true, ms: Date.now() - t0, value: await fn() }; }
  catch (e) { out[key] = { ok: false, ms: Date.now() - t0, error: String(e && e.message ? e.message : e).slice(0, 300), code: e && e.code }; }
  return out[key];
}
const r1 = (v) => Math.round(v * 1000) / 1000;
async function pcbSnapshot() {
  const comps = [];
  for (const c of await eda.pcb_PrimitiveComponent.getAll()) comps.push({ des: c.getState_Designator(), x: r1(c.getState_X()), y: r1(c.getState_Y()), rot: c.getState_Rotation() });
  const lines = (await eda.pcb_PrimitiveLine.getAll()).map((l) => ({ net: l.getState_Net(), layer: l.getState_Layer(), x1: r1(l.getState_StartX()), y1: r1(l.getState_StartY()), x2: r1(l.getState_EndX()), y2: r1(l.getState_EndY()), w: r1(l.getState_LineWidth()) }));
  return { comps, lines };
}
try {
  const per = await eda.lib_LibrariesList.getPersonalLibraryUuid();
  if (!per) throw new Error('没有个人库：需要先在 EDA 里登录');
  const boardName = await eda.dmt_Board.createBoard();
  await eda.dmt_Project.waitForReady(A.projectId);
  await sleep(1500);
  const info = await eda.dmt_Project.getCurrentProjectInfo();
  if (!info || info.uuid !== A.projectId) throw new Error('当前打开的不是参数指定的工程');
  const board = (info.data || []).find((x) => x.name === boardName);
  if (!board) throw new Error(`新建的板 ${boardName} 没有出现在工程树里`);
  out.board = { name: boardName, schematic: board.schematic.uuid, page: board.schematic.page[0].uuid, schematicName: board.schematic.name, pageName: board.schematic.page[0].name, pcb: board.pcb.uuid };
  // 画布接口要求图页打开并激活
  await step('place', async () => {
    const tab = await eda.dmt_EditorControl.openDocument(out.board.page);
    await eda.dmt_EditorControl.activateDocument(tab);
    await eda.dmt_EditorControl.waitForDocumentReady(tab);
    await sleep(1500);
    const ok = await eda.sch_PrimitiveComponent.placeCbbSchematicPage({ libraryUuid: per, cbbUuid: A.cbbUuid, uuid: A.pageUuid }, 300, 400);
    await sleep(2500);
    await eda.sch_Document.waitForAllDocsConsistent({ projectId: A.projectId, timeoutMs: 30000 });
    return ok;
  });
  await step('saveSchematic', async () => eda.sch_Document.save(A.projectId));
  await sleep(1500);
  await step('import', async () => {
    const tab = await eda.dmt_EditorControl.openDocument(out.board.pcb);
    await eda.dmt_EditorControl.activateDocument(tab);
    await eda.dmt_EditorControl.waitForDocumentReady(tab);
    await sleep(1500);
    return eda.pcb_Document.importChanges(out.board.schematic, true);
  });
  await sleep(3000);
  const snap = await step('pcb', pcbSnapshot);
  if (snap.ok) {
    const ca = snap.value.comps.find((c) => c.des === A.a);
    const cb = snap.value.comps.find((c) => c.des === A.b);
    out.check = { components: snap.value.comps, relativeImported: ca && cb ? [r1(cb.x - ca.x), r1(cb.y - ca.y)] : null, relativeExpected: A.dx !== undefined && A.dy !== undefined ? [A.dx, A.dy] : null };
    out.check.match = out.check.relativeImported && out.check.relativeExpected ? out.check.relativeImported[0] === out.check.relativeExpected[0] && out.check.relativeImported[1] === out.check.relativeExpected[1] : null;
    // 走线坐标换成相对 a 的位置，方便和模块 PCB 对照
    out.check.tracksRelativeToA = ca ? snap.value.lines.map((l) => ({ net: l.net, layer: l.layer, x1: r1(l.x1 - ca.x), y1: r1(l.y1 - ca.y), x2: r1(l.x2 - ca.x), y2: r1(l.y2 - ca.y), w: l.w })) : [];
  }
} catch (e) {
  out.fatal = String(e && e.message ? e.message : e).slice(0, 400);
}
return out;
