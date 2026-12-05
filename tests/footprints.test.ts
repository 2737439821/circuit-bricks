import test from "node:test";
import assert from "node:assert/strict";
import { placeBodyBox, placePads } from "../src/board/footprints.ts";

const footprint = {
  uuid: "fp1",
  pads: [
    { num: "1", x: -50, y: 0, width: 78, height: 78, shape: "RECT", layer: 12, plated: true, holeDiameter: 47, padAngle: 0 },
    { num: "2", x: 50, y: 0, width: 78, height: 78, shape: "RECT", layer: 12, plated: true, holeDiameter: 47, padAngle: 0 },
  ],
};

test("焊盘绝对坐标：组件角度按逆时针旋转", () => {
  const pads = placePads({ x: 1040, y: 580, angle: 90 }, footprint);
  assert.deepEqual(
    pads.map((p) => [p.num, p.absX, p.absY]),
    [
      ["1", 1040, 530],
      ["2", 1040, 630],
    ],
  );
});

test("焊盘绝对坐标：零角度只做平移", () => {
  const pads = placePads({ x: 100, y: 200, angle: 0 }, footprint);
  assert.deepEqual(
    pads.map((p) => [p.num, p.absX, p.absY]),
    [
      ["1", 50, 200],
      ["2", 150, 200],
    ],
  );
});

test("丝印包围盒：按器件角度旋转", () => {
  const fp = {
    ...footprint,
    bodyBBox: { minX: -100, minY: -50, maxX: 100, maxY: 50 },
  };
  const box = placeBodyBox({ x: 200, y: 200, angle: 90 }, fp);
  assert.deepEqual(box, { minX: 150, minY: 100, maxX: 250, maxY: 300 });
});
