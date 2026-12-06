// CircuitBricks CLI v0：
//   node src/cli.ts inspect <工程> [--designator U1]
//   node src/cli.ts extract <工程> --designators U1,R1 --name xxx [--out out/modules] [--margin 100]
//   node src/cli.ts sync <模块目录> [--cbb-name xxx] [--offset 300] [--out out/sync]
//   node src/cli.ts assemble <board.yaml> [--out out/assemble]
//   node src/cli.ts check <模块目录> [--out out/checks] [--strict]
//   node src/cli.ts checkout <工程名> [--force]
//   node src/cli.ts release <工程名>
// 工程可以是 .eprj3 文件夹、.epcb2、.epru 或 .epro2。

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadProject } from "./eprj3/project.ts";
import { buildPcb } from "./board/pcb.ts";
import { buildFootprints } from "./board/footprints.ts";
import { buildSchematic } from "./board/schematic.ts";
import { extractModule } from "./extract/extract.ts";
import { writeModule } from "./format/module.ts";
import { readModulePackage } from "./module/read.ts";
import { checkModule } from "./check/module.ts";
import { writeReview } from "./check/review.ts";
import { buildSyncPlan } from "./sync/plan.ts";
import { buildSyncScript } from "./sync/script.ts";
import { readBoardPlan } from "./assemble/plan.ts";
import { buildAssembleScript } from "./assemble/script.ts";
import { buildValidateScript } from "./validate/script.ts";
import { checkout, release, readLock } from "./lock/checkout.ts";
import { relative, isAbsolute, basename } from "node:path";

function usage(): never {
  console.error(
    [
      "用法：",
      "  node src/cli.ts inspect <工程> [--designator U1]",
      "  node src/cli.ts extract <工程> --designators U1,R1 --name 模块名 [--out out/modules] [--margin 100] [--track-margin 20]",
      "       [--title 标题] [--description 说明] [--license MIT] [--version 0.1.0]",
      "  node src/cli.ts sync <模块目录> [--cbb-name 名称] [--offset 300] [--out out/sync]",
      "  node src/cli.ts assemble <board.yaml> [--out out/assemble]",
      "  node src/cli.ts check <模块目录> [--out out/checks] [--strict]",
      "  node src/cli.ts review <模块目录> --approve|--reject --reviewer 名字 [--note 说明] [--force]",
      "  node src/cli.ts checkout <工程名> [--force]",
      "  node src/cli.ts release <工程名>",
      "  node src/cli.ts validate <工程 UUID> [--out out/validate]",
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
  if (
    cmd !== "inspect" &&
    cmd !== "extract" &&
    cmd !== "sync" &&
    cmd !== "assemble" &&
    cmd !== "check" &&
    cmd !== "review" &&
    cmd !== "checkout" &&
    cmd !== "release" &&
    cmd !== "validate"
  ) {
    usage();
  }

  const projectPath = argv.shift();
  if (!projectPath) usage();

  if (cmd === "validate") {
    const out = takeFlag(argv, "--out") ?? "out/validate";
    const script = buildValidateScript(projectPath);
    mkdirSync(out, { recursive: true });
    const file = join(out, `${projectPath}.js`);
    writeFileSync(file, script, "utf8");
    console.log(JSON.stringify({ project: projectPath, script: file.split("\\").join("/"), bytes: script.length }, null, 2));
    return;
  }

  if (cmd === "checkout") {
    const force = argv.includes("--force");
    try {
      const result = checkout(projectPath, { force });
      console.log(JSON.stringify(result, null, 2));
    } catch (e) {
      console.error(String((e as Error).message ?? e));
      process.exit(1);
    }
    return;
  }

  if (cmd === "release") {
    const deleted = release(projectPath);
    console.log(JSON.stringify({ project: projectPath, released: deleted, lock: readLock(projectPath) }, null, 2));
    return;
  }

  if (cmd === "review") {
    const approve = argv.includes("--approve");
    const reject = argv.includes("--reject");
    const force = argv.includes("--force");
    const reviewer = takeFlag(argv, "--reviewer");
    const note = takeFlag(argv, "--note") ?? "";
    if (approve === reject) usage();
    if (!reviewer) {
      console.error("需要 --reviewer");
      process.exit(2);
    }
    const pkg = readModulePackage(projectPath);
    const report = checkModule(pkg);
    if (approve && report.summary.error > 0 && !force) {
      console.error("模块有 error 级问题，不能直接批准；如确认要批准，加 --force");
      process.exit(1);
    }
    const record = writeReview(pkg.dir, {
      module: pkg.name,
      status: approve ? "approved" : "rejected",
      reviewer,
      note,
      issues: report.issues.filter((i) => i.level !== "warn").map((i) => i.code),
    });
    console.log(JSON.stringify({ module: pkg.name, review: record }, null, 2));
    return;
  }

  if (cmd === "check") {
    const out = takeFlag(argv, "--out") ?? "out/checks";
    const strict = argv.includes("--strict");
    const pkg = readModulePackage(projectPath);
    const report = checkModule(pkg);
    mkdirSync(out, { recursive: true });
    const file = join(out, `${report.module}.json`);
    writeFileSync(file, JSON.stringify(report, null, 2) + "\n", "utf8");
    console.log(JSON.stringify({ report: file.split("\\").join("/"), ...report }, null, 2));
    if (strict && (report.summary.error > 0 || report.decisionRequired)) process.exit(1);
    return;
  }

  if (cmd === "assemble") {
    const out = takeFlag(argv, "--out") ?? "out/assemble";
    const plan = readBoardPlan(projectPath);
    const script = buildAssembleScript(plan);
    mkdirSync(out, { recursive: true });
    const file = join(out, `${plan.name}.js`);
    writeFileSync(file, script, "utf8");
    console.log(
      JSON.stringify(
        {
          board: plan.name,
          project: plan.project,
          script: file.split("\\").join("/"),
          bytes: script.length,
          modules: plan.modules.map((m) => ({ cbb: m.cbb, at: m.at })),
        },
        null,
        2,
      ),
    );
    return;
  }

  if (cmd === "sync") {
    const cbbName = takeFlag(argv, "--cbb-name");
    const offsetText = takeFlag(argv, "--offset");
    const out = takeFlag(argv, "--out") ?? "out/sync";
    const pkg = readModulePackage(projectPath);
    const plan = buildSyncPlan(pkg, {
      cbbName,
      offset: offsetText ? Number(offsetText) : undefined,
    });
    const script = buildSyncScript(plan);
    mkdirSync(out, { recursive: true });
    const file = join(out, `${plan.name}.js`);
    writeFileSync(file, script, "utf8");
    console.log(
      JSON.stringify(
        {
          module: plan.name,
          version: plan.version,
          cbbName: plan.cbbName,
          script: file.split("\\").join("/"),
          bytes: script.length,
          counts: {
            components: plan.components.length,
            pads: plan.pads.length,
            nets: new Set(plan.pads.filter((p) => p.net).map((p) => p.net)).size,
            ports: plan.ports.length,
            tracks: plan.tracks.length,
            vias: plan.vias.length,
            pours: plan.pours.length,
            outline: plan.outline.path.length,
          },
        },
        null,
        2,
      ),
    );
    return;
  }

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
  const footprints = buildFootprints(project.documents);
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
    footprints,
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
