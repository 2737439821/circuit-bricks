// 人工复审记录：模块入库前必须有人确认风险清单。
// review.json 放在模块包根目录，跟着模块一起走。

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export type ReviewStatus = "approved" | "rejected";

export interface ReviewRecord {
  module: string;
  status: ReviewStatus;
  reviewer: string;
  reviewedAt: string;
  note: string;
  issues: string[];
}

export function reviewPath(dir: string): string {
  return join(dir, "review.json");
}

export function readReview(dir: string): ReviewRecord | null {
  const path = reviewPath(dir);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as ReviewRecord;
  } catch {
    return null;
  }
}

export function writeReview(
  dir: string,
  input: { module: string; status: ReviewStatus; reviewer: string; note?: string; issues: string[] },
): ReviewRecord {
  const record: ReviewRecord = {
    module: input.module,
    status: input.status,
    reviewer: input.reviewer.trim(),
    reviewedAt: new Date().toISOString(),
    note: input.note ?? "",
    issues: input.issues,
  };
  writeFileSync(reviewPath(dir), JSON.stringify(record, null, 2) + "\n", "utf8");
  return record;
}
