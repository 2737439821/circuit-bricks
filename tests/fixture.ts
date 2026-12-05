// 合成一小块测试板：三个器件、三张网络、四段走线、一个模块内过孔和一个模块外过孔。
// 不依赖任何真实工程文件，避免把用户的设计或账号信息带进仓库。

export function line(outer: unknown, inner: unknown): string {
  return `${JSON.stringify(outer)}||${JSON.stringify(inner)}|`;
}

export function deleted(outer: unknown): string {
  return `${JSON.stringify(outer)}|||`;
}

export function miniPcb(): string {
  const rows: string[] = [];
  rows.push(line({ type: "DOCHEAD", ticket: 1 }, { docType: "PCB" }));
  rows.push(line({ type: "META", id: "META", ticket: 2 }, { title: "MiniBoard" }));

  const components = [
    { id: "u1", designator: "U1", device: "TEST-CHIP", x: 100, y: 100, angle: 0 },
    { id: "r1", designator: "R1", device: "R0603", x: 200, y: 100, angle: 90 },
    { id: "c1", designator: "C1", device: "C0603", x: 300, y: 100, angle: 0 },
  ];
  for (const c of components) {
    rows.push(
      line(
        { type: "COMPONENT", ticket: 10, id: c.id },
        {
          x: c.x,
          y: c.y,
          angle: c.angle,
          layerId: 1,
          locked: false,
          attrs: { DeviceName: JSON.stringify({ name: c.device, uuid: `dev-${c.id}` }) },
        },
      ),
    );
    rows.push(line({ type: "ATTR", ticket: 11, id: `${c.id}-des` }, { parentId: c.id, key: "Designator", value: c.designator }));
    rows.push(line({ type: "ATTR", ticket: 12, id: `${c.id}-fp` }, { parentId: c.id, key: "Footprint", value: `fp-${c.id}` }));
  }

  const nets = ["VIN", "GND", "MID"];
  for (const net of nets) rows.push(line({ type: "NET", ticket: 20, id: JSON.stringify(["NET", net]) }, { netType: null }));

  const pads: Array<[string, string, string, string]> = [
    ["u1", "1", "p1", "VIN"],
    ["u1", "2", "p2", "GND"],
    ["r1", "1", "p3", "VIN"],
    ["r1", "2", "p4", "MID"],
    ["c1", "1", "p5", "MID"],
    ["c1", "2", "p6", "GND"],
  ];
  for (const [comp, num, padId, net] of pads) {
    rows.push(
      line(
        { type: "PAD_NET", ticket: 30, id: JSON.stringify(["PAD_NET", comp, num, padId]) },
        { padNet: net, padLen: null, propagationDelay: null, attrsMap: {} },
      ),
    );
  }

  const tracks: Array<[string, number, number, number, number]> = [
    ["VIN", 110, 100, 190, 100],
    ["MID", 210, 100, 290, 100],
    ["GND", 150, 110, 250, 110],
    ["VIN", 900, 900, 950, 900],
  ];
  for (const [net, x1, y1, x2, y2] of tracks) {
    rows.push(
      line(
        { type: "LINE", ticket: 40, id: `line-${net}-${x1}-${y1}` },
        { netName: net, layerId: 1, startX: x1, startY: y1, endX: x2, endY: y2, width: 10, locked: false },
      ),
    );
  }

  const vias: Array<[string, number, number]> = [
    ["GND", 150, 110],
    ["VIN", 900, 900],
  ];
  for (const [net, x, y] of vias) {
    rows.push(
      line(
        { type: "VIA", ticket: 50, id: `via-${net}-${x}` },
        { netName: net, centerX: x, centerY: y, holeDiameter: 12, viaDiameter: 24, viaType: "NORMAL" },
      ),
    );
  }

  rows.push(deleted({ type: "LINE", ticket: 60, id: "deleted-line" }));
  return rows.join("\n") + "\n";
}
