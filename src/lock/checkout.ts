// 本地工程签出锁：AI 写入前先 checkout，人看到锁就不要打开同一工程。
// 这是立创 EDA 严格模式里「签出后才能编辑」的本地版；真正互斥仍靠人遵守和会话检查。

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { listEdaSessions, findOpenSessions, type EdaSession } from "./session.ts";

const LOCK_DIR = ".circuitbricks/locks";
const DEFAULT_TTL_MS = 2 * 60 * 60 * 1000;

export interface LockRecord {
  project: string;
  acquiredAt: string;
  pid: number;
  sessions: Array<{ sessionId: string; title: string }>;
}

function key(projectName: string): string {
  return projectName.trim().replace(/[^\w.-]+/g, "_").slice(0, 80) || "default";
}

export function lockPath(projectName: string): string {
  return join(LOCK_DIR, `${key(projectName)}.json`);
}

export function readLock(projectName: string): LockRecord | null {
  const path = lockPath(projectName);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as LockRecord;
  } catch {
    return null;
  }
}

export interface CheckoutResult {
  acquired: boolean;
  replaced: boolean;
  record: LockRecord;
  openSessions: EdaSession[];
}

export function checkout(
  projectName: string,
  opts: { force?: boolean; now?: Date; ttlMs?: number } = {},
): CheckoutResult {
  const name = projectName.trim();
  if (!name) throw new Error("需要工程名");
  const now = opts.now ?? new Date();
  const ttl = opts.ttlMs ?? DEFAULT_TTL_MS;
  const openSessions = findOpenSessions(listEdaSessions(), name);
  if (openSessions.length > 0 && !opts.force) {
    const list = openSessions.map((s) => `${s.sessionId}${s.headless ? " (headless)" : ""}: ${s.title}`).join("\n");
    throw new Error(`工程「${name}」已经打开，不能签出：\n${list}\n请先关闭该工程，或加 --force 强制签出`);
  }

  const existing = readLock(name);
  let replaced = false;
  if (existing && !opts.force) {
    const age = now.getTime() - new Date(existing.acquiredAt).getTime();
    if (Number.isFinite(age) && age >= 0 && age < ttl) {
      throw new Error(
        `工程「${name}」已被签出：${existing.acquiredAt}（pid ${existing.pid}）。` +
          `确认是残留锁后加 --force`,
      );
    }
    replaced = true;
  }

  const record: LockRecord = {
    project: name,
    acquiredAt: now.toISOString(),
    pid: process.pid,
    sessions: openSessions.map((s) => ({ sessionId: s.sessionId, title: s.title })),
  };
  mkdirSync(LOCK_DIR, { recursive: true });
  writeFileSync(lockPath(name), JSON.stringify(record, null, 2) + "\n", "utf8");
  return { acquired: true, replaced, record, openSessions };
}

export function release(projectName: string): boolean {
  const path = lockPath(projectName);
  if (!existsSync(path)) return false;
  rmSync(path, { force: true });
  return true;
}
