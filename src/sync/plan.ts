// 把模块包整理成同步计划：原理图坐标、PCB 布局坐标、板框、走线、端口。
// 同步脚本只消费这个计划，不再回头猜模块包字段。

import type { ModulePackage } from "../module/read.ts";

export interface SyncComponent {
  designator: string;
  deviceName: string;
  schX: number;
  schY: number;
  schRotation: number;
  schMirror: boolean;
  pcbX: number;
  pcbY: number;
  pcbAngle: number;
}

export interface SyncPlan {
  name: string;
  version: string;
  cbbName: string;
  offset: number;
  components: SyncComponent[];
  pads: Array<{ designator: string; pad: string; net: string }>;
  /** 模块网络名 → CBB 安全网络名（源工程里的 $1N1 这类名字不能直接当标签） */
  netMap: Record<string, string>;
  wires: Array<{ net: string; segments: Array<{ x1: number; y1: number; x2: number; y2: number }> }>;
  ports: Array<{ net: string; x: number; y: number }>;
  tracks: Array<{ net: string; layer: number; width: number; start: [number, number]; end: [number, number] }>;
  vias: Array<{ net: string; x: number; y: number; holeDiameter: number; viaDiameter: number }>;
  pours: Array<{ net: string; layer: number; name: string; path: Array<number | string> }>;
  outline: { layer: number; width: number; path: Array<number | string> };
}

export interface SyncOptions {
  cbbName?: string;
  offset?: number;
}

function stripLcscSuffix(name: string): string {
  return name.replace(/_C\d+$/, "");
}

export function buildSyncPlan(pkg: ModulePackage, opts: SyncOptions = {}): SyncPlan {
  const pcbBy = new Map(pkg.layout.components.map((c) => [c.designator, c]));
  const schBy = new Map(pkg.sch.components.map((c) => [c.designator, c]));
  const designators = [...new Set([...schBy.keys(), ...pcbBy.keys()])].sort((a, b) => a.localeCompare(b, "en"));
  if (designators.length === 0) throw new Error("模块里没有器件");

  const missingSch = designators.filter((d) => !schBy.has(d));
  const missingPcb = designators.filter((d) => !pcbBy.has(d));
  if (missingSch.length > 0 || missingPcb.length > 0) {
    throw new Error(
      `原理图和 PCB 的位号不一致：缺原理图 ${missingSch.join(", ") || "-"}；缺 PCB ${missingPcb.join(", ") || "-"}`,
    );
  }

  const components: SyncComponent[] = designators.map((d) => {
    const sch = schBy.get(d)!;
    const pcb = pcbBy.get(d)!;
    return {
      designator: d,
      deviceName: stripLcscSuffix(pcb.device || ""),
      schX: sch.x,
      schY: sch.y,
      schRotation: sch.rotation,
      schMirror: sch.mirror,
      pcbX: pcb.x,
      pcbY: pcb.y,
      pcbAngle: pcb.angle,
    };
  });

  const outline = pkg.layout.outline ?? {
    layer: 11,
    width: 10,
    path: [0, 0, "L", 0, pkg.layout.bbox[3], pkg.layout.bbox[2], pkg.layout.bbox[3], pkg.layout.bbox[2], 0, 0, 0],
  };

  const allNets = new Set<string>();
  for (const p of pkg.layout.pads ?? []) if (p.net) allNets.add(String(p.net));
  for (const t of pkg.layout.tracks ?? []) if (t.net) allNets.add(String(t.net));
  for (const p of pkg.layout.pours ?? []) if (p.net) allNets.add(String(p.net));
  const netMap: Record<string, string> = {};
  let next = 1;
  for (const net of [...allNets].sort()) {
    if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(net)) netMap[net] = net;
    else netMap[net] = "NET" + next++;
  }

  return {
    name: pkg.name,
    version: pkg.version,
    cbbName: opts.cbbName ?? pkg.name,
    offset: opts.offset ?? 300,
    components,
    pads: (pkg.layout.pads ?? []).map((p) => ({ designator: String(p.designator), pad: String(p.pad), net: String(p.net ?? "") })),
    netMap,
    wires: pkg.sch.wires,
    ports: pkg.sch.ports,
    tracks: pkg.layout.tracks,
    vias: pkg.layout.vias,
    pours: pkg.layout.pours ?? [],
    outline,
  };
}
