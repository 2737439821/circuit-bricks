import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkModule } from "../src/check/module.ts";
import type { ModulePackage } from "../src/module/read.ts";

function pkg(overrides: Partial<ModulePackage> = {}): ModulePackage {
  return {
    name: "demo",
    version: "0.1.0",
    dir: "/tmp/demo",
    layout: {
      units: "mil",
      bbox: [0, 0, 300, 300],
      anchor: [0, 0],
      outline: { layer: 11, width: 10, path: [0, 0, "L", 0, 300, 300, 300, 300, 0, 0, 0] },
      components: [
        { designator: "R1", device: "R", x: 100, y: 100, angle: 0, layer: 1, bodyBBox: { x: 70, y: 90, width: 60, height: 20 } },
        { designator: "R2", device: "R", x: 120, y: 100, angle: 0, layer: 1, bodyBBox: { x: 90, y: 90, width: 60, height: 20 } },
      ],
      pads: [
        { designator: "R1", pad: "1", net: "GND", x: 70, y: 100 },
        { designator: "R1", pad: "2", net: "SIG", x: 130, y: 100 },
      ],
      tracks: [{ net: "GND", layer: 1, width: 10, start: [70, 100], end: [70, 120] }],
      vias: [],
      pours: [],
    },
    sch: { components: [], wires: [], ports: [] },
    ...overrides,
  };
}

test("可靠性检查：本体重叠、焊盘漏连、接口缺 port 都会列出来", () => {
  const dir = mkdtempSync(join(tmpdir(), "cb-check-"));
  try {
    writeFileSync(join(dir, "module.yaml"), "name: demo\nversion: 0.1.0\ninterfaces:\n  - net: GND\n", "utf8");
    const p = pkg({ dir });
    const report = checkModule(p);
    assert.equal(report.summary.review, 1);
    assert.equal(report.decisionRequired, true);
    assert.ok(report.issues.some((i) => i.code === "body-overlap"));
    assert.ok(report.issues.some((i) => i.code === "pad-disconnected"));
    assert.ok(report.issues.some((i) => i.code === "interface-port-missing"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("可靠性检查：没有重叠时 decisionRequired 为 false", () => {
  const dir = mkdtempSync(join(tmpdir(), "cb-check-"));
  try {
    writeFileSync(join(dir, "module.yaml"), "name: demo\nversion: 0.1.0\ninterfaces:\n  - net: GND\n    port: { x: 70, y: 100 }\n", "utf8");
    const p = pkg({ dir });
    p.layout.components[1]!.bodyBBox = { x: 200, y: 90, width: 60, height: 20 };
    const report = checkModule(p);
    assert.equal(report.summary.review, 0);
    assert.equal(report.decisionRequired, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
