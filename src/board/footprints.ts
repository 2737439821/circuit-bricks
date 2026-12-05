// 从 FOOTPRINT 文档读焊盘几何，并按器件坐标/角度算出绝对位置。
// v0 只处理顶层器件；底层的镜像规则等有真实样例再补。

import type { Document } from "../eprj3/records.ts";

export interface FootprintPad {
  num: string;
  x: number;
  y: number;
  width: number;
  height: number;
  shape: string;
  layer: number;
  plated: boolean;
  holeDiameter: number;
  padAngle: number;
}

export interface FootprintGeometry {
  uuid: string;
  pads: FootprintPad[];
}

export interface PlacedPad extends FootprintPad {
  absX: number;
  absY: number;
}

function num(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function buildFootprints(documents: Document[]): Map<string, FootprintGeometry> {
  const out = new Map<string, FootprintGeometry>();
  for (const doc of documents) {
    const head = (doc.head ?? {}) as { docType?: string; uuid?: string };
    if (head.docType !== "FOOTPRINT" || !head.uuid) continue;
    const pads: FootprintPad[] = [];
    for (const row of doc.records) {
      if (row.deleted || row.outer.type !== "PAD" || !row.inner || typeof row.inner !== "object") continue;
      const p = row.inner as Record<string, unknown>;
      const def = (Array.isArray(p.defaultPad) ? p.defaultPad[0] : p.defaultPad) as Record<string, unknown> | undefined;
      const hole = (p.hole ?? {}) as Record<string, unknown>;
      pads.push({
        num: str(p.num),
        x: num(p.centerX),
        y: num(p.centerY),
        width: num(def?.width),
        height: num(def?.height),
        shape: str(def?.padType, "RECT"),
        layer: num(p.layerId, 1),
        plated: p.plated !== false,
        holeDiameter: num(hole.width),
        padAngle: num(p.padAngle),
      });
    }
    if (pads.length > 0) out.set(head.uuid, { uuid: head.uuid, pads });
  }
  return out;
}

export function placePads(
  component: { x: number; y: number; angle: number; layerId?: number },
  footprint: FootprintGeometry,
): PlacedPad[] {
  const rad = (component.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return footprint.pads.map((pad) => ({
    ...pad,
    absX: round(component.x + pad.x * cos - pad.y * sin),
    absY: round(component.y + pad.x * sin + pad.y * cos),
  }));
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
