import { useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { CodeView } from "../../components/code-view.tsx";
import { JudgePane } from "../../components/judge-pane.tsx";
import { LabStatement } from "../../components/lab-statement.tsx";
import { Pending, toastProblem } from "../../components/problem.tsx";
import { SplitGroup, SplitHandle, SplitPane } from "../../components/split.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Pill } from "../../components/ui/pill.tsx";
import { Table, Td, Th, Tr } from "../../components/ui/table.tsx";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../../components/ui/tabs.tsx";
import {
  isFinal,
  shortDate,
  shortId,
  submissionPill,
} from "../../lib/format.ts";
import { useSession, useUser } from "../../lib/session.tsx";
import type { Lab } from "../../lib/types.ts";
import { useResource } from "../../lib/use-resource.ts";

// The server's limit is 64 KiB; this only keeps a wrong file from freezing the editor.
const MAX_FILE_BYTES = 256 * 1024;
const STARTER = "#include <iostream>\n\nint main() {\n    \n}\n";

export function StudentLabPage() {
  const { labId = "" } = useParams();
  const { api } = useSession();
  const { data: lab, error } = useResource(
    `lab/${labId}`,
    (signal) => api.lab(labId, signal),
    (data) => (data.status === "open" ? 15_000 : null),
  );
  // The key gives each lab its own editor and its own chosen submission.
  return lab ? <Workspace key={lab.id} lab={lab} /> : <Pending error={error} />;
}

function Workspace({ lab }: { lab: Lab }) {
  const { api } = useSession();
  const user = useUser();
  const draftKey = `leetkob.draft.${user.id}.${lab.id}`;
  const [code, setCode] = useState(
    () => sessionStorage.getItem(draftKey) ?? STARTER,
  );
  const [chosen, setChosen] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const list = useResource(`submissions/${lab.id}`, (signal) =>
    api.submissions(lab.id, signal),
  );
  const currentId = chosen ?? list.data?.[0]?.id ?? null;
  const current = useResource(
    `submission/${currentId ?? ""}/${lab.status}`,
    async (signal) => {
      if (currentId === null) return null;
      const submission = await api.submission(currentId, signal);
      return submission;
    },
    (data) => (data && !isFinal(data.status) ? 1500 : null),
  ).data;
  // The list is loaded once per change; the submission on screen is the fresher copy.
  const submissions = (list.data ?? []).map((row) =>
    current && row.id === current.id ? current : row,
  );

  function edit(next: string) {
    setCode(next);
    try {
      sessionStorage.setItem(draftKey, next);
    } catch {
      // Storage is full: the editor still works, only the draft is not kept.
    }
  }

  async function upload(picked: File) {
    if (picked.size > MAX_FILE_BYTES) {
      toast.error("File quá lớn: bài nộp tối đa 64 KiB.");
      return;
    }
    edit(await picked.text());
  }

  async function submit() {
    setBusy(true);
    try {
      const answer = await api.submit(lab.id, code);
      setNotice(answer.notice);
      setChosen(answer.submissionId);
      list.reload();
    } catch (error) {
      toastProblem(error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="h-full p-2">
      <SplitGroup orientation="horizontal">
        <SplitPane defaultSize="48" minSize="25">
          <Tabs
            defaultValue="statement"
            className="flex min-h-0 flex-1 flex-col"
          >
            <TabsList>
              <TabsTrigger value="statement">Đề bài</TabsTrigger>
              <TabsTrigger value="submissions">
                Bài nộp ({submissions.length})
              </TabsTrigger>
              <TabsTrigger value="result">Kết quả</TabsTrigger>
            </TabsList>
            <TabsContent
              value="statement"
              className="min-h-0 flex-1 overflow-y-auto p-6"
            >
              <LabStatement lab={lab} />
            </TabsContent>
            <TabsContent
              value="submissions"
              className="min-h-0 flex-1 overflow-y-auto"
            >
              <Table>
                <thead>
                  <tr>
                    <Th>Bài nộp</Th>
                    <Th>Nộp lúc</Th>
                    <Th>Kết quả</Th>
                    <Th />
                  </tr>
                </thead>
                <tbody>
                  {submissions.map((row) => {
                    const pill = submissionPill(row);
                    return (
                      <Tr
                        key={row.id}
                        className={
                          row.id === currentId ? "bg-panel-hover" : undefined
                        }
                      >
                        <Td>
                          <button
                            type="button"
                            className="font-mono hover:text-accent"
                            onClick={() => setChosen(row.id)}
                          >
                            {shortId(row.id)}
                          </button>
                        </Td>
                        <Td className="text-muted">
                          {shortDate(row.createdAt)}
                        </Td>
                        <Td>
                          <Pill tone={pill.tone}>{pill.label}</Pill>
                        </Td>
                        <Td className="text-right">
                          <Link
                            to={`/submissions/${row.id}`}
                            className="text-info hover:underline"
                          >
                            Chi tiết
                          </Link>
                        </Td>
                      </Tr>
                    );
                  })}
                </tbody>
              </Table>
              {submissions.length === 0 && (
                <p className="border-t p-4 text-muted">
                  Bạn chưa nộp bài nào cho lab này.
                </p>
              )}
            </TabsContent>
            <TabsContent
              value="result"
              className="min-h-0 flex-1 space-y-3 overflow-y-auto p-6"
            >
              {current === null ? (
                <p className="text-muted">Chưa có bài nộp nào.</p>
              ) : current.published === null ? (
                <p className="text-muted">
                  Điểm và các điểm trừ chỉ hiện sau khi TA công bố lab. Trước đó
                  bạn chỉ xem được kết quả test.
                </p>
              ) : (
                <p className="text-4xl font-bold">
                  {current.published.mark}{" "}
                  <span className="text-xl text-muted">/ 10</span>
                </p>
              )}
              {current && (
                <Button asChild>
                  <Link to={`/submissions/${current.id}`}>
                    Xem chi tiết và phúc khảo
                  </Link>
                </Button>
              )}
            </TabsContent>
          </Tabs>
        </SplitPane>
        <SplitHandle />
        <SplitPane
          defaultSize="52"
          minSize="30"
          className="rounded-none border-0 bg-transparent"
        >
          <SplitGroup orientation="vertical">
            <SplitPane defaultSize="70" minSize="25">
              <div className="flex items-center gap-3 border-b px-3 py-1.5">
                <strong>Code</strong>
                <span className="text-muted">C++17</span>
                <input
                  ref={file}
                  type="file"
                  accept=".cpp,.cc,.cxx,.h,.hpp,.txt"
                  hidden
                  onChange={(event) => {
                    const picked = event.target.files?.[0];
                    event.target.value = ""; // The same file can be picked again.
                    if (picked) void upload(picked);
                  }}
                />
                <Button
                  className="ml-auto"
                  onClick={() => file.current?.click()}
                >
                  Tải file .cpp
                </Button>
                <Button
                  variant="accent"
                  disabled={busy || lab.status === "published"}
                  onClick={() => void submit()}
                >
                  {busy ? "Đang nộp…" : "Nộp bài"}
                </Button>
              </div>
              <div className="min-h-0 flex-1">
                <CodeView
                  label="Code C++ của bạn"
                  value={code}
                  onChange={edit}
                />
              </div>
            </SplitPane>
            <SplitHandle />
            <SplitPane
              defaultSize="30"
              minSize="12"
              className="overflow-y-auto"
            >
              <div className="space-y-3 p-4">
                {current ? (
                  <JudgePane submission={current} testCount={lab.testCount} />
                ) : (
                  <p className="text-muted">
                    Kết quả chấm sẽ hiện ở đây sau khi bạn nộp bài.
                  </p>
                )}
                {notice && <p className="text-xs text-muted">{notice}</p>}
              </div>
            </SplitPane>
          </SplitGroup>
        </SplitPane>
      </SplitGroup>
    </div>
  );
}
