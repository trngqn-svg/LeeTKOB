import type { Evidence } from "./types.ts";

/** The source's lines as the server counts them: split on \n, a final \r dropped. */
export function sourceLines(source: string): string[] {
  return source.split("\n").map((line) => line.replace(/\r$/, ""));
}

/** Reads "14, 16-18" as [14, 16, 17, 18], sorted and without duplicates. Null when it is not a list of lines. */
export function parseLineList(text: string): number[] | null {
  const lines = new Set<number>();
  for (const part of text.split(/[\s,;]+/).filter(Boolean)) {
    const match = /^(\d{1,6})(?:-(\d{1,6}))?$/.exec(part);
    if (!match) return null;
    const from = Number(match[1]);
    const to = match[2] === undefined ? from : Number(match[2]);
    if (from < 1 || to < from || to - from > 1000) return null;
    for (let line = from; line <= to; line++) lines.add(line);
  }
  return [...lines].sort((a, b) => a - b);
}

/** Evidence with each line's own text, as the decision needs it. Null when a line is not in the source. */
export function evidenceAt(source: string, lines: number[]): Evidence[] | null {
  const all = sourceLines(source);
  const evidence: Evidence[] = [];
  for (const line of lines) {
    const text = all[line - 1];
    if (text === undefined) return null;
    evidence.push({ line, text });
  }
  return evidence;
}
