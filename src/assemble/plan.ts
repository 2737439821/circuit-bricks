// 读取装配计划 board.yaml：目标工程 + 模块列表 + 每个模块的放置位置。

import { readFileSync } from "node:fs";
import { parse as parseYaml } from "yaml";

export interface BoardModule {
  /** 个人库里 CBB 的固定名称 */
  cbb: string;
  /** 原理图放置位置，单位 10 mil */
  at: [number, number];
}

export interface BoardPlan {
  schema: string;
  name: string;
  /** 目标云端工程 UUID */
  project: string;
  modules: BoardModule[];
}

export function readBoardPlan(file: string): BoardPlan {
  const raw = parseYaml(readFileSync(file, "utf8")) as Record<string, unknown>;
  if (!raw || typeof raw !== "object") throw new Error("board.yaml 不是对象");
  const project = typeof raw.project === "string" ? raw.project.trim() : "";
  if (!project) throw new Error("board.yaml 缺少 project（目标工程 UUID）");
  if (!Array.isArray(raw.modules) || raw.modules.length === 0) throw new Error("board.yaml 缺少 modules");

  const seen = new Set<string>();
  const modules: BoardModule[] = raw.modules.map((item, index) => {
    if (!item || typeof item !== "object") throw new Error(`modules[${index}] 不是对象`);
    const m = item as Record<string, unknown>;
    const cbb = typeof m.cbb === "string" ? m.cbb.trim() : "";
    if (!cbb) throw new Error(`modules[${index}] 缺少 cbb`);
    if (seen.has(cbb)) throw new Error(`模块重复：${cbb}`);
    seen.add(cbb);
    if (!Array.isArray(m.at) || m.at.length !== 2 || !m.at.every((v) => typeof v === "number" && Number.isFinite(v))) {
      throw new Error(`modules[${index}].at 必须是两个数字`);
    }
    return { cbb, at: [Number(m.at[0]), Number(m.at[1])] };
  });

  return {
    schema: typeof raw.schema === "string" ? raw.schema : "circuitbricks/board/v0",
    name: typeof raw.name === "string" && raw.name ? raw.name : "board",
    project,
    modules,
  };
}
