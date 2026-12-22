import { Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Problem, toastProblem } from "../../components/problem.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Card, CardTitle } from "../../components/ui/card.tsx";
import { Field, Input, Textarea } from "../../components/ui/field.tsx";
import { Pill } from "../../components/ui/pill.tsx";
import { ApiError } from "../../lib/api.ts";
import { previewConstraint } from "../../lib/constraint.ts";
import { useSession } from "../../lib/session.tsx";

interface TestRow {
  key: string;
  input: string;
  expectedOutput: string;
}
interface ConstraintRow {
  key: string;
  text: string;
  deduction: string;
}

let rows = 0;
const newKey = () => `row-${++rows}`;
const newTest = (): TestRow => ({
  key: newKey(),
  input: "",
  expectedOutput: "",
});

const change = <T extends { key: string }>(
  list: T[],
  key: string,
  patch: Partial<T>,
) => list.map((row) => (row.key === key ? { ...row, ...patch } : row));

export function CreateLabPage() {
  const { classId = "" } = useParams();
  const { api } = useSession();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [statementMd, setStatementMd] = useState("");
  const [deadline, setDeadline] = useState("");
  const [timeLimitMs, setTimeLimitMs] = useState("1000");
  const [memoryLimitMb, setMemoryLimitMb] = useState("256");
  const [tests, setTests] = useState(() => [newTest()]);
  const [constraints, setConstraints] = useState<ConstraintRow[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const addConstraint = (text: string) =>
    setConstraints((old) => [...old, { key: newKey(), text, deduction: "2" }]);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const lab = await api.createLab(classId, {
        title,
        statementMd,
        deadline: deadline === "" ? null : new Date(deadline).toISOString(),
        timeLimitMs: Number(timeLimitMs),
        memoryLimitMb: Number(memoryLimitMb),
        tests: tests.map(({ input, expectedOutput }) => ({
          input,
          expectedOutput,
        })),
        constraints: constraints.map((row) => ({
          text: row.text,
          deduction: Number(row.deduction),
        })),
      });
      toast.success("Đã tạo lab.");
      void navigate(`/labs/${lab.id}`);
    } catch (thrown) {
      toastProblem(thrown);
      if (thrown instanceof ApiError) setError(thrown);
      setBusy(false);
    }
  }

  return (
    <form
      className="mx-auto max-w-[1080px] space-y-4 p-6"
      onSubmit={(event) => {
        event.preventDefault();
        void create();
      }}
    >
      <h1 className="text-2xl font-bold">Tạo lab</h1>

      <Card className="space-y-4 p-4">
        <Field label="Tên lab">
          <Input
            required
            maxLength={200}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>
        <Field label="Đề bài (Markdown)">
          <Textarea
            required
            rows={8}
            className="font-mono"
            value={statementMd}
            onChange={(event) => setStatementMd(event.target.value)}
          />
        </Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Hạn nộp (để trống nếu không có)">
            <Input
              type="datetime-local"
              value={deadline}
              onChange={(event) => setDeadline(event.target.value)}
            />
          </Field>
          <Field label="Thời gian mỗi test (ms)">
            <Input
              type="number"
              required
              min={1000}
              max={5000}
              value={timeLimitMs}
              onChange={(event) => setTimeLimitMs(event.target.value)}
            />
          </Field>
          <Field label="Bộ nhớ (MB)">
            <Input
              type="number"
              required
              min={64}
              max={512}
              value={memoryLimitMb}
              onChange={(event) => setMemoryLimitMb(event.target.value)}
            />
          </Field>
        </div>
      </Card>

      <Card>
        <CardTitle className="flex items-center justify-between">
          Test ({tests.length})
          <Button
            disabled={tests.length >= 50}
            onClick={() => setTests((old) => [...old, newTest()])}
          >
            Thêm test
          </Button>
        </CardTitle>
        <ul className="divide-y divide-border">
          {tests.map((test, i) => (
            <li key={test.key} className="flex items-start gap-3 p-4">
              <span className="w-12 pt-6 text-muted">Test {i + 1}</span>
              <Field label="Input" className="flex-1">
                <Textarea
                  className="font-mono"
                  value={test.input}
                  onChange={(event) =>
                    setTests(
                      change(tests, test.key, { input: event.target.value }),
                    )
                  }
                />
              </Field>
              <Field label="Output đúng" className="flex-1">
                <Textarea
                  className="font-mono"
                  value={test.expectedOutput}
                  onChange={(event) =>
                    setTests(
                      change(tests, test.key, {
                        expectedOutput: event.target.value,
                      }),
                    )
                  }
                />
              </Field>
              <Button
                variant="ghost"
                className="mt-5 px-2"
                aria-label={`Xóa test ${i + 1}`}
                disabled={tests.length === 1}
                onClick={() =>
                  setTests(tests.filter((row) => row.key !== test.key))
                }
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          Ràng buộc ({constraints.length})
          <span className="space-x-2">
            <Button
              disabled={constraints.length >= 20}
              onClick={() => addConstraint("Do not use `std::sort`.")}
            >
              Thêm danh sách cấm
            </Button>
            <Button
              disabled={constraints.length >= 20}
              onClick={() => addConstraint("")}
            >
              Thêm ràng buộc ngữ nghĩa
            </Button>
          </span>
        </CardTitle>
        <p className="px-4 pt-3 text-xs text-muted">
          Câu bắt đầu bằng <code className="inline-code">Do not use</code> hoặc{" "}
          <code className="inline-code">Do not call</code> là danh sách cấm, mỗi
          tên cấm đặt trong dấu backtick. Câu khác là ràng buộc ngữ nghĩa: model
          đánh giá, TA quyết.
        </p>
        <ul className="divide-y divide-border">
          {constraints.map((row, i) => {
            const read = previewConstraint(row.text);
            return (
              <li key={row.key} className="flex items-start gap-3 p-4">
                <span className="w-12 pt-6 font-mono text-muted">C{i + 1}</span>
                <div className="flex-1 space-y-2">
                  <Field label="Nội dung (tiếng Anh, như model sẽ đọc)">
                    <Textarea
                      required
                      maxLength={2000}
                      value={row.text}
                      onChange={(event) =>
                        setConstraints(
                          change(constraints, row.key, {
                            text: event.target.value,
                          }),
                        )
                      }
                    />
                  </Field>
                  {read.kind === "semantic" ? (
                    <Pill>Ngữ nghĩa</Pill>
                  ) : read.bannedNames.length > 0 ? (
                    <Pill tone="info">Cấm: {read.bannedNames.join(", ")}</Pill>
                  ) : (
                    <Pill tone="bad">
                      Danh sách cấm cần ít nhất một tên trong backtick
                    </Pill>
                  )}
                </div>
                <Field label="Điểm trừ" className="w-20">
                  <Input
                    type="number"
                    required
                    min={0}
                    max={10}
                    value={row.deduction}
                    onChange={(event) =>
                      setConstraints(
                        change(constraints, row.key, {
                          deduction: event.target.value,
                        }),
                      )
                    }
                  />
                </Field>
                <Button
                  variant="ghost"
                  className="mt-5 px-2"
                  aria-label={`Xóa ràng buộc C${i + 1}`}
                  onClick={() =>
                    setConstraints(constraints.filter((c) => c.key !== row.key))
                  }
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            );
          })}
        </ul>
      </Card>

      {error && <Problem error={error} />}
      <div className="text-right">
        <Button type="submit" variant="accent" disabled={busy}>
          {busy ? "Đang tạo…" : "Tạo lab"}
        </Button>
      </div>
    </form>
  );
}
