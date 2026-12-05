// 从器件清单生成 BOM：按器件名分组，尽量从器件名尾部解析嘉立创料号（_C12345）。
// v0 只做确定性整理，不查询库存、不补厂商料号。

export interface BomLine {
  designators: string[];
  quantity: number;
  device: string;
  lcsc: string;
}

function parseLcsc(device: string): string {
  const match = device.match(/_C(\d+)$/);
  return match ? `C${match[1]}` : "";
}

export function buildBom(components: Array<{ designator: string; device: string }>): BomLine[] {
  const byDevice = new Map<string, BomLine>();
  for (const c of components) {
    const device = c.device || "UNKNOWN";
    let line = byDevice.get(device);
    if (!line) {
      line = { designators: [], quantity: 0, device, lcsc: parseLcsc(device) };
      byDevice.set(device, line);
    }
    line.designators.push(c.designator);
  }
  const lines = [...byDevice.values()];
  for (const line of lines) {
    line.designators.sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    line.quantity = line.designators.length;
  }
  lines.sort((a, b) => a.designators[0]!.localeCompare(b.designators[0]!, "en", { numeric: true }));
  return lines;
}

export function bomCsv(lines: BomLine[]): string {
  const header = "Designator,Qty,Device,LCSC";
  const rows = lines.map((l) => [l.designators.join(" "), String(l.quantity), csvCell(l.device), l.lcsc].join(","));
  return [header, ...rows].join("\n") + "\n";
}

function csvCell(value: string): string {
  return /[",\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}
