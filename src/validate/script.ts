// 生成整板验证脚本：对整个工程里的每一块板跑原理图 ERC 和 PCB DRC。
// 模块 CBB 的 DRC 只作为模块自身的冒烟检查，不能替代整板验证。

export function buildValidateScript(projectId: string): string {
  return `// 由 CircuitBricks cb validate 生成：整板 ERC + DRC。
const PROJECT = ${JSON.stringify(projectId)};
const sleep = (ms) => new Promise((resolve) => eda.sys_Timer.setTimeoutTimer('val-' + Date.now() + '-' + Math.random(), ms, resolve));
const out = { project: PROJECT, boards: [], passed: false };

const opened = await eda.dmt_Project.openProject(PROJECT);
if (!opened) return { ok: false, error: '工程打不开', project: PROJECT };
await eda.dmt_Project.waitForReady(60000);
const allBoards = (await eda.dmt_Board.getAllBoardsInfo()) || [];
// getAllBoardsInfo 会带出同一工作区里其它已打开工程的板；用当前工程 data 里的 pcb uuid 过滤
const projectInfo = await eda.dmt_Project.getCurrentProjectInfo();
const allowedPcbs = new Set(
  ((projectInfo && projectInfo.data) || [])
    .filter((item) => item && item.pcb && item.pcb.uuid)
    .map((item) => item.pcb.uuid),
);
const boards = allBoards.filter((b) => allowedPcbs.size === 0 || allowedPcbs.has(b.pcb && b.pcb.uuid));
out.boardsIgnored = allBoards.length - boards.length;

for (const board of boards) {
  const record = { name: board.name, schematic: null, pcb: null };
  try {
    const page = board.schematic && board.schematic.page && board.schematic.page[0];
    if (page) {
      const tab = await eda.dmt_EditorControl.openDocument(page.uuid);
      if (tab) {
        await eda.dmt_EditorControl.waitForDocumentReady(tab, 30000);
        await eda.dmt_EditorControl.activateDocument(tab);
        await eda.sch_Document.waitForAllDocsConsistent({ timeoutMs: 60000 });
        const violations = await eda.sch_Drc.check(true, false, true);
        const list = Array.isArray(violations) ? violations : [];
        record.schematic = {
          page: page.uuid,
          count: list.length,
          errors: list.filter((v) => v && (v.type === 'fatalError' || v.type === 'error')).length,
          warnings: list.filter((v) => v && v.type === 'warn').length,
          sample: list.slice(0, 10),
        };
      }
    }
  } catch (e) {
    record.schematic = { error: String((e && e.message) || e).slice(0, 300) };
  }
  try {
    if (board.pcb && board.pcb.uuid) {
      const tab = await eda.dmt_EditorControl.openDocument(board.pcb.uuid);
      if (tab) {
        await eda.dmt_EditorControl.waitForDocumentReady(tab, 30000);
        await eda.dmt_EditorControl.activateDocument(tab);
        await sleep(1200);
        const drc = await eda.pcb_Drc.checkDetailed({ includeGroups: true });
        record.pcb = {
          uuid: board.pcb.uuid,
          state: drc.state,
          total: drc.totalCount,
          groups: drc.groups,
          sample: (drc.violations || []).slice(0, 10).map((v) => ({
            rule: v.ruleName,
            type: v.errorType,
            at: v.position,
            obj1: v.obj1Type,
            obj2: v.obj2Type,
            minDistance: v.minDistance,
            clearance: v.clearance,
          })),
        };
      }
    }
  } catch (e) {
    record.pcb = { error: String((e && e.message) || e).slice(0, 300) };
  }
  out.boards.push(record);
}

out.passed = out.boards.length > 0 && out.boards.every((b) =>
  b.schematic && b.schematic.count === 0 && b.pcb && b.pcb.state === 'passed' && b.pcb.total === 0,
);
return out;
`;
}
