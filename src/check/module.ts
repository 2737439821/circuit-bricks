// 模块可靠性检查：在引用/入库之前把风险列出来，让用户决定是否修改。
// v0 做离线静态检查，不连 EDA。

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import type { ModulePackage } from "../module/read.ts";

export type IssueLevel = "error" | "warn" | "review";

export interface CheckIssue {
  code: string;
  level: IssueLevel;
  message: string;
  details?: unknown;
}

export interface ModuleReport {
  module: string;
  version: string;
  dir: string;
  decisionRequired: boolean;
  summary: { error: number; warn: number; review: number };
  issues: CheckIssue[];
}

function num(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function pathBox(path: Array<number | string> | undefined): { minX: number; minY: number; maxX: number; maxY: number } | null {
  if (!path) return null;
  const values = path.filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (values.length < 4) return null;
  const xs = values.filter((_, i) => i % 2 === 0);
  const ys = values.filter((_, i) => i % 2 === 1);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

export function checkModule(pkg: ModulePackage): ModuleReport {
  const issues: CheckIssue[] = [];
  const layout = pkg.layout;
  const pads = layout.pads ?? [];

  // 1. 器件本体/丝印重叠
  const withBox = layout.components.filter((c) => c.bodyBBox);
  const overlaps: Array<[string, string]> = [];
  for (let i = 0; i < withBox.length; i++) {
    for (let j = i + 1; j < withBox.length; j++) {
      const a = withBox[i]!.bodyBBox!;
      const b = withBox[j]!.bodyBBox!;
      if (a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y) {
        overlaps.push([withBox[i]!.designator, withBox[j]!.designator]);
      }
    }
  }
  if (overlaps.length > 0) {
    issues.push({
      code: "body-overlap",
      level: "review",
      message: `${overlaps.length} 对器件丝印/本体包围盒重叠，需要用户决定是否调整模块布局`,
      details: overlaps.map(([a, b]) => `${a}-${b}`),
    });
  } else if (withBox.length === 0) {
    issues.push({ code: "body-bbox-missing", level: "warn", message: "模块没有器件本体包围盒，无法做重叠检查" });
  }

  // 2. 焊盘到同网络走线端点的连通性
  const disconnected: Array<{ designator: string; pad: string; net: string }> = [];
  for (const pad of pads) {
    if (!pad.net || pad.x === undefined || pad.y === undefined) continue;
    const hit = (layout.tracks ?? []).some((t) => {
      if (t.net !== pad.net) return false;
      return (
        Math.hypot(t.start[0] - pad.x!, t.start[1] - pad.y!) < 1 ||
        Math.hypot(t.end[0] - pad.x!, t.end[1] - pad.y!) < 1
      );
    });
    if (!hit) disconnected.push({ designator: pad.designator, pad: pad.pad, net: pad.net });
  }
  if (disconnected.length > 0) {
    issues.push({
      code: "pad-disconnected",
      level: "warn",
      message: `${disconnected.length} 个焊盘没有同网络走线端点；可能是靠覆铜连接，也可能是漏连`,
      details: disconnected,
    });
  }

  // 3. 板框是否覆盖所有焊盘和器件本体
  const outline = pathBox(layout.outline?.path);
  if (!outline) {
    issues.push({ code: "outline-missing", level: "error", message: "模块缺少板框" });
  } else {
    const outside: string[] = [];
    for (const pad of pads) {
      if (pad.x === undefined || pad.y === undefined) continue;
      const halfW = (pad.width ?? 0) / 2;
      const halfH = (pad.height ?? 0) / 2;
      if (pad.x - halfW < outline.minX - 0.1 || pad.x + halfW > outline.maxX + 0.1 || pad.y - halfH < outline.minY - 0.1 || pad.y + halfH > outline.maxY + 0.1) {
        outside.push(`${pad.designator}.${pad.pad}`);
      }
    }
    for (const c of layout.components) {
      if (!c.bodyBBox) continue;
      const b = c.bodyBBox;
      if (b.x < outline.minX - 0.1 || b.x + b.width > outline.maxX + 0.1 || b.y < outline.minY - 0.1 || b.y + b.height > outline.maxY + 0.1) {
        outside.push(c.designator);
      }
    }
    if (outside.length > 0) {
      issues.push({
        code: "outline-coverage",
        level: "error",
        message: `${outside.length} 个焊盘或器件落在板框外`,
        details: outside,
      });
    }
  }

  // 4. 接口端口
  try {
    const manifest = parseYaml(readFileSync(join(pkg.dir, "module.yaml"), "utf8")) as Record<string, unknown>;
    const interfaces = Array.isArray(manifest.interfaces) ? (manifest.interfaces as Array<Record<string, unknown>>) : [];
    const missingPort = interfaces.filter((i) => !i.port).map((i) => String(i.net));
    if (missingPort.length > 0) {
      issues.push({
        code: "interface-port-missing",
        level: "warn",
        message: `${missingPort.length} 个接口没有 port 坐标`,
        details: missingPort,
      });
    }
  } catch {
    issues.push({ code: "manifest-unreadable", level: "error", message: "module.yaml 读不出来" });
  }

  const summary = { error: 0, warn: 0, review: 0 };
  for (const issue of issues) summary[issue.level] += 1;
  return {
    module: pkg.name,
    version: pkg.version,
    dir: pkg.dir,
    decisionRequired: summary.review > 0,
    summary,
    issues,
  };
}
