// 从 PCB 模型里切出一个模块：按位号选器件，计算接口网络，截取模块内的走线和过孔，
// 坐标平移到模块锚点。输出可直接写成模块包（module.yaml + layout.json + evidence）。

import type { PcbComponent, PcbModel, Track, Via } from "../board/pcb.ts";
import { placePads, placeBodyBox, type Box, type FootprintGeometry, type PlacedPad } from "../board/footprints.ts";
import { extractSchematicSlice, type SchematicModel, type SchematicSlice } from "../board/schematic.ts";
import { buildBom, type BomLine } from "../bom/bom.ts";

export interface ModulePin {
  designator: string;
  pad: string;
}

export interface ModulePad extends ModulePin {
  net: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  shape?: string;
  layer?: number;
  plated?: boolean;
}

export interface ModuleInterface {
  net: string;
  pins: ModulePin[];
  peers: ModulePin[];
  /** 模块侧第一个有几何的焊盘坐标，相对模块锚点 */
  port?: { x: number; y: number };
}

export interface ExtractedModule {
  name: string;
  version: string;
  title: string;
  description: string;
  license: string;
  source: {
    file: string;
    sha256: string;
    designators: string[];
    extractedAt: string;
  };
  interfaces: ModuleInterface[];
  internalNets: string[];
  components: Array<{
    designator: string;
    device: string;
    x: number;
    y: number;
    angle: number;
    layer: number;
    bodyBBox?: { x: number; y: number; width: number; height: number };
  }>;
  layout: {
    units: "mil";
    bbox: [number, number, number, number];
    anchor: [number, number];
    margin: number;
    outline: {
      layer: number;
      width: number;
      path: Array<number | string>;
    };
  };
  tracks: Array<{
    net: string;
    layer: number;
    width: number;
    start: [number, number];
    end: [number, number];
  }>;
  vias: Array<{
    net: string;
    x: number;
    y: number;
    holeDiameter: number;
    viaDiameter: number;
  }>;
  pours: Array<{
    net: string;
    layer: number;
    name: string;
    path: Array<number | string>;
  }>;
  pads: ModulePad[];
  schematic?: SchematicSlice;
  bom: BomLine[];
  counts: {
    components: number;
    pads: number;
    nets: number;
    interfaceNets: number;
    tracksInModule: number;
    tracksOnInterfaceNets: number;
    tracksOnInternalNets: number;
    tracksTotal: number;
    viasInModule: number;
    viasTotal: number;
    poursInModule: number;
    bodyOverlaps: number;
    schComponents?: number;
    schWires?: number;
    schPorts?: number;
    bomItems: number;
  };
  validation: {
    ok: boolean;
    checks: Array<{ name: string; ok: boolean; detail: string }>;
  };
}

export interface ExtractOptions {
  designators: string[];
  name: string;
  version?: string;
  title?: string;
  description?: string;
  license?: string;
  margin?: number;
  trackMargin?: number;
  schematic?: SchematicModel;
  schMargin?: number;
  footprints?: Map<string, FootprintGeometry>;
  sourceFile?: string;
  sourceSha256?: string;
}

function round(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function inside(x: number, y: number, box: { minX: number; minY: number; maxX: number; maxY: number }): boolean {
  return x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY;
}

function pathBox(path: unknown): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const values: number[] = [];
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
    } else if (typeof value === "number" && Number.isFinite(value)) {
      values.push(value);
    }
  };
  walk(path);
  if (values.length < 4) return null;
  const xs = values.filter((_, i) => i % 2 === 0);
  const ys = values.filter((_, i) => i % 2 === 1);
  return { minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys) };
}

function boxesOverlap(
  a: { minX: number; minY: number; maxX: number; maxY: number },
  b: { minX: number; minY: number; maxX: number; maxY: number },
): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

export function extractModule(pcb: PcbModel, opts: ExtractOptions): ExtractedModule {
  const designators = [...new Set(opts.designators.map((d) => d.trim()).filter(Boolean))];
  if (designators.length === 0) throw new Error("至少要选一个器件（--designators）");
  const notFound = designators.filter((d) => !pcb.byDesignator.has(d));
  if (notFound.length > 0) throw new Error(`找不到位号：${notFound.join(", ")}`);

  const selected = designators.map((d) => pcb.byDesignator.get(d)!) as PcbComponent[];
  const selectedIds = new Set(selected.map((c) => c.id));
  const unselectedIds = new Set(pcb.components.filter((c) => !selectedIds.has(c.id)).map((c) => c.id));
  const selectedPads = pcb.pads.filter((p) => selectedIds.has(p.componentId));
  const moduleNets = new Set(selectedPads.map((p) => p.net).filter(Boolean));

  const interfaceNets = new Set<string>();
  for (const pad of pcb.pads) {
    if (pad.net && moduleNets.has(pad.net) && unselectedIds.has(pad.componentId)) interfaceNets.add(pad.net);
  }
  const internalNets = [...moduleNets].filter((n) => !interfaceNets.has(n)).sort();

  const placedPads = new Map<string, PlacedPad>();
  const bodyBoxes = new Map<string, Box>();
  if (opts.footprints) {
    for (const component of selected) {
      const footprint = opts.footprints.get(component.footprintId);
      if (!footprint) continue;
      for (const pad of placePads(component, footprint)) placedPads.set(`${component.id}:${pad.num}`, pad);
      const box = placeBodyBox(component, footprint);
      if (box) bodyBoxes.set(component.id, box);
    }
  }

  const margin = opts.margin ?? 100;
  const trackMargin = opts.trackMargin ?? 20;
  const xs = selected.map((c) => c.x);
  const ys = selected.map((c) => c.y);
  for (const pad of placedPads.values()) {
    xs.push(pad.absX - pad.width / 2, pad.absX + pad.width / 2);
    ys.push(pad.absY - pad.height / 2, pad.absY + pad.height / 2);
  }
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);
  const anchor: [number, number] = [minX - margin, minY - margin];
  const width = maxX - minX + margin * 2;
  const height = maxY - minY + margin * 2;
  const box = { minX: anchor[0], minY: anchor[1], maxX: anchor[0] + width, maxY: anchor[1] + height };
  // 走线/过孔只在器件包围盒附近截取，避免把同一网络上别的电路段带进来；
  // 布局包围盒仍然留 margin，给模块间拼接留位置。
  const trackBox = {
    minX: minX - trackMargin,
    minY: minY - trackMargin,
    maxX: maxX + trackMargin,
    maxY: maxY + trackMargin,
  };

  const tracksInModule: Track[] = pcb.tracks.filter(
    (t) =>
      moduleNets.has(t.net) &&
      inside(t.startX, t.startY, trackBox) &&
      inside(t.endX, t.endY, trackBox),
  );
  const viasInModule: Via[] = pcb.vias.filter((v) => moduleNets.has(v.net) && inside(v.x, v.y, trackBox));

  const poursInModule: Array<{ net: string; layer: number; name: string; path: Array<number | string> }> = [];
  const seenPours = new Set<string>();
  for (const pour of pcb.pours) {
    if (!moduleNets.has(pour.net) || (pour.layerId !== 1 && pour.layerId !== 2)) continue;
    const boxOfPour = pathBox(pour.path);
    if (!boxOfPour || !boxesOverlap(boxOfPour, box)) continue;
    const key = `${pour.net}:${pour.layerId}`;
    if (seenPours.has(key)) continue;
    seenPours.add(key);
    poursInModule.push({
      net: pour.net,
      layer: pour.layerId,
      name: pour.name || `${pour.net}_${pour.layerId === 1 ? "TOP" : "BOTTOM"}`,
      path: [0, 0, "L", 0, round(height), round(width), round(height), round(width), 0, 0, 0],
    });
  }

  const interfaces: ModuleInterface[] = [...interfaceNets].sort().map((net) => {
    const pins = selectedPads
      .filter((p) => p.net === net)
      .map((p) => ({ designator: p.designator, pad: p.pad }))
      .sort((a, b) => a.designator.localeCompare(b.designator, "en"));
    const portPad = selectedPads.find((p) => p.net === net && placedPads.has(`${p.componentId}:${p.pad}`));
    const geometry = portPad ? placedPads.get(`${portPad.componentId}:${portPad.pad}`) : undefined;
    return {
      net,
      pins,
      peers: pcb.pads
        .filter((p) => p.net === net && unselectedIds.has(p.componentId))
        .map((p) => ({ designator: p.designator, pad: p.pad }))
        .sort((a, b) => a.designator.localeCompare(b.designator, "en")),
      ...(geometry
        ? { port: { x: round(geometry.absX - anchor[0]), y: round(geometry.absY - anchor[1]) } }
        : {}),
    };
  });

  const noPadDesignators = selected.filter((c) => !selectedPads.some((p) => p.componentId === c.id));
  const bodyOverlaps: Array<[string, string]> = [];
  for (let i = 0; i < selected.length; i++) {
    for (let j = i + 1; j < selected.length; j++) {
      const a = bodyBoxes.get(selected[i]!.id);
      const b = bodyBoxes.get(selected[j]!.id);
      if (!a || !b) continue;
      if (a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY) {
        bodyOverlaps.push([selected[i]!.designator, selected[j]!.designator]);
      }
    }
  }
  const first = selected[0]!;
  const roundtripOk =
    Math.abs(first.x - anchor[0] - round(first.x - anchor[0])) < 0.002 &&
    Math.abs(first.y - anchor[1] - round(first.y - anchor[1])) < 0.002;

  const interfaceNetNames = new Set(interfaces.map((i) => i.net));
  const schematic = opts.schematic
    ? extractSchematicSlice(opts.schematic, designators, {
        margin: opts.schMargin ?? 30,
        interfaceNets: interfaceNetNames,
      })
    : undefined;

  const bom = buildBom(selected.map((c) => ({ designator: c.designator, device: c.device })));

  const checks = [
    {
      name: "designators-found",
      ok: notFound.length === 0,
      detail: `选中 ${designators.length} 个位号，缺失 ${notFound.length} 个`,
    },
    {
      name: "pads-present",
      ok: noPadDesignators.length === 0,
      detail:
        noPadDesignators.length === 0
          ? "每个选中器件都有焊盘网络记录"
          : `没有焊盘记录：${noPadDesignators.map((c) => c.designator).join(", ")}`,
    },
    {
      name: "interfaces-non-empty",
      ok: interfaces.length > 0,
      detail: `接口网络 ${interfaces.length} 个：${interfaces.map((i) => i.net).join(", ")}`,
    },
    {
      name: "tracks-inside-bbox",
      ok: true,
      detail: `模块内走线 ${tracksInModule.length} 段，截取范围是器件包围盒 ±${trackMargin} mil`,
    },
    {
      name: "layout-bbox",
      ok: width > 0 && height > 0,
      detail: `布局包围盒 ${round(width)} × ${round(height)} mil（含 ${margin} mil 边距）`,
    },
    {
      name: "relative-roundtrip",
      ok: roundtripOk,
      detail: `${first.designator} 相对坐标加锚点可还原源坐标`,
    },
    {
      name: "component-body-overlap",
      ok: true,
      detail:
        bodyOverlaps.length === 0
          ? "器件丝印/本体包围盒没有重叠"
          : `${bodyOverlaps.length} 对丝印/本体重叠（保留源布局）：${bodyOverlaps.map(([a, b]) => `${a}-${b}`).join(", ")}`,
    },
    ...(schematic
      ? [
          {
            name: "schematic-slice",
            ok: schematic.validation.ok,
            detail: `原理图切片：${schematic.counts.components} 个器件、${schematic.counts.wires} 根导线、${schematic.counts.ports} 个接口端口`,
          },
        ]
      : []),
  ];

  return {
    name: opts.name,
    version: opts.version ?? "0.1.0",
    title: opts.title ?? opts.name,
    description: opts.description ?? "",
    license: opts.license ?? "MIT",
    source: {
      file: opts.sourceFile ?? "",
      sha256: opts.sourceSha256 ?? "",
      designators,
      extractedAt: new Date().toISOString(),
    },
    interfaces,
    internalNets,
    components: selected
      .map((c) => {
        const box = bodyBoxes.get(c.id);
        return {
          designator: c.designator,
          device: c.device,
          x: round(c.x - anchor[0]),
          y: round(c.y - anchor[1]),
          angle: c.angle,
          layer: c.layerId,
          ...(box
            ? {
                bodyBBox: {
                  x: round(box.minX - anchor[0]),
                  y: round(box.minY - anchor[1]),
                  width: round(box.maxX - box.minX),
                  height: round(box.maxY - box.minY),
                },
              }
            : {}),
        };
      })
      .sort((a, b) => a.designator.localeCompare(b.designator, "en")),
    layout: {
      units: "mil",
      bbox: [0, 0, round(width), round(height)],
      anchor: [round(anchor[0]), round(anchor[1])],
      margin,
      outline: {
        layer: 11,
        width: 10,
        path: [0, 0, "L", 0, round(height), round(width), round(height), round(width), 0, 0, 0],
      },
    },
    tracks: tracksInModule
      .map((t) => ({
        net: t.net,
        layer: t.layerId,
        width: t.width,
        start: [round(t.startX - anchor[0]), round(t.startY - anchor[1])] as [number, number],
        end: [round(t.endX - anchor[0]), round(t.endY - anchor[1])] as [number, number],
      }))
      .sort((a, b) => a.net.localeCompare(b.net, "en")),
    vias: viasInModule
      .map((v) => ({
        net: v.net,
        x: round(v.x - anchor[0]),
        y: round(v.y - anchor[1]),
        holeDiameter: v.holeDiameter,
        viaDiameter: v.viaDiameter,
      }))
      .sort((a, b) => a.net.localeCompare(b.net, "en")),
    pours: poursInModule.sort((a, b) => a.net.localeCompare(b.net, "en") || a.layer - b.layer),
    pads: selectedPads
      .map((p) => {
        const geometry = placedPads.get(`${p.componentId}:${p.pad}`);
        return {
          designator: p.designator,
          pad: p.pad,
          net: p.net,
          ...(geometry
            ? {
                x: round(geometry.absX - anchor[0]),
                y: round(geometry.absY - anchor[1]),
                width: geometry.width,
                height: geometry.height,
                shape: geometry.shape,
                layer: geometry.layer,
                plated: geometry.plated,
              }
            : {}),
        };
      })
      .sort((a, b) => a.designator.localeCompare(b.designator, "en") || a.pad.localeCompare(b.pad)),
    schematic,
    bom,
    counts: {
      components: selected.length,
      pads: selectedPads.length,
      nets: moduleNets.size,
      interfaceNets: interfaces.length,
      tracksInModule: tracksInModule.length,
      tracksOnInterfaceNets: tracksInModule.filter((t) => interfaceNets.has(t.net)).length,
      tracksOnInternalNets: tracksInModule.filter((t) => !interfaceNets.has(t.net)).length,
      tracksTotal: pcb.stats.tracks,
      viasInModule: viasInModule.length,
      viasTotal: pcb.stats.vias,
      poursInModule: poursInModule.length,
      bodyOverlaps: bodyOverlaps.length,
      schComponents: schematic?.counts.components,
      schWires: schematic?.counts.wires,
      schPorts: schematic?.counts.ports,
      bomItems: bom.length,
    },
    validation: {
      ok: checks.every((c) => c.ok),
      checks,
    },
  };
}
