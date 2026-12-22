import type { ConstraintKind } from "./types.ts";

/**
 * How the server will read a constraint (docs/contract/create-lab.md, "How the server
 * reads a constraint"), so the TA sees the kind while typing. The server still decides.
 * tests/unit/web-lib.test.ts holds this to src/judge/constraints.ts.
 */
export function previewConstraint(input: string): {
  kind: ConstraintKind;
  bannedNames: string[];
} {
  const text = input.trim();
  if (!/^Do not (use|call)/.test(text)) {
    return { kind: "semantic", bannedNames: [] };
  }
  const names = [...text.matchAll(/`([^`]*)`/g)].map((match) => match[1] ?? "");
  return {
    kind: "ban_list",
    bannedNames: [...new Set(names.filter((name) => name !== ""))],
  };
}
