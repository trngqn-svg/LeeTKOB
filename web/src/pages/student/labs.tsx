import { Check } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Pending } from "../../components/problem.tsx";
import { Card, Stat } from "../../components/ui/card.tsx";
import { Field, Input } from "../../components/ui/field.tsx";
import { Pill } from "../../components/ui/pill.tsx";
import { Table, Td, Th, Tr } from "../../components/ui/table.tsx";
import type { Api } from "../../lib/api.ts";
import { isFinal, shortDate } from "../../lib/format.ts";
import { useSession } from "../../lib/session.tsx";
import { useResource } from "../../lib/use-resource.ts";

/** Every lab of the student's classes, with their own submissions and the newest one's mark. */
async function loadRows(api: Api, signal: AbortSignal) {
  const classes = await api.classes(signal);
  const perClass = await Promise.all(
    classes.map(async (group) => {
      const labs = await api.labs(group.id, signal);
      return Promise.all(
        labs.map(async (lab) => {
          const submissions = await api.submissions(lab.id, signal);
          const newest = submissions[0];
          const mark =
            lab.status === "published" && newest
              ? ((await api.submission(newest.id, signal)).published?.mark ??
                null)
              : null;
          return { lab, submissions, newest, mark };
        }),
      );
    }),
  );
  return { classes, rows: perClass.flat() };
}

export function StudentLabsPage({
  publishedOnly = false,
}: {
  publishedOnly?: boolean;
}) {
  const { api } = useSession();
  const [search, setSearch] = useState("");
  const { data, error } = useResource(
    "student-labs",
    (signal) => loadRows(api, signal),
    ({ rows }) =>
      rows.some((row) => row.submissions.some((s) => !isFinal(s.status)))
        ? 3000
        : 20_000,
  );
  if (!data) return <Pending error={error} />;

  const marks = data.rows.flatMap((row) => (row.mark === null ? [] : row.mark));
  const published = data.rows.filter((row) => row.lab.status === "published");
  const shown = (publishedOnly ? published : data.rows).filter((row) =>
    row.lab.title.toLowerCase().includes(search.trim().toLowerCase()),
  );
  return (
    <div className="mx-auto max-w-[1080px] space-y-5 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-muted">
            {data.classes.map((group) => group.name).join(", ") ||
              "Bạn chưa thuộc lớp nào."}
          </p>
          <h1 className="text-2xl font-bold">
            {publishedOnly ? "Kết quả đã công bố" : "Các lab của tôi"}
          </h1>
        </div>
        <Field label="Tìm lab" className="w-72">
          <Input
            placeholder="Nhập tên lab"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </Field>
      </div>

      <div className="flex gap-3">
        <Stat
          label="Đã công bố"
          value={published.length}
          className="text-info"
        />
        <Stat
          label="Đang mở"
          value={data.rows.length - published.length}
          className="text-warn"
        />
        <Stat
          label="Điểm trung bình"
          value={
            marks.length === 0
              ? "–"
              : (marks.reduce((a, b) => a + b, 0) / marks.length).toFixed(1)
          }
          className="text-ok"
        />
      </div>

      <Card>
        <Table>
          <thead>
            <tr>
              <Th className="w-24">Trạng thái</Th>
              <Th>Tên lab</Th>
              <Th>Hạn nộp</Th>
              <Th>Lab</Th>
              <Th className="text-right">Bài nộp</Th>
              <Th className="text-right">Điểm bài mới nhất</Th>
            </tr>
          </thead>
          <tbody>
            {shown.map(({ lab, submissions, newest, mark }) => (
              <Tr key={lab.id}>
                <Td>
                  {submissions.some((s) => s.judgeResult === "accepted") ? (
                    <Check
                      className="size-4 text-ok"
                      aria-label="Đã có bài Accepted"
                    />
                  ) : (
                    submissions.length > 0 && (
                      <span
                        className="font-bold text-warn"
                        aria-label="Đã nộp, chưa Accepted"
                      >
                        …
                      </span>
                    )
                  )}
                </Td>
                <Td>
                  <Link to={`/labs/${lab.id}`} className="hover:text-accent">
                    {lab.title}
                  </Link>
                </Td>
                <Td className="text-muted">
                  {lab.deadline ? shortDate(lab.deadline) : "Không có"}
                </Td>
                <Td>
                  {lab.status === "published" ? (
                    <Pill tone="info">Đã công bố</Pill>
                  ) : (
                    <Pill tone="warn">Đang mở</Pill>
                  )}
                </Td>
                <Td className="text-right text-muted">{submissions.length}</Td>
                <Td className="text-right font-mono">
                  {mark !== null && newest ? (
                    <Link
                      to={`/submissions/${newest.id}`}
                      className="hover:text-accent"
                    >
                      {mark} / 10
                    </Link>
                  ) : (
                    "–"
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
        {shown.length === 0 && (
          <p className="border-t p-4 text-muted">Không có lab nào.</p>
        )}
      </Card>
    </div>
  );
}
