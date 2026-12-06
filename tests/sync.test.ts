import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readModulePackage, type ModulePackage } from "../src/module/read.ts";
import { buildSyncPlan } from "../src/sync/plan.ts";
import { buildSyncScript } from "../src/sync/script.ts";

function samplePackage(): ModulePackage {
  return {
    name: "usb-c-5v-input",
    version: "0.1.0",
    dir: "/tmp/module",
    layout: {
      units: "mil",
      bbox: [0, 0, 485, 445],
      anchor: [60, 150],
      outline: { layer: 11, width: 10, path: [0, 0, "L", 0, 445, 485, 445, 485, 0, 0, 0] },
      components: [
        { designator: "R1", device: "0603WAF5101T5E_C21190", x: 295, y: 345, angle: 180, layer: 1 },
        { designator: "J1", device: "TYPE-C-31-M-12", x: 100, y: 270, angle: 270, layer: 1 },
      ],
      pads: [
        { designator: "R1", pad: "1", net: "GND", x: 324.66, y: 345 },
        { designator: "R1", pad: "2", net: "VBUS", x: 265.34, y: 345 },
        { designator: "J1", pad: "A4B9", net: "VBUS", x: 385, y: 500 },
      ],
      tracks: [{ net: "VBUS", layer: 1, width: 10, start: [100, 270], end: [150, 270] }],
      vias: [],
      pours: [{ net: "GND", layer: 1, name: "GND_TOP", path: [0, 0, "L", 0, 445, 485, 445, 485, 0, 0, 0] }],
    },
    sch: {
      components: [
        { designator: "R1", x: 100, y: 100, rotation: 0, mirror: false },
        { designator: "J1", x: 120, y: 155, rotation: 0, mirror: false },
      ],
      wires: [{ net: "VBUS", segments: [{ x1: 110, y1: 100, x2: 190, y2: 100 }] }],
      ports: [{ net: "VBUS", x: 110, y: 100 }],
    },
  };
}

test("同步计划：位号对齐、器件名去料号后缀、PCB 坐标独立", () => {
  const plan = buildSyncPlan(samplePackage(), { cbbName: "usb-c-test", offset: 200 });
  assert.equal(plan.cbbName, "usb-c-test");
  assert.equal(plan.offset, 200);
  assert.deepEqual(
    plan.components.map((c) => [c.designator, c.deviceName, c.pcbX, c.pcbY, c.pcbAngle]),
    [
      ["J1", "TYPE-C-31-M-12", 100, 270, 270],
      ["R1", "0603WAF5101T5E", 295, 345, 180],
    ],
  );
  assert.equal(plan.pads.length, 3);
  assert.equal(plan.wires.length, 1);
  assert.equal(plan.ports.length, 1);
  assert.equal(plan.tracks.length, 1);
  assert.equal(plan.pours.length, 1);
  assert.equal(plan.outline.layer, 11);
});

test("同步计划：原理图和 PCB 位号不一致时报错", () => {
  const pkg = samplePackage();
  pkg.sch.components = pkg.sch.components.filter((c) => c.designator !== "R1");
  assert.throws(() => buildSyncPlan(pkg), /缺原理图 R1/);
});

test("同步脚本：包含建 CBB、器件、板框和 PCB 布局，且语法可解析", () => {
  const script = buildSyncScript(buildSyncPlan(samplePackage()));
  assert.match(script, /lib_Cbb\.create/);
  assert.match(script, /lib_Cbb\.delete/);
  assert.match(script, /sch_SourcePrimitiveComponent\.get/);
  assert.match(script, /pinMap/);
  assert.match(script, /addNetLabel/);
  assert.match(script, /netMap/);
  assert.match(script, /pcb_PrimitivePolyline\.create/);
  assert.match(script, /pcb_PrimitivePour\.create/);
  assert.match(script, /rebuildCopperRegion/);
  assert.match(script, /target\.pcbX/);
  assert.doesNotThrow(() => new Function(`return (async function(){${script}});`));
});

test("读取模块包：module.yaml、layout.json、sch/schematic.json", () => {
  const dir = mkdtempSync(join(tmpdir(), "cb-module-"));
  try {
    mkdirSync(join(dir, "sch"));
    writeFileSync(join(dir, "module.yaml"), "name: demo\nversion: 0.2.0\n", "utf8");
    writeFileSync(
      join(dir, "layout.json"),
      JSON.stringify({
        units: "mil",
        bbox: [0, 0, 100, 100],
        anchor: [0, 0],
        components: [{ designator: "R1", device: "R0603", x: 10, y: 10, angle: 0, layer: 1 }],
        tracks: [],
        vias: [],
      }),
      "utf8",
    );
    writeFileSync(
      join(dir, "sch", "schematic.json"),
      JSON.stringify({
        components: [{ designator: "R1", x: 10, y: 10, rotation: 0, mirror: false }],
        wires: [],
        ports: [],
      }),
      "utf8",
    );
    const pkg = readModulePackage(dir);
    assert.equal(pkg.name, "demo");
    assert.equal(pkg.version, "0.2.0");
    assert.equal(pkg.layout.components[0]!.designator, "R1");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
