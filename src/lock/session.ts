// 读取 lceda-pro 的会话列表，判断目标工程是否已经被别的窗口打开。
// 对应立创 EDA 严格模式的「同一页不能多人同时签出」。

import { execFileSync } from "node:child_process";

export interface EdaSession {
  sessionId: string;
  status: string;
  headless: boolean;
  origin: string;
  title: string;
}

export function parseSessionList(text: string): EdaSession[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("lceda-pro session list 返回的不是 JSON");
  }
  const root = parsed as { ok?: boolean; value?: unknown; error?: { message?: string } };
  if (!root.ok) throw new Error(root.error?.message ?? "lceda-pro session list 失败");
  if (!Array.isArray(root.value)) return [];
  return root.value.map((item) => {
    const s = (item ?? {}) as Record<string, unknown>;
    return {
      sessionId: String(s.sessionId ?? ""),
      status: String(s.status ?? ""),
      headless: Boolean(s.headless),
      origin: String(s.origin ?? ""),
      title: typeof s.title === "string" ? s.title : "",
    };
  });
}

export function listEdaSessions(): EdaSession[] {
  const text = execFileSync("lceda-pro", ["session", "list"], { encoding: "utf8", timeout: 15000 });
  return parseSessionList(text);
}

/** 目标工程名出现在任何存活会话标题里，就认为被打开。 */
export function findOpenSessions(sessions: EdaSession[], projectName: string): EdaSession[] {
  const needle = projectName.trim().toLowerCase();
  if (!needle) return [];
  return sessions.filter(
    (s) => s.status === "alive" && s.title && s.title.toLowerCase().includes(needle),
  );
}
