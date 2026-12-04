// 探测 7：原理图侧的读取能力。只读，不写入任何数据。
// 用法：在已打开含原理图的工程会话里执行
//   lceda-pro invoke --session <id> --code-file probes/scripts/sch-read.js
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
const project = await waitProjectReady();
const schs = await eda.dmt_Schematic.getAllSchematicsInfo();
const pages = await eda.dmt_Schematic.getAllSchematicPagesInfo();
out.tree = { schematicCount: schs.length, pageCount: pages.length, pageNames: pages.map((p) => p.name) };
if (!pages.length) {
  out.note = '工程内没有原理图图页，后续步骤跳过';
  return out;
}

// 画布类接口的前提：先打开图页并等待就绪
await step('openFirstPage', async () => {
  const tabId = await eda.dmt_EditorControl.openDocument(pages[0].uuid);
  if (!tabId) throw new Error('openDocument 返回空');
  const ready = await eda.dmt_EditorControl.waitForDocumentReady(tabId, 30000);
  await eda.dmt_EditorControl.activateDocument(tabId);
  return { pageName: pages[0].name, ready };
});
if (!(out.openFirstPage && out.openFirstPage.ok)) return out;

await step('componentPrimitiveCount', async () => (await eda.sch_PrimitiveComponent.getAllPrimitiveId()).length);

// 器件对象有哪些读取器：以第一个器件为例列出全部 getState_* 及取值
await step('componentGetters', async () => {
  const ids = await eda.sch_PrimitiveComponent.getAllPrimitiveId();
  const proto = await eda.sch_PrimitiveComponent.get(ids[0]);
  const names = Object.getOwnPropertyNames(Object.getPrototypeOf(proto)).filter((n) => n.startsWith('getState_')).sort();
  const sample = {};
  for (const n of names) {
    try {
      const v = await proto[n]();
      sample[n] = v && typeof v === 'object' ? '<object>' : typeof v === 'string' ? v.slice(0, 60) : v;
    } catch (e) {
      sample[n] = '<error>';
    }
  }
  return { getterCount: names.length, sample };
});

// 网表：结构、器件数、引脚数、网络数，以及带「复用模块」属性的器件数
await step('netlist_JLCEDA', async () => {
  const text = await eda.sch_Netlist.getNetlist(ESYS_NetlistType.JLCEDA_PRO);
  const p = JSON.parse(text);
  // components 是以 Unique ID 为键的对象，不是数组
  const comps = Object.entries(p.components || {});
  const nets = new Map();
  let pinTotal = 0;
  let withReuseBlock = 0;
  for (const [uid, c] of comps) {
    const props = c.props || {};
    if (props['Reuse Block']) withReuseBlock++;
    for (const [num, pin] of Object.entries(c.pinInfoMap || {})) {
      pinTotal++;
      const net = pin.net || '';
      if (!nets.has(net)) nets.set(net, []);
      nets.get(net).push(`${props['Designator'] ?? uid}.${num}`);
    }
  }
  const sorted = [...nets.entries()].sort((a, b) => b[1].length - a[1].length);
  return {
    chars: text.length,
    topKeys: Object.keys(p),
    componentCount: comps.length,
    pinCount: pinTotal,
    netCount: nets.size,
    singlePinNets: sorted.filter(([, v]) => v.length === 1).length,
    componentsWithReuseBlock: withReuseBlock,
    componentPropKeys: comps.length ? Object.keys(comps[0][1].props || {}) : [],
    pinEntryKeys: comps.length ? Object.keys(Object.values(comps[0][1].pinInfoMap || {})[0] || {}) : [],
    largestNets: sorted.slice(0, 3),
  };
});
await step('netlist_Protel2', async () => {
  const text = await eda.sch_Netlist.getNetlist(ESYS_NetlistType.PROTEL2);
  return { chars: text.length, head: text.slice(0, 120), hasReuseBlockField: text.includes('Reuse Block') };
});

// 区域查询：整页一次，再以某个器件为中心取一小块，模拟「框选一块子电路读出来」
const regionOptions = (region) => ({
  projectId: project.uuid,
  schematicName: schs[0].name,
  pageName: pages[0].name,
  region,
  types: Object.values(ESCH_SourceElementType),
});
const byTypeOf = (list) => {
  const byType = {};
  for (const e of list) byType[e.type] = (byType[e.type] || 0) + 1;
  return byType;
};
const wholePage = { minX: -1e7, minY: -1e7, maxX: 1e7, maxY: 1e7 };
await step('regionWholePage', async () => {
  const res = await eda.sch_Document.getElementsInRegion(regionOptions(wholePage));
  if (!res || res.ok !== true) return res;
  const sample = {};
  for (const e of res.value) if (!sample[e.type]) sample[e.type] = JSON.parse(JSON.stringify(e));
  return { total: res.value.length, byType: byTypeOf(res.value), firstOfEachType: sample };
});
await step('regionCluster', async () => {
  const all = (await eda.sch_Document.getElementsInRegion(regionOptions(wholePage))).value;
  const center = all.find((e) => e.type === 'Component' && /^[A-Z]+\d+$/.test(e.designator || ''));
  if (!center) throw new Error('页面上没有找到位号为「字母+数字」的器件');
  const half = 120;
  const region = { minX: center.x - half, minY: center.y - half, maxX: center.x + half, maxY: center.y + half };
  const res = await eda.sch_Document.getElementsInRegion(regionOptions(region));
  if (!res || res.ok !== true) return res;
  const inside = res.value;
  return {
    center: center.designator,
    region,
    total: inside.length,
    byType: byTypeOf(inside),
    designators: inside.filter((e) => e.type === 'Component').map((e) => e.designator).sort(),
    netsTouched: [...new Set(inside.map((e) => e.net).filter(Boolean))].sort(),
  };
});

// DRC：详细模式返回违规数组，布尔模式下 warning 也算不通过
await step('drc_verbose', async () => {
  const v = await eda.sch_Drc.check(true, false, true);
  if (!Array.isArray(v)) return { notArray: typeof v };
  const byTypeRule = {};
  for (const e of v) {
    const k = `${e.type}:${e.rule}`;
    byTypeRule[k] = (byTypeRule[k] || 0) + 1;
  }
  return { total: v.length, byTypeRule };
});
await step('drc_bool', async () => eda.sch_Drc.check(true, false, false));

// 文档源码：当前图页的记录流（与 eprj3 文本同构）
await step('documentSource', async () => {
  const text = await eda.sys_FileManager.getDocumentSource();
  const lines = text.split('\n');
  const recordTypes = {};
  for (const line of lines) {
    const m = line.match(/^\{"type":"([A-Z_]+)"/);
    if (m) recordTypes[m[1]] = (recordTypes[m[1]] || 0) + 1;
  }
  return { chars: text.length, lineCount: lines.length, recordTypes, head: lines[0].slice(0, 200) };
});
return out;
