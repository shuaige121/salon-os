import type { AnyRow, IngestKind } from "./types";

const KIND_RE = /^raw\/pending\/(employees|customers|orders)\//;

export function inferKind(key: string): IngestKind | null {
  const m = KIND_RE.exec(key);
  return m ? (m[1] as IngestKind) : null;
}

export function parseJsonl(text: string): { rows: AnyRow[]; bad_lines: number } {
  const rows: AnyRow[] = [];
  let bad = 0;
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    try {
      const row = JSON.parse(line);
      if (row && typeof row === "object" && !Array.isArray(row)) {
        rows.push(row as AnyRow);
      } else {
        bad++;
      }
    } catch {
      bad++;
    }
  }
  return { rows, bad_lines: bad };
}
