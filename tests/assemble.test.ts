import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readBoardPlan } from "../src/assemble/plan.ts";
import { buildAssembleScript } from "../src/assemble/script.ts";

function planFile(body: string): { dir: string; file: string } {
  const dir = mkdtempSync(join(tmpdir(), "cb-board-"));
  const file = join(dir, "board.yaml");
  writeFileSync(file, body, "utf8");
  return { dir, file };
}

test("装配计划：读取目标工程和模块位置", () => {
  const { dir, file } = planFile([
    "name: usb-555-demo",
    "project: 27b78b40da4149ba94748c886719d624",
    "modules:",
    "  - cbb: usb-c-5v-input",
    "    at: [0, 0]",
    "  - cbb: 555-breathing-led",
    "    at: [1500, 0]",
  ].join("\n"));
  try {
    const plan = readBoardPlan(file);
    assert.equal(plan.name, "usb-555-demo");
    assert.equal(plan.project, "27b78b40da4149ba94748c886719d624");
    assert.deepEqual(plan.modules, [
      { cbb: "usb-c-5v-input", at: [0, 0] },
      { cbb: "555-breathing-led", at: [1500, 0] },
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("装配计划：缺 project、重复模块、坏坐标都报错", () => {
  const cases: Array<[string, RegExp]> = [
    ["modules:\n  - cbb: a\n    at: [0, 0]\n", /project/],
    ["project: p\nmodules:\n  - cbb: a\n    at: [0, 0]\n  - cbb: a\n    at: [10, 0]\n", /重复/],
    ["project: p\nmodules:\n  - cbb: a\n    at: [0]\n", /两个数字/],
  ];
  for (const [body, re] of cases) {
    const { dir, file } = planFile(body);
    try {
      assert.throws(() => readBoardPlan(file), re);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test("装配脚本：包含打开工程、铺模块、导入 PCB，且语法可解析", () => {
  const plan = {
    schema: "circuitbricks/board/v0",
    name: "demo",
    project: "p",
    modules: [{ cbb: "usb-c-5v-input", at: [0, 0] as [number, number] }],
  };
  const script = buildAssembleScript(plan);
  assert.match(script, /placeCbbSchematicPage/);
  assert.match(script, /pcb_Document\.importChanges/);
  assert.match(script, /lib_Cbb\.search/);
  assert.doesNotThrow(() => new Function(`return (async function(){${script}});`));
});
