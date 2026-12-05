// 原理图图页模型与切片：器件、导线（按 lineGroup 分组）、导线上的 NET 属性。
// 原理图坐标单位是 10 mil；切片只做平移和包围盒裁剪，不翻转 Y 轴。

import type { Document } from "../eprj3/records.ts";

export interface SchComponent {
  id: string;
  designator: string;
  deviceUuid: string;
  symbolUuid: string;
  x: number;
  y: number;
  rotation: number;
  mirror: boolean;
}

export interface SchSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface SchWire {
  id: string;
  net: string;
  resolvedNet: string;
  label: { x: number; y: number } | null;
  segments: SchSegment[];
}

export interface SchematicModel {
  components: SchComponent[];
  byDesignator: Map<string, SchComponent>;
  wires: SchWire[];
  /** 全局网络标识（Global Net Name）的位置，作为模块对外的端口候选 */
  labels: Array<{ net: string; x: number; y: number }>;
  stats: {
    components: number;
    wires: number;
    segments: number;
    namedWires: number;
    labels: number;
  };
}

interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

function inside(x: number, y: number, box: Box): boolean {
  return x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY;
}

function endpointKey(x: number, y: number): string {
  return `${Math.round(x * 50)}:${Math.round(y * 50)}`;
}

function pointOnSegment(px: number, py: number, seg: SchSegment, eps = 0.05): boolean {
  const cross = (px - seg.x1) * (seg.y2 - seg.y1) - (py - seg.y1) * (seg.x2 - seg.x1);
  const length = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
  if (length < eps) return Math.hypot(px - seg.x1, py - seg.y1) < eps;
  if (Math.abs(cross) > eps * length) return false;
  const dot = (px - seg.x1) * (px - seg.x2) + (py - seg.y1) * (py - seg.y2);
  return dot <= eps * eps;
}

/**
 * 网络名一般挂在网络标识的短导线上，实际导线上的 NET 属性可能是空的。
 * 这里按端点重合和 T 型连接把导线并成一张图，再把网络名传播到同一组导线上。
 */
function resolveWireNets(wires: SchWire[]): void {
  const parent = wires.map((_, i) => i);
  const find = (i: number): number => {
    let root = i;
    while (parent[root] !== root) root = parent[root]!;
    while (parent[i] !== i) {
      const next = parent[i]!;
      parent[i] = root;
      i = next;
    }
    return root;
  };
  const union = (a: number, b: number): void => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  const byEndpoint = new Map<string, number>();
  wires.forEach((wire, i) => {
    for (const seg of wire.segments) {
      for (const [x, y] of [
        [seg.x1, seg.y1],
        [seg.x2, seg.y2],
      ] as Array<[number, number]>) {
        const key = endpointKey(x, y);
        const other = byEndpoint.get(key);
        if (other === undefined) byEndpoint.set(key, i);
        else union(i, other);
      }
    }
  });

  // T 型连接：一根导线的端点落在另一根导线的线段中间
  for (let i = 0; i < wires.length; i++) {
    for (const seg of wires[i]!.segments) {
      for (const [x, y] of [
        [seg.x1, seg.y1],
        [seg.x2, seg.y2],
      ] as Array<[number, number]>) {
        for (let j = 0; j < wires.length; j++) {
          if (i === j) continue;
          for (const other of wires[j]!.segments) {
            if (pointOnSegment(x, y, other)) {
              union(i, j);
              break;
            }
          }
        }
      }
    }
  }

  const netsByRoot = new Map<number, Set<string>>();
  wires.forEach((wire, i) => {
    if (!wire.net) return;
    const root = find(i);
    let set = netsByRoot.get(root);
    if (!set) {
      set = new Set();
      netsByRoot.set(root, set);
    }
    set.add(wire.net);
  });
  wires.forEach((wire, i) => {
    const set = netsByRoot.get(find(i));
    if (set && set.size === 1) wire.resolvedNet = [...set][0]!;
  });
}

export function buildSchematic(doc: Document): SchematicModel {
  const designators = new Map<string, string>();
  const deviceUuids = new Map<string, string>();
  const symbolUuids = new Map<string, string>();
  const globalNetNames = new Map<string, string>();
  const wires = new Map<string, SchWire>();

  for (const row of doc.records) {
    if (row.deleted || !row.inner || typeof row.inner !== "object") continue;
    const inner = row.inner as Record<string, unknown>;
    if (row.outer.type === "ATTR") {
      const parent = typeof inner.parentId === "string" ? inner.parentId : "";
      if (!parent) continue;
      if (inner.key === "Designator" && typeof inner.value === "string") designators.set(parent, inner.value);
      else if (inner.key === "Device" && typeof inner.value === "string") deviceUuids.set(parent, inner.value);
      else if (inner.key === "Symbol" && typeof inner.value === "string") symbolUuids.set(parent, inner.value);
      else if (inner.key === "Global Net Name" && typeof inner.value === "string") globalNetNames.set(parent, inner.value);
      else if (inner.key === "NET" && wires.has(parent) && typeof inner.value === "string") {
        const wire = wires.get(parent)!;
        wire.net = inner.value;
        const x = Number(inner.x);
        const y = Number(inner.y);
        if (Number.isFinite(x) && Number.isFinite(y)) wire.label = { x, y };
      }
    }
  }

  for (const row of doc.records) {
    if (row.deleted || !row.inner || typeof row.inner !== "object") continue;
    if (row.outer.type !== "WIRE") continue;
    const id = typeof row.outer.id === "string" ? row.outer.id : null;
    if (!id) continue;
    wires.set(id, { id, net: "", resolvedNet: "", label: null, segments: [] });
  }

  // NET 属性可能出现在 WIRE 之前，第二遍补网络名
  for (const row of doc.records) {
    if (row.deleted || !row.inner || typeof row.inner !== "object") continue;
    if (row.outer.type !== "ATTR") continue;
    const inner = row.inner as Record<string, unknown>;
    if (inner.key !== "NET") continue;
    const parent = typeof inner.parentId === "string" ? inner.parentId : "";
    const wire = wires.get(parent);
    if (!wire) continue;
    if (typeof inner.value === "string") wire.net = inner.value;
    const x = Number(inner.x);
    const y = Number(inner.y);
    if (Number.isFinite(x) && Number.isFinite(y)) wire.label = { x, y };
  }

  for (const row of doc.records) {
    if (row.deleted || !row.inner || typeof row.inner !== "object") continue;
    if (row.outer.type !== "LINE") continue;
    const inner = row.inner as Record<string, unknown>;
    const group = typeof inner.lineGroup === "string" ? inner.lineGroup : "";
    const wire = wires.get(group);
    if (!wire) continue;
    const x1 = Number(inner.startX);
    const y1 = Number(inner.startY);
    const x2 = Number(inner.endX);
    const y2 = Number(inner.endY);
    if (![x1, y1, x2, y2].every(Number.isFinite)) continue;
    wire.segments.push({ x1, y1, x2, y2 });
  }

  const components: SchComponent[] = [];
  for (const row of doc.records) {
    if (row.deleted || !row.inner || typeof row.inner !== "object") continue;
    if (row.outer.type !== "COMPONENT") continue;
    const inner = row.inner as Record<string, unknown>;
    const id = typeof row.outer.id === "string" ? row.outer.id : null;
    if (!id) continue;
    const designator = designators.get(id);
    if (!designator) continue; // 标题块、网络标识等没有位号
    const x = Number(inner.x);
    const y = Number(inner.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    components.push({
      id,
      designator,
      deviceUuid: deviceUuids.get(id) ?? "",
      symbolUuid: symbolUuids.get(id) ?? "",
      x,
      y,
      rotation: Number(inner.rotation ?? 0),
      mirror: inner.isMirror === true,
    });
  }

  components.sort((a, b) => a.designator.localeCompare(b.designator, "en"));

  const labels: Array<{ net: string; x: number; y: number }> = [];
  for (const row of doc.records) {
    if (row.deleted || row.outer.type !== "COMPONENT" || !row.inner || typeof row.inner !== "object") continue;
    const id = typeof row.outer.id === "string" ? row.outer.id : null;
    if (!id || designators.has(id)) continue;
    const net = globalNetNames.get(id);
    if (!net) continue;
    const inner = row.inner as Record<string, unknown>;
    const x = Number(inner.x);
    const y = Number(inner.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    labels.push({ net, x, y });
  }
  labels.sort((a, b) => a.net.localeCompare(b.net, "en") || a.x - b.x || a.y - b.y);

  const wireList = [...wires.values()].filter((w) => w.segments.length > 0);
  for (const wire of wireList) wire.segments.sort((a, b) => a.x1 - b.x1 || a.y1 - b.y1);
  wireList.sort((a, b) => a.id.localeCompare(b.id, "en"));
  resolveWireNets(wireList);

  return {
    components,
    byDesignator: new Map(components.map((c) => [c.designator, c])),
    wires: wireList,
    labels,
    stats: {
      components: components.length,
      wires: wireList.length,
      segments: wireList.reduce((n, w) => n + w.segments.length, 0),
      namedWires: wireList.filter((w) => w.net).length,
      labels: labels.length,
    },
  };
}

export interface SchematicPort {
  net: string;
  x: number;
  y: number;
}

export interface SchematicSlice {
  units: "10mil";
  bbox: [number, number, number, number];
  anchor: [number, number];
  margin: number;
  components: Array<{
    designator: string;
    deviceUuid: string;
    symbolUuid: string;
    x: number;
    y: number;
    rotation: number;
    mirror: boolean;
  }>;
  wires: Array<{ net: string; segments: SchSegment[] }>;
  labels: Array<{ net: string; x: number; y: number }>;
  ports: SchematicPort[];
  counts: {
    components: number;
    wires: number;
    segments: number;
    clippedSegments: number;
    labels: number;
    ports: number;
    missingComponents: number;
  };
  validation: {
    ok: boolean;
    missingDesignators: string[];
    checks: Array<{ name: string; ok: boolean; detail: string }>;
  };
}

/** Liang-Barsky：把线段裁到矩形内；返回 null 表示完全在外。 */
function clipSegment(seg: SchSegment, box: Box): SchSegment | null {
  let t0 = 0;
  let t1 = 1;
  const dx = seg.x2 - seg.x1;
  const dy = seg.y2 - seg.y1;
  const p = [-dx, dx, -dy, dy];
  const q = [seg.x1 - box.minX, box.maxX - seg.x1, seg.y1 - box.minY, box.maxY - seg.y1];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) {
      if (q[i]! < 0) return null;
      continue;
    }
    const r = q[i]! / p[i]!;
    if (p[i]! < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return null;
  }
  return {
    x1: seg.x1 + t0 * dx,
    y1: seg.y1 + t0 * dy,
    x2: seg.x1 + t1 * dx,
    y2: seg.y1 + t1 * dy,
  };
}

function onBoundary(x: number, y: number, box: Box): boolean {
  const eps = 0.001;
  return (
    Math.abs(x - box.minX) < eps ||
    Math.abs(x - box.maxX) < eps ||
    Math.abs(y - box.minY) < eps ||
    Math.abs(y - box.maxY) < eps
  );
}

function round(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export function extractSchematicSlice(
  model: SchematicModel,
  designators: string[],
  opts: { margin?: number; interfaceNets?: Set<string> } = {},
): SchematicSlice {
  const margin = opts.margin ?? 30;
  const selected = designators.map((d) => model.byDesignator.get(d)).filter((c): c is SchComponent => Boolean(c));
  const missingDesignators = designators.filter((d) => !model.byDesignator.has(d));
  if (selected.length === 0) {
    return {
      units: "10mil",
      bbox: [0, 0, 0, 0],
      anchor: [0, 0],
      margin,
      components: [],
      wires: [],
      labels: [],
      ports: [],
      counts: { components: 0, wires: 0, segments: 0, clippedSegments: 0, labels: 0, ports: 0, missingComponents: missingDesignators.length },
      validation: {
        ok: false,
        missingDesignators,
        checks: [{ name: "sch-components", ok: false, detail: "原理图里找不到选中的位号" }],
      },
    };
  }

  const minX = Math.min(...selected.map((c) => c.x));
  const minY = Math.min(...selected.map((c) => c.y));
  const maxX = Math.max(...selected.map((c) => c.x));
  const maxY = Math.max(...selected.map((c) => c.y));
  const anchor: [number, number] = [minX - margin, minY - margin];
  const width = maxX - minX + margin * 2;
  const height = maxY - minY + margin * 2;
  const box: Box = { minX: anchor[0], minY: anchor[1], maxX: anchor[0] + width, maxY: anchor[1] + height };

  const wires: Array<{ net: string; segments: SchSegment[] }> = [];
  const labels = model.labels
    .filter((l) => inside(l.x, l.y, box))
    .map((l) => ({ net: l.net, x: round(l.x - anchor[0]), y: round(l.y - anchor[1]) }));
  const portByNet = new Map<string, SchematicPort>();
  let clippedSegments = 0;

  // 全局网络标识本身就是模块对外的端口，优先用它的位置
  for (const label of labels) {
    if (!opts.interfaceNets?.has(label.net) || portByNet.has(label.net)) continue;
    portByNet.set(label.net, { net: label.net, x: label.x, y: label.y });
  }

  // 网络标识本身就是模块对外的端口，优先用它的位置
  for (const wire of model.wires) {
    const net = wire.resolvedNet || wire.net;
    if (!net || !opts.interfaceNets?.has(net) || !wire.label) continue;
    if (!inside(wire.label.x, wire.label.y, box)) continue;
    if (portByNet.has(net)) continue;
    portByNet.set(net, {
      net,
      x: round(wire.label.x - anchor[0]),
      y: round(wire.label.y - anchor[1]),
    });
  }

  for (const wire of model.wires) {
    const net = wire.resolvedNet || wire.net;
    const kept: SchSegment[] = [];
    for (const seg of wire.segments) {
      const clipped = clipSegment(seg, box);
      if (!clipped) continue;
      const same = clipped.x1 === seg.x1 && clipped.y1 === seg.y1 && clipped.x2 === seg.x2 && clipped.y2 === seg.y2;
      if (!same) clippedSegments += 1;
      if (Math.hypot(clipped.x2 - clipped.x1, clipped.y2 - clipped.y1) < 0.001) continue;
      kept.push(clipped);
      if (net && opts.interfaceNets?.has(net) && !portByNet.has(net)) {
        const endpoints: Array<[number, number]> = [];
        if (!inside(seg.x1, seg.y1, box)) endpoints.push([clipped.x1, clipped.y1]);
        if (!inside(seg.x2, seg.y2, box)) endpoints.push([clipped.x2, clipped.y2]);
        for (const [x, y] of endpoints) {
          if (!onBoundary(x, y, box)) continue;
          portByNet.set(net, { net, x: round(x - anchor[0]), y: round(y - anchor[1]) });
          break;
        }
      }
    }
    if (kept.length > 0) wires.push({ net, segments: kept });
  }
  const ports = [...portByNet.values()].sort((a, b) => a.net.localeCompare(b.net, "en"));

  const checks = [
    {
      name: "sch-components",
      ok: missingDesignators.length === 0,
      detail:
        missingDesignators.length === 0
          ? `${selected.length} 个位号在原理图里都有器件`
          : `原理图缺少位号：${missingDesignators.join(", ")}`,
    },
    {
      name: "sch-wires",
      ok: wires.length > 0,
      detail: `切片内导线 ${wires.length} 根，裁剪段 ${clippedSegments} 段`,
    },
    {
      name: "sch-ports",
      ok: (opts.interfaceNets?.size ?? 0) === 0 || ports.length > 0,
      detail: `接口端口 ${ports.length} 个`,
    },
  ];

  return {
    units: "10mil",
    bbox: [0, 0, round(width), round(height)],
    anchor: [round(anchor[0]), round(anchor[1])],
    margin,
    components: selected
      .map((c) => ({
        designator: c.designator,
        deviceUuid: c.deviceUuid,
        symbolUuid: c.symbolUuid,
        x: round(c.x - anchor[0]),
        y: round(c.y - anchor[1]),
        rotation: c.rotation,
        mirror: c.mirror,
      }))
      .sort((a, b) => a.designator.localeCompare(b.designator, "en")),
    wires: wires
      .map((w) => ({
        net: w.net,
        segments: w.segments.map((s) => ({
          x1: round(s.x1 - anchor[0]),
          y1: round(s.y1 - anchor[1]),
          x2: round(s.x2 - anchor[0]),
          y2: round(s.y2 - anchor[1]),
        })),
      }))
      .sort((a, b) => a.net.localeCompare(b.net, "en")),
    ports,
    labels,
    counts: {
      components: selected.length,
      wires: wires.length,
      segments: wires.reduce((n, w) => n + w.segments.length, 0),
      clippedSegments,
      labels: labels.length,
      ports: ports.length,
      missingComponents: missingDesignators.length,
    },
    validation: {
      ok: checks.every((c) => c.ok),
      missingDesignators,
      checks,
    },
  };
}
