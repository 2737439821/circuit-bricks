// 从 PCB 文档建立板级模型：器件、焊盘网络、走线、过孔、覆铜。
// v0 只依赖记录正文，不打开 EDA；坐标单位是 mil。

import { idArray, type Document } from "../eprj3/records.ts";

export interface PcbComponent {
  id: string;
  designator: string;
  device: string;
  footprintId: string;
  x: number;
  y: number;
  angle: number;
  layerId: number;
  locked: boolean;
}

export interface PadNet {
  componentId: string;
  designator: string;
  pad: string;
  net: string;
}

export interface Track {
  net: string;
  layerId: number;
  width: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  locked: boolean;
}

export interface Via {
  net: string;
  x: number;
  y: number;
  holeDiameter: number;
  viaDiameter: number;
  viaType: string;
}

export interface Pour {
  net: string;
  layerId: number;
  name: string;
  path: unknown;
}

export interface PcbModel {
  components: PcbComponent[];
  byDesignator: Map<string, PcbComponent>;
  pads: PadNet[];
  nets: string[];
  tracks: Track[];
  vias: Via[];
  pours: Pour[];
  stats: {
    components: number;
    pads: number;
    nets: number;
    tracks: number;
    vias: number;
    pours: number;
    zeroLengthTracks: number;
  };
}

function parseDeviceName(value: unknown): string {
  if (typeof value !== "string" || !value) return "";
  try {
    const parsed = JSON.parse(value) as { name?: string };
    return typeof parsed.name === "string" ? parsed.name : value;
  } catch {
    return value;
  }
}

export function buildPcb(doc: Document): PcbModel {
  const components: PcbComponent[] = [];
  const designatorByParent = new Map<string, string>();
  const footprintByParent = new Map<string, string>();

  for (const row of doc.records) {
    if (row.deleted || !row.inner || typeof row.inner !== "object") continue;
    const inner = row.inner as Record<string, unknown>;
    if (row.outer.type === "ATTR") {
      const parent = typeof inner.parentId === "string" ? inner.parentId : "";
      if (!parent) continue;
      if (inner.key === "Designator" && typeof inner.value === "string") {
        designatorByParent.set(parent, inner.value);
      } else if (inner.key === "Footprint" && typeof inner.value === "string") {
        footprintByParent.set(parent, inner.value);
      }
    }
  }

  for (const row of doc.records) {
    if (row.deleted || !row.inner || typeof row.inner !== "object") continue;
    if (row.outer.type !== "COMPONENT") continue;
    const inner = row.inner as Record<string, unknown>;
    const id = typeof row.outer.id === "string" ? row.outer.id : null;
    if (!id) continue;
    const attrs = (inner.attrs ?? {}) as Record<string, unknown>;
    const x = Number(inner.x);
    const y = Number(inner.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    components.push({
      id,
      designator: designatorByParent.get(id) ?? id,
      device: parseDeviceName(attrs.DeviceName),
      footprintId: footprintByParent.get(id) ?? "",
      x,
      y,
      angle: Number(inner.angle ?? 0),
      layerId: Number(inner.layerId ?? 1),
      locked: inner.locked === true,
    });
  }

  const designatorById = new Map(components.map((c) => [c.id, c.designator]));

  const pads: PadNet[] = [];
  const nets = new Set<string>();
  const tracks: Track[] = [];
  const vias: Via[] = [];
  const pours: Pour[] = [];
  let zeroLengthTracks = 0;

  for (const row of doc.records) {
    if (row.deleted || !row.inner || typeof row.inner !== "object") continue;
    const inner = row.inner as Record<string, unknown>;
    switch (row.outer.type) {
      case "NET": {
        const id = idArray(row.outer.id);
        if (id && id.length >= 2) nets.add(id[1]!);
        break;
      }
      case "PAD_NET": {
        const id = idArray(row.outer.id);
        if (!id || id.length < 3) break;
        const componentId = id[1]!;
        const pad = id[2]!;
        const net = typeof inner.padNet === "string" ? inner.padNet : "";
        pads.push({
          componentId,
          designator: designatorById.get(componentId) ?? componentId,
          pad,
          net,
        });
        if (net) nets.add(net);
        break;
      }
      case "LINE": {
        const net = typeof inner.netName === "string" ? inner.netName : "";
        const startX = Number(inner.startX);
        const startY = Number(inner.startY);
        const endX = Number(inner.endX);
        const endY = Number(inner.endY);
        if (![startX, startY, endX, endY].every(Number.isFinite)) break;
        const width = Number(inner.width ?? 0);
        const track: Track = {
          net,
          layerId: Number(inner.layerId ?? 1),
          width,
          startX,
          startY,
          endX,
          endY,
          locked: inner.locked === true,
        };
        if (Math.hypot(endX - startX, endY - startY) < 0.1) zeroLengthTracks += 1;
        tracks.push(track);
        break;
      }
      case "VIA": {
        const x = Number(inner.centerX);
        const y = Number(inner.centerY);
        if (!Number.isFinite(x) || !Number.isFinite(y)) break;
        vias.push({
          net: typeof inner.netName === "string" ? inner.netName : "",
          x,
          y,
          holeDiameter: Number(inner.holeDiameter ?? 0),
          viaDiameter: Number(inner.viaDiameter ?? 0),
          viaType: typeof inner.viaType === "string" ? inner.viaType : "",
        });
        break;
      }
      case "POUR": {
        pours.push({
          net: typeof inner.netName === "string" ? inner.netName : "",
          layerId: Number(inner.layerId ?? 1),
          name: typeof inner.name === "string" ? inner.name : "",
          path: inner.path,
        });
        break;
      }
      default:
        break;
    }
  }

  components.sort((a, b) => a.designator.localeCompare(b.designator, "en"));
  pads.sort((a, b) => a.designator.localeCompare(b.designator, "en") || a.pad.localeCompare(b.pad));

  return {
    components,
    byDesignator: new Map(components.map((c) => [c.designator, c])),
    pads,
    nets: [...nets].sort(),
    tracks,
    vias,
    pours,
    stats: {
      components: components.length,
      pads: pads.length,
      nets: nets.size,
      tracks: tracks.length,
      vias: vias.length,
      pours: pours.length,
      zeroLengthTracks,
    },
  };
}
