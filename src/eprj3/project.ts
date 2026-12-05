// 加载一个 EDA 工程：支持 `.eprj3` 文件夹（取其中最大的 .epcb2）、`.epcb2`、`.epru`、`.epro2`。
// 返回文档分段、PCB 文档和源文件哈希，供提炼和校验使用。

import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, extname } from "node:path";
import { parseRecords, splitDocuments, type Document } from "./records.ts";
import { unzip } from "./zip.ts";

export interface LoadedProject {
  /** 源文件的绝对路径 */
  sourcePath: string;
  /** 源文件内容的 SHA-256（十六进制） */
  sourceSha256: string;
  /** 记录流分段 */
  documents: Document[];
  /** PCB 文档 */
  pcb: Document;
  /** 原理图图页文档（如果有） */
  schematicPage?: Document;
}

function walk(dir: string, out: string[]): void {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else out.push(full);
  }
}

function hash(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

function readText(buf: Buffer): string {
  return buf.toString("utf8").replace(/^\uFEFF/, "");
}

function pickPcbBuffer(path: string): { text: string; sourcePath: string; sha256: string } {
  const st = statSync(path);
  if (st.isDirectory()) {
    const files: string[] = [];
    walk(path, files);
    const pcbFiles = files.filter((f) => extname(f).toLowerCase() === ".epcb2");
    if (pcbFiles.length === 0) throw new Error(`目录里没有 .epcb2 文件：${path}`);
    pcbFiles.sort();
    const target = pcbFiles[0]!;
    const buf = readFileSync(target);
    return { text: readText(buf), sourcePath: target, sha256: hash(buf) };
  }
  const ext = extname(path).toLowerCase();
  const buf = readFileSync(path);
  if (ext === ".epcb2" || ext === ".epru") {
    return { text: readText(buf), sourcePath: path, sha256: hash(buf) };
  }
  if (ext === ".epro2" || ext === ".epro" || ext === ".zip") {
    const entries = unzip(buf);
    const epruName = [...entries.keys()].find((n) => n.toLowerCase().endsWith(".epru"));
    if (!epruName) throw new Error(`归档里没有 .epru：${path}`);
    const epru = entries.get(epruName)!;
    return { text: readText(epru), sourcePath: path, sha256: hash(buf) };
  }
  throw new Error(`不支持的工程文件：${path}`);
}

export function loadProject(path: string): LoadedProject {
  const { text, sourcePath, sha256 } = pickPcbBuffer(path);
  const documents = splitDocuments(parseRecords(text));
  const pcb = documents.find((d) => {
    const head = d.head as { docType?: string } | null;
    return head?.docType === "PCB" && d.records.some((r) => r.outer.type === "COMPONENT" && !r.deleted);
  });
  if (!pcb) throw new Error("找不到 PCB 文档（docType=PCB，且含 COMPONENT 记录）");
  const schematicPage = documents.find((d) => {
    const head = d.head as { docType?: string } | null;
    return head?.docType === "SCH_PAGE";
  });
  return { sourcePath, sourceSha256: sha256, documents, pcb, schematicPage };
}
