// 把提炼结果写成模块包：module.yaml（摘要）+ layout.json（完整布局）+ evidence/extraction.json。
// 格式 v0，字段含义见 docs/design/module-format-v0.md。

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { stringify } from "yaml";
import type { ExtractedModule } from "../extract/extract.ts";
import { bomCsv } from "../bom/bom.ts";

export function toModuleYaml(module: ExtractedModule): Record<string, unknown> {
  return {
    schema: "circuitbricks/module/v0",
    name: module.name,
    version: module.version,
    title: module.title,
    description: module.description,
    license: module.license,
    tags: [],
    rules: [],
    source: {
      file: module.source.file,
      sha256: module.source.sha256,
      designators: module.source.designators,
      extracted_at: module.source.extractedAt,
    },
    layout: {
      units: module.layout.units,
      bbox: module.layout.bbox,
      anchor: module.layout.anchor,
      margin: module.layout.margin,
      outline: module.layout.outline,
    },
    interfaces: module.interfaces.map((i) => ({
      net: i.net,
      direction: "bidirectional",
      pins: i.pins,
      peers: i.peers,
      ...(i.port ? { port: i.port } : {}),
    })),
    nets: {
      interface: module.interfaces.map((i) => i.net),
      internal: module.internalNets,
    },
    components: module.components,
    bom: module.bom,
    counts: module.counts,
    ...(module.schematic
      ? {
          sch: {
            units: module.schematic.units,
            bbox: module.schematic.bbox,
            anchor: module.schematic.anchor,
            margin: module.schematic.margin,
            ports: module.schematic.ports,
            counts: module.schematic.counts,
          },
        }
      : {}),
    evidence: {
      level: "L1",
      validation: module.validation.ok ? "pass" : "fail",
      checks: module.validation.checks,
    },
  };
}

export function toLayoutJson(module: ExtractedModule): Record<string, unknown> {
  return {
    schema: "circuitbricks/layout/v0",
    units: module.layout.units,
    bbox: module.layout.bbox,
    anchor: module.layout.anchor,
    outline: module.layout.outline,
    components: module.components,
    pads: module.pads,
    tracks: module.tracks,
    vias: module.vias,
    pours: module.pours,
  };
}

export function writeModule(module: ExtractedModule, outRoot: string): string {
  const dir = join(outRoot, module.name);
  mkdirSync(join(dir, "evidence"), { recursive: true });
  if (module.schematic) mkdirSync(join(dir, "sch"), { recursive: true });
  const yamlText = stringify(toModuleYaml(module), { lineWidth: 0 });
  writeFileSync(join(dir, "module.yaml"), `# CircuitBricks 模块包 v0\n${yamlText}`, "utf8");
  writeFileSync(join(dir, "layout.json"), JSON.stringify(toLayoutJson(module), null, 2) + "\n", "utf8");
  writeFileSync(join(dir, "bom.csv"), bomCsv(module.bom), "utf8");
  if (module.schematic) {
    writeFileSync(
      join(dir, "sch", "schematic.json"),
      JSON.stringify(
        {
          schema: "circuitbricks/schematic/v0",
          units: module.schematic.units,
          bbox: module.schematic.bbox,
          anchor: module.schematic.anchor,
          margin: module.schematic.margin,
          components: module.schematic.components,
          wires: module.schematic.wires,
          labels: module.schematic.labels,
          ports: module.schematic.ports,
          counts: module.schematic.counts,
          validation: module.schematic.validation,
        },
        null,
        2,
      ) + "\n",
      "utf8",
    );
  }
  writeFileSync(
    join(dir, "evidence", "extraction.json"),
    JSON.stringify(
      {
        schema: "circuitbricks/evidence/extraction/v0",
        source: module.source,
        counts: module.counts,
        validation: module.validation,
      },
      null,
      2,
    ) + "\n",
    "utf8",
  );
  return dir;
}
