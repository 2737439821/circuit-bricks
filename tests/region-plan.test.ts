import test from "node:test";
import assert from "node:assert/strict";
import { planRegions } from "../src/assemble/region-plan.ts";

test("区域规划：USB-C 贴左、555 贴右，板宽按本体相加", () => {
  const plan = planRegions(
    [
      { name: "usb-c-5v-input", width: 621.775, height: 645.595, edge: "left" },
      { name: "555-breathing-led", width: 801.571, height: 732.125, edge: "right" },
    ],
    { gap: 100, margin: 100 },
  );
  assert.equal(plan.modules.length, 2);
  assert.equal(plan.modules[0]!.name, "usb-c-5v-input");
  assert.equal(plan.modules[0]!.x, 0);
  assert.equal(plan.modules[1]!.x, 621.775 + 100);
  assert.ok(Math.abs(plan.width - (621.775 + 100 + 801.571)) < 0.01);
  assert.ok(plan.area < 2350 * 900, "应比固定 1500/850 的排布更省面积");
  assert.ok(plan.utilization > 0.5);
});

test("区域规划：没有贴边模块也能排", () => {
  const plan = planRegions(
    [
      { name: "a", width: 400, height: 300 },
      { name: "b", width: 300, height: 500 },
    ],
    { gap: 50, margin: 50 },
  );
  assert.equal(plan.modules[0]!.x, 50);
  assert.equal(plan.modules[1]!.x, 50 + 400 + 50);
  assert.equal(plan.width, 400 + 50 + 300 + 100);
});

test("区域规划：同一边两个贴边模块应报错", () => {
  assert.throws(
    () =>
      planRegions([
        { name: "a", width: 100, height: 100, edge: "left" },
        { name: "b", width: 100, height: 100, edge: "left" },
      ]),
    /每一边最多一个/,
  );
});
