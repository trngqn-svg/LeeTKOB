import type { ConstraintKind } from "../lib/types.ts";

/** A constraint's text with the names in backticks shown as code. */
export function ConstraintText({ text }: { text: string }) {
  return text.split(/`([^`]*)`/).map((part, i) =>
    i % 2 === 1 ? (
      <code key={i} className="inline-code">
        {part}
      </code>
    ) : (
      part
    ),
  );
}

export const kindLabel = (kind: ConstraintKind) =>
  kind === "ban_list" ? "luật cứng" : "model đánh giá, TA duyệt";
