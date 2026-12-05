import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadProject } from "../src/eprj3/project.ts";
import { buildPcb } from "../src/board/pcb.ts";
import { buildSchematic } from "../src/board/schematic.ts";
import { extractModule } from "../src/extract/extract.ts";
import { miniPcb } from "./fixture.ts";

function fixtureFile(): { dir: string; file: string } {
  const dir = mkdtempSync(join(tmpdir(), "cb-fixture-"));
  const file = join(dir, "mini.epcb2");
  writeFileSync(file, miniPcb(), "utf8");
  return { dir, file };
}

test("PCB 模型：器件、焊盘网络、走线、过孔", () => {
  const { dir, file } = fixtureFile();
  try {
    const project = loadProject(file);
    const pcb = buildPcb(project.pcb);
    assert.equal(pcb.stats.components, 3);
    assert.equal(pcb.stats.pads, 6);
    assert.equal(pcb.stats.tracks, 4);
    assert.equal(pcb.stats.vias, 2);
    assert.equal(pcb.byDesignator.get("U1")!.device, "TEST-CHIP");
    assert.deepEqual(
      pcb.pads.filter((p) => p.designator === "U1").map((p) => `${p.pad}:${p.net}`),
      ["1:VIN", "2:GND"],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("提炼模块：接口网络、相对坐标、包围盒裁剪", () => {
  const { dir, file } = fixtureFile();
  try {
    const project = loadProject(file);
    const pcb = buildPcb(project.pcb);
    const schematic = project.schematicPage ? buildSchematic(project.schematicPage) : undefined;
    const module = extractModule(pcb, {
      designators: ["U1", "R1"],
      name: "vin-front-end",
      margin: 100,
      schematic,
      schMargin: 10,
      sourceFile: file,
      sourceSha256: project.sourceSha256,
    });

    assert.equal(module.validation.ok, true);
    assert.deepEqual(module.interfaces.map((i) => i.net), ["GND", "MID"]);
    assert.deepEqual(module.internalNets, ["VIN"]);
    assert.deepEqual(module.layout.bbox, [0, 0, 300, 200]);
    assert.deepEqual(module.layout.anchor, [0, 0]);
    assert.equal(module.layout.outline.layer, 11);
    assert.deepEqual(module.layout.outline.path, [0, 0, "L", 0, 200, 300, 200, 300, 0, 0, 0]);
    assert.deepEqual(
      module.components.map((c) => [c.designator, c.x, c.y]),
      [
        ["R1", 200, 100],
        ["U1", 100, 100],
      ],
    );
    // 只有 VIN 段落在两个器件的包围盒内；MID 段是 R1 到模块外 C1 的接口线，不带进来
    assert.equal(module.tracks.length, 1);
    assert.equal(module.tracks[0]!.net, "VIN");
    // GND 过孔在器件包围盒内，GND 是模块网络，保留
    assert.equal(module.vias.length, 1);
    assert.equal(module.counts.tracksTotal, 4);
    assert.equal(module.counts.viasTotal, 2);
    const midPins = module.interfaces.find((i) => i.net === "MID")!.pins;
    assert.deepEqual(midPins, [{ designator: "R1", pad: "2" }]);
    const midPeers = module.interfaces.find((i) => i.net === "MID")!.peers;
    assert.deepEqual(midPeers, [{ designator: "C1", pad: "1" }]);

    // 原理图切片：两个器件、三根导线；MID 和 GND 各裁出一个接口端口
    assert.ok(module.schematic);
    assert.equal(module.schematic!.counts.components, 2);
    assert.equal(module.schematic!.counts.wires, 3);
    assert.equal(module.schematic!.counts.ports, 2);
    assert.equal(module.schematic!.counts.clippedSegments, 2);
    assert.deepEqual(module.schematic!.bbox, [0, 0, 120, 20]);
    assert.deepEqual(
      module.schematic!.components.map((c) => [c.designator, c.x, c.y]),
      [
        ["R1", 110, 10],
        ["U1", 10, 10],
      ],
    );
    assert.deepEqual(
      module.schematic!.ports.map((p) => p.net).sort(),
      ["GND", "MID"],
    );

    // BOM：模块里两个器件，各一行
    assert.equal(module.bom.length, 2);
    assert.deepEqual(
      module.bom.map((l) => [l.device, l.quantity]),
      [
        ["R0603", 1],
        ["TEST-CHIP", 1],
      ],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("提炼模块：位号不存在时报错", () => {
  const { dir, file } = fixtureFile();
  try {
    const project = loadProject(file);
    const pcb = buildPcb(project.pcb);
    assert.throws(() => extractModule(pcb, { designators: ["U1", "X9"], name: "bad" }), /找不到位号/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
