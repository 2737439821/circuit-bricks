import test from "node:test";
import assert from "node:assert/strict";
import { idArray, parseRecords, splitDocuments } from "../src/eprj3/records.ts";
import { miniPcb } from "./fixture.ts";

test("解析记录流：删除记录被标记，DOCHEAD 分段", () => {
  const rows = parseRecords(miniPcb());
  assert.ok(rows.length > 10);
  const deletedRows = rows.filter((r) => r.deleted);
  assert.equal(deletedRows.length, 1);
  const docs = splitDocuments(rows);
  assert.equal(docs.length, 2);
  assert.equal((docs[0]!.head as { docType?: string }).docType, "PCB");
  assert.equal((docs[1]!.head as { docType?: string }).docType, "SCH_PAGE");
});

test("PAD_NET 的 id 是 JSON 数组字符串", () => {
  assert.deepEqual(idArray('["PAD_NET","u1","1","p1"]'), ["PAD_NET", "u1", "1", "p1"]);
  assert.equal(idArray("not-json"), null);
  assert.equal(idArray(undefined), null);
});
