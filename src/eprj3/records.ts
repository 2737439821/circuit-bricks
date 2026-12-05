// `.eprj3` / `.epru` 记录流解析：每行是 `{外层}||{内层}|`，文档之间用 DOCHEAD 分隔。
// 删除的对象保留为空正文记录，解析时跳过。

export interface RecordOuter {
  type: string;
  id?: string | string[];
  ticket?: number;
}

export interface RecordLine {
  outer: RecordOuter;
  inner: unknown;
  deleted: boolean;
}

export interface Document {
  head: unknown;
  records: RecordLine[];
}

export function parseRecords(text: string): RecordLine[] {
  const rows: RecordLine[] = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trimEnd();
    if (!line) continue;
    const splitAt = line.indexOf("||");
    if (splitAt < 0) continue;
    let outer: RecordOuter;
    try {
      outer = JSON.parse(line.slice(0, splitAt)) as RecordOuter;
    } catch {
      continue;
    }
    if (!outer || typeof outer.type !== "string") continue;
    let innerText = line.slice(splitAt + 2);
    if (innerText.endsWith("|")) innerText = innerText.slice(0, -1);
    let inner: unknown = null;
    let deleted = false;
    if (innerText.trim() === "") {
      deleted = true;
    } else {
      try {
        inner = JSON.parse(innerText);
      } catch {
        deleted = true;
      }
    }
    rows.push({ outer, inner, deleted });
  }
  return rows;
}

export function splitDocuments(rows: RecordLine[]): Document[] {
  const docs: Document[] = [];
  let current: Document | null = null;
  for (const row of rows) {
    if (row.outer.type === "DOCHEAD") {
      current = { head: row.inner, records: [] };
      docs.push(current);
      continue;
    }
    if (current) current.records.push(row);
  }
  return docs;
}

/** 外层 id 有时是 JSON 数组字符串，例如 `["PAD_NET","组件","1","e10"]`。 */
export function idArray(id: string | string[] | undefined): string[] | null {
  if (Array.isArray(id)) return id;
  if (typeof id !== "string") return null;
  const trimmed = id.trim();
  if (!trimmed.startsWith("[")) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return Array.isArray(parsed) ? parsed.map(String) : null;
  } catch {
    return null;
  }
}
