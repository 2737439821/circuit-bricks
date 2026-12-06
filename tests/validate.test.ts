import test from "node:test";
import assert from "node:assert/strict";
import { buildValidateScript } from "../src/validate/script.ts";

test("整板验证脚本：遍历所有板，跑 ERC 和 DRC，语法可解析", () => {
  const script = buildValidateScript("project-uuid");
  assert.match(script, /sch_Drc\.check/);
  assert.match(script, /pcb_Drc\.checkDetailed/);
  assert.match(script, /getAllBoardsInfo/);
  assert.match(script, /out\.passed/);
  assert.doesNotThrow(() => new Function(`return (async function(){${script}});`));
});
