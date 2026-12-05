// 读取模块包：module.yaml + layout.json + sch/schematic.json。
// v0 只做同步需要的字段校验，完整 schema 后面再补。

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";

export interface ModuleLayoutComponent {
  designator: string;
  device: string;
  x: number;
  y: number;
  angle: number;
  layer: number;
  bodyBBox?: { x: number; y: number; width: number; height: number };
}

export interface ModuleLayoutPad {
  designator: string;
  pad: string;
  net: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
}

export interface ModuleLayoutTrack {
  net: string;
  layer: number;
  width: number;
  start: [number, number];
  end: [number, number];
}

export interface ModuleLayoutVia {
  net: string;
  x: number;
  y: number;
  holeDiameter: number;
  viaDiameter: number;
}

export interface ModuleLayoutPour {
  net: string;
  layer: number;
  name: string;
  path: Array<number | string>;
}

export interface ModuleLayout {
  units: string;
  bbox: [number, number, number, number];
  anchor: [number, number];
  outline?: { layer: number; width: number; path: Array<number | string> };
  components: ModuleLayoutComponent[];
  pads?: ModuleLayoutPad[];
  tracks: ModuleLayoutTrack[];
  vias: ModuleLayoutVia[];
  pours?: ModuleLayoutPour[];
}

export interface ModuleSchComponent {
  designator: string;
  x: number;
  y: number;
  rotation: number;
  mirror: boolean;
}

export interface ModuleSchWire {
  net: string;
  segments: Array<{ x1: number; y1: number; x2: number; y2: number }>;
}

export interface ModuleSchematic {
  components: ModuleSchComponent[];
  wires: ModuleSchWire[];
  ports: Array<{ net: string; x: number; y: number }>;
}

export interface ModulePackage {
  name: string;
  version: string;
  dir: string;
  layout: ModuleLayout;
  sch: ModuleSchematic;
}

function must<T>(value: T | undefined | null, message: string): T {
  if (value === undefined || value === null) throw new Error(message);
  return value;
}

export function readModulePackage(dir: string): ModulePackage {
  const manifestPath = join(dir, "module.yaml");
  const layoutPath = join(dir, "layout.json");
  const schPath = join(dir, "sch", "schematic.json");
  if (!existsSync(manifestPath)) throw new Error(`缺少 module.yaml：${dir}`);
  if (!existsSync(layoutPath)) throw new Error(`缺少 layout.json：${dir}`);
  if (!existsSync(schPath)) throw new Error(`缺少 sch/schematic.json：${dir}`);

  const manifest = parseYaml(readFileSync(manifestPath, "utf8")) as Record<string, unknown>;
  const layout = JSON.parse(readFileSync(layoutPath, "utf8")) as ModuleLayout;
  const sch = JSON.parse(readFileSync(schPath, "utf8")) as ModuleSchematic;

  must(manifest.name, "module.yaml 缺少 name");
  must(layout.components, "layout.json 缺少 components");
  must(sch.components, "schematic.json 缺少 components");

  return {
    name: String(manifest.name),
    version: String(manifest.version ?? "0.0.0"),
    dir,
    layout,
    sch,
  };
}
