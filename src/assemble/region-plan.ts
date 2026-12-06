// 区域化布局规划：按模块本体尺寸 + 间距分配 region，连接器模块贴板边。
// v0 只做单行打包（左贴边、自由、右贴边），不旋转、不缩放。

export type BoardEdge = "left" | "right" | "top" | "bottom";

export interface RegionModuleInput {
  name: string;
  /** 模块本体包围盒尺寸，mil */
  width: number;
  height: number;
  /** 模块对外接口贴哪条板边；不填表示内部模块 */
  edge?: BoardEdge;
}

export interface RegionPlacement {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  edge?: BoardEdge;
}

export interface RegionPlan {
  width: number;
  height: number;
  gap: number;
  margin: number;
  modules: RegionPlacement[];
  area: number;
  /** 模块面积 / 板面积 */
  utilization: number;
}

export interface RegionPlanOptions {
  gap?: number;
  margin?: number;
}

function overlap(a: RegionPlacement, b: RegionPlacement, gap: number): boolean {
  return (
    a.x < b.x + b.w + gap &&
    a.x + a.w + gap > b.x &&
    a.y < b.y + b.h + gap &&
    a.y + a.h + gap > b.y
  );
}

export function planRegions(modules: RegionModuleInput[], opts: RegionPlanOptions = {}): RegionPlan {
  const gap = opts.gap ?? 100;
  const margin = opts.margin ?? 100;
  if (modules.length === 0) throw new Error("没有模块");
  for (const m of modules) {
    if (!(m.width > 0) || !(m.height > 0)) throw new Error(`模块尺寸非法：${m.name}`);
    if (m.edge && m.edge !== "left" && m.edge !== "right") {
      throw new Error(`v0 只支持左右贴边：${m.name} edge=${m.edge}`);
    }
  }

  const left = modules.filter((m) => m.edge === "left");
  const right = modules.filter((m) => m.edge === "right");
  const free = modules.filter((m) => !m.edge);
  const ordered = [...left, ...free, ...right];
  if (left.length > 1 || right.length > 1) throw new Error("v0 每一边最多一个贴边模块");

  const innerWidth = ordered.reduce((sum, m) => sum + m.width, 0) + gap * (ordered.length - 1);
  const innerHeight = Math.max(...ordered.map((m) => m.height));
  // 贴边模块所在的那条边不留 margin，让连接器真正贴到板框
  const leftMargin = left.length > 0 ? 0 : margin;
  const rightMargin = right.length > 0 ? 0 : margin;
  const width = innerWidth + leftMargin + rightMargin;
  const height = innerHeight + margin * 2;

  const modulesPlaced: RegionPlacement[] = [];
  let cursor = leftMargin;
  for (const m of ordered) {
    const x = m.edge === "left" ? 0 : m.edge === "right" ? width - m.width : cursor;
    const y = margin + (innerHeight - m.height) / 2;
    modulesPlaced.push({ name: m.name, x, y, w: m.width, h: m.height, ...(m.edge ? { edge: m.edge } : {}) });
    cursor += m.width + gap;
  }

  for (let i = 0; i < modulesPlaced.length; i++) {
    for (let j = i + 1; j < modulesPlaced.length; j++) {
      if (overlap(modulesPlaced[i]!, modulesPlaced[j]!, 0)) {
        throw new Error(`区域重叠：${modulesPlaced[i]!.name} / ${modulesPlaced[j]!.name}`);
      }
    }
  }

  const area = width * height;
  const moduleArea = modules.reduce((sum, m) => sum + m.width * m.height, 0);
  return { width, height, gap, margin, modules: modulesPlaced, area, utilization: moduleArea / area };
}
