import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { shortDate } from "../lib/format.ts";
import type { Lab } from "../lib/types.ts";
import { ConstraintText, kindLabel } from "./constraint-text.tsx";
import { Pill } from "./ui/pill.tsx";

/** The statement and every constraint with its deduction, shown from the first day (FAQ-06). */
export function LabStatement({ lab }: { lab: Lab }) {
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-bold">{lab.title}</h1>
      <div className="flex flex-wrap gap-2">
        {lab.status === "published" ? (
          <Pill tone="info">Đã công bố</Pill>
        ) : (
          <Pill tone="warn">Đang mở</Pill>
        )}
        <Pill>
          {lab.deadline
            ? `Hạn nộp ${shortDate(lab.deadline)}`
            : "Không có hạn nộp"}
        </Pill>
        <Pill>
          {lab.timeLimitMs / 1000} s · {lab.memoryLimitMb} MB
        </Pill>
        <Pill>{lab.testCount} test</Pill>
      </div>
      {/* react-markdown shows raw HTML as text, so a statement cannot run a script here. */}
      <div className="prose-lab">
        <Markdown remarkPlugins={[remarkGfm]}>{lab.statementMd}</Markdown>
      </div>
      <h2 className="font-semibold">Ràng buộc chấm thêm</h2>
      {lab.constraints.length === 0 ? (
        <p className="text-muted">Lab này không có ràng buộc.</p>
      ) : (
        <ul className="list-disc space-y-1.5 pl-5">
          {lab.constraints.map((constraint) => (
            <li key={constraint.code}>
              <ConstraintText text={constraint.text} />{" "}
              <span className="text-muted">
                ({kindLabel(constraint.kind)}, −{constraint.deduction} điểm)
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
