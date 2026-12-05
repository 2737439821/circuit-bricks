// CircuitBricks CLI v0：
//   node src/cli.ts inspect <工程> [--designator U1]
//   node src/cli.ts extract <工程> --designators U1,R1 --name xxx [--out out/modules] [--margin 100]
// 工程可以是 .eprj3 文件夹、.epcb2、.epru 或 .epro2。

import { loadProject } from "./eprj3/project.ts";
import { buildPcb } from "./board/pcb.ts";
import { buildSchematic } from "./board/schematic.ts";
import { extractModule } from "./extract/extract.ts";
import { writeModule } from "./format/module.ts";
import { relative, isAbsolute, basename } from "node:path";

function usage(): never {
  console.error(
    [
      "用法：",
      "  node src/cli.ts inspect <工程> [--designator U1]",
      "  node src/cli.ts extract <工程> --designators U1,R1 --name 模块名 [--out out/modules] [--margin 100] [--track-margin 20]",
      "       [--title 标题] [--description 说明] [--license MIT] [--version 0.1.0]",
      "工程：.eprj3 文件夹、.epcb2、.epru、.epro2",
    ].join("\n"),
  );
  process.exit(2);
}

function portableSourcePath(file: string): string {
  if (!isAbsolute(file)) return file.split("\\").join("/");
  const rel = relative(process.cwd(), file);
  if (!rel.startsWith("..") && !isAbsolute(rel)) return rel.split("\\").join("/");
  return basename(file);
}

function takeFlag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  if (v === undefined) usage();
  args.splice(i, 2);
  return v;
}

function main(): void {
  const argv = process.argv.slice(2);
  const cmd = argv.shift();
  if (cmd !== "inspect" && cmd !== "extract") usage();

  const projectPath = argv.shift();
  if (!projectPath) usage();

  if (cmd === "inspect") {
    const only = takeFlag(argv, "--designator");
    const project = loadProject(projectPath);
    const pcb = buildPcb(project.pcb);
    console.log(
      JSON.stringify(
        {
          source: project.sourcePath,
          sha256: project.sourceSha256,
          stats: pcb.stats,
          components: pcb.components
            .filter((c) => !only || c.designator === only)
            .map((c) => ({
              designator: c.designator,
              device: c.device,
              x: c.x,
              y: c.y,
              angle: c.angle,
              pads: pcb.pads.filter((p) => p.componentId === c.id).map((p) => `${p.pad}:${p.net || "-"}`),
            })),
        },
        null,
        2,
      ),
    );
    return;
  }

  const designators = takeFlag(argv, "--designators");
  const name = takeFlag(argv, "--name");
  const out = takeFlag(argv, "--out") ?? "out/modules";
  const marginText = takeFlag(argv, "--margin");
  const trackMarginText = takeFlag(argv, "--track-margin");
  const schMarginText = takeFlag(argv, "--sch-margin");
  const title = takeFlag(argv, "--title");
  const description = takeFlag(argv, "--description");
  const license = takeFlag(argv, "--license") ?? "MIT";
  const version = takeFlag(argv, "--version") ?? "0.1.0";
  if (!designators || !name) usage();

  const project = loadProject(projectPath);
  const pcb = buildPcb(project.pcb);
  const schematic = project.schematicPage ? buildSchematic(project.schematicPage) : undefined;
  const module = extractModule(pcb, {
    designators: designators.split(","),
    name,
    version,
    title,
    description,
    license,
    margin: marginText ? Number(marginText) : undefined,
    trackMargin: trackMarginText ? Number(trackMarginText) : undefined,
    schematic,
    schMargin: schMarginText ? Number(schMarginText) : undefined,
    sourceFile: portableSourcePath(project.sourcePath),
    sourceSha256: project.sourceSha256,
  });
  if (!module.validation.ok) {
    console.error("提炼校验未通过：");
    for (const c of module.validation.checks) console.error(`  ${c.ok ? "ok" : "FAIL"}  ${c.name}: ${c.detail}`);
    process.exit(1);
  }
  const dir = writeModule(module, out);
  console.log(
    JSON.stringify(
      {
        output: dir,
        name: module.name,
        counts: module.counts,
        interfaces: module.interfaces.map((i) => i.net),
        internalNets: module.internalNets,
        sch: module.schematic
          ? {
              components: module.schematic.counts.components,
              wires: module.schematic.counts.wires,
              ports: module.schematic.counts.ports,
            }
          : null,
        bom: module.bom.length,
        validation: module.validation.ok ? "pass" : "fail",
      },
      null,
      2,
    ),
  );
}

main();
