import test from "node:test";
import assert from "node:assert/strict";
import { findOpenSessions, parseSessionList, type EdaSession } from "../src/lock/session.ts";

const sample = JSON.stringify({
  ok: true,
  value: [
    { sessionId: "u1", status: "alive", headless: false, origin: "user", title: "261205Test | 嘉立创EDA(专业版) - V4.1.126" },
    { sessionId: "c1", status: "closed", headless: true, origin: "cli", title: "usb-c-5v-input | 嘉立创EDA(专业版)" },
    { sessionId: "c2", status: "alive", headless: true, origin: "cli", title: "嘉立创EDA(专业版) - V4.1.126" },
  ],
});

test("会话列表：解析 lceda-pro 输出", () => {
  const rows = parseSessionList(sample);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], {
    sessionId: "u1",
    status: "alive",
    headless: false,
    origin: "user",
    title: "261205Test | 嘉立创EDA(专业版) - V4.1.126",
  });
});

test("会话列表：按工程名找打开的窗口，忽略已关闭会话", () => {
  const rows = parseSessionList(sample);
  assert.deepEqual(findOpenSessions(rows, "261205Test").map((s) => s.sessionId), ["u1"]);
  assert.deepEqual(findOpenSessions(rows, "usb-c-5v-input"), []);
  assert.deepEqual(findOpenSessions(rows, ""), []);
});

test("会话列表：非 JSON 或失败输出要报错", () => {
  assert.throws(() => parseSessionList("not json"), /不是 JSON/);
  assert.throws(() => parseSessionList(JSON.stringify({ ok: false, error: { message: "boom" } })), /boom/);
});

// 让类型导入参与编译检查
export type _EdaSession = EdaSession;
