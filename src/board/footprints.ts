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
  /** 丝印/本体包围盒（footprint 局部坐标） */
  bodyBBox?: { minX: number; minY: number; maxX: number; maxY: number };
}

export interface PlacedPad extends FootprintPad {
  absX: number;
  absY: number;
}

export interface Box {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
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
    let shapeBox: { minX: number; minY: number; maxX: number; maxY: number } | undefined;
    let silkBox: { minX: number; minY: number; maxX: number; maxY: number } | undefined;
    for (const row of doc.records) {
      if (row.deleted || !row.inner || typeof row.inner !== "object") continue;
      const p = row.inner as Record<string, unknown>;
      if ((row.outer.type === "POLY" || row.outer.type === "FILL") && (p.layerId === 3 || p.layerId === 4 || p.layerId === 48)) {
        const values: number[] = [];
        const walk = (value: unknown): void => {
          if (Array.isArray(value)) {
            for (const item of value) walk(item);
          } else if (typeof value === "number" && Number.isFinite(value)) {
            values.push(value);
          }
        };
        walk(p.path);
        if (values.length >= 4) {
          const xs = values.filter((_, i) => i % 2 === 0);
          const ys = values.filter((_, i) => i % 2 === 1);
          const next = { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
          if (p.layerId === 48) {
            shapeBox = shapeBox
              ? {
                  minX: Math.min(shapeBox.minX, next.minX),
                  minY: Math.min(shapeBox.minY, next.minY),
                  maxX: Math.max(shapeBox.maxX, next.maxX),
                  maxY: Math.max(shapeBox.maxY, next.maxY),
                }
              : next;
          } else {
            silkBox = silkBox
              ? {
                  minX: Math.min(silkBox.minX, next.minX),
                  minY: Math.min(silkBox.minY, next.minY),
                  maxX: Math.max(silkBox.maxX, next.maxX),
                  maxY: Math.max(silkBox.maxY, next.maxY),
                }
              : next;
          }
        }
        continue;
      }
      if (row.outer.type !== "PAD") continue;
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
    const body = shapeBox ?? silkBox;
    if (pads.length > 0 || body) out.set(head.uuid, { uuid: head.uuid, pads, bodyBBox: body });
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

/** 丝印本体包围盒；没有丝印时退回焊盘包围盒。返回器件旋转后的绝对包围盒。 */
export function placeBodyBox(
  component: { x: number; y: number; angle: number; layerId?: number },
  footprint: FootprintGeometry,
): Box | null {
  let local: Box | null = footprint.bodyBBox
    ? { ...footprint.bodyBBox }
    : null;
  if (!local && footprint.pads.length > 0) {
    const xs: number[] = [];
    const ys: number[] = [];
    for (const pad of footprint.pads) {
      xs.push(pad.x - pad.width / 2, pad.x + pad.width / 2);
      ys.push(pad.y - pad.height / 2, pad.y + pad.height / 2);
    }
    local = { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
  }
  if (!local) return null;
  const rad = (component.angle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners: Array<[number, number]> = [
    [local.minX, local.minY],
    [local.minX, local.maxY],
    [local.maxX, local.minY],
    [local.maxX, local.maxY],
  ];
  const placed = corners.map(([x, y]) => [component.x + x * cos - y * sin, component.y + x * sin + y * cos] as const);
  return {
    minX: round(Math.min(...placed.map((p) => p[0]))),
    minY: round(Math.min(...placed.map((p) => p[1]))),
    maxX: round(Math.max(...placed.map((p) => p[0]))),
    maxY: round(Math.max(...placed.map((p) => p[1]))),
  };
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}
