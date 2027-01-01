import { useState } from "react";
import { asApiError, Pending, Problem } from "../../components/problem.tsx";
import { ROLES } from "../../components/top-bar.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Card, CardTitle } from "../../components/ui/card.tsx";
import { Field, Input, Select } from "../../components/ui/field.tsx";
import { Pill } from "../../components/ui/pill.tsx";
import { Table, Td, Tr } from "../../components/ui/table.tsx";
import type { ApiError } from "../../lib/api.ts";
import { useSession } from "../../lib/session.tsx";
import type { Account, ClassSummary } from "../../lib/types.ts";
import { useResource } from "../../lib/use-resource.ts";

function CreateClass({
  tas,
  onCreated,
}: {
  tas: Account[];
  onCreated: () => void;
}) {
  const { api } = useSession();
  const [name, setName] = useState("");
  const [taId, setTaId] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      await api.createClass(name, taId);
      setName("");
      setTaId("");
      onCreated();
    } catch (thrown) {
      setError(asApiError(thrown));
    }
    setBusy(false);
  }

  return (
    <Card>
      <form
        className="space-y-4 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Tên lớp mới" className="min-w-48 flex-1">
            <Input
              required
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </Field>
          <Field label="TA phụ trách" className="min-w-48 flex-1">
            <Select
              required
              value={taId}
              onChange={(event) => setTaId(event.target.value)}
            >
              <option value="">Chọn TA</option>
              {tas.map((ta) => (
                <option key={ta.id} value={ta.id}>
                  {ta.email} – {ta.displayName}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" variant="accent" disabled={busy}>
            {busy ? "Đang tạo…" : "Tạo lớp"}
          </Button>
        </div>
        {error && <Problem error={error} />}
      </form>
    </Card>
  );
}

function ClassCard({
  group,
  accounts,
  onChanged,
}: {
  group: ClassSummary;
  accounts: Account[];
  onChanged: () => void;
}) {
  const { api } = useSession();
  const [userId, setUserId] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const isIn = (account: Account) =>
    account.classes.some((other) => other.id === group.id);
  // TAs first; the API already sorts by email.
  const members = accounts
    .filter(isIn)
    .sort((a, b) => Number(b.role === "ta") - Number(a.role === "ta"));
  const others = accounts.filter(
    (account) => account.role !== "admin" && !isIn(account),
  );
  const tas = members.filter((account) => account.role === "ta").length;

  async function change(run: () => Promise<Account>) {
    setBusy(true);
    setError(null);
    try {
      await run();
      setUserId("");
      onChanged();
    } catch (thrown) {
      setError(asApiError(thrown));
    }
    setBusy(false);
  }

  return (
    <Card>
      <CardTitle className="flex flex-wrap items-center justify-between gap-2">
        {group.name}
        <span className="text-xs font-normal text-muted">
          {tas} TA · {members.length - tas} sinh viên
        </span>
      </CardTitle>
      <form
        className="flex items-end gap-3 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void change(() => api.addMember(group.id, userId));
        }}
      >
        <Field label="Thêm TA hoặc sinh viên" className="flex-1">
          <Select
            required
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
          >
            <option value="">Chọn tài khoản</option>
            {others.map((account) => (
              <option key={account.id} value={account.id}>
                {account.email} – {account.displayName} ({ROLES[account.role]})
              </option>
            ))}
          </Select>
        </Field>
        <Button type="submit" disabled={busy || userId === ""}>
          Thêm
        </Button>
      </form>
      {error && <Problem error={error} className="mx-4 mb-4" />}
      {members.length === 0 ? (
        <p className="border-t p-4 text-muted">Lớp chưa có ai.</p>
      ) : (
        <div className="max-h-96 overflow-y-auto">
          <Table>
            <tbody>
              {members.map((account) => (
                <Tr key={account.id}>
                  <Td>{account.email}</Td>
                  <Td>{account.displayName}</Td>
                  <Td>
                    <Pill tone={account.role === "ta" ? "info" : "neutral"}>
                      {ROLES[account.role]}
                    </Pill>
                  </Td>
                  <Td className="text-right">
                    <Button
                      variant="ghost"
                      aria-label={`Đưa ${account.email} ra khỏi ${group.name}`}
                      disabled={busy || (tas === 1 && account.role === "ta")}
                      title={
                        tas === 1 && account.role === "ta"
                          ? "Lớp phải có ít nhất một TA. Hãy thêm TA khác trước."
                          : undefined
                      }
                      onClick={() =>
                        void change(() =>
                          api.removeMember(group.id, account.id),
                        )
                      }
                    >
                      Đưa ra khỏi lớp
                    </Button>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </div>
      )}
    </Card>
  );
}

export function ClassesPage() {
  const { api } = useSession();
  const { data, error, reload } = useResource(
    "admin-classes",
    async (signal) => {
      const [accounts, classes] = await Promise.all([
        api.accounts(signal),
        api.allClasses(signal),
      ]);
      return { accounts, classes };
    },
  );
  if (!data) return <Pending error={error} />;
  return (
    <div className="mx-auto max-w-[1080px] space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-bold">Lớp</h1>
        <p className="mt-1 text-muted">
          Đưa một người ra khỏi lớp không xóa tài khoản, bài nộp hay điểm của
          họ. Thêm lại là họ vào được như cũ. Lớp nào cũng phải có ít nhất một
          TA.
        </p>
      </div>
      <CreateClass
        tas={data.accounts.filter((account) => account.role === "ta")}
        onCreated={reload}
      />
      {data.classes.map((group) => (
        <ClassCard
          key={group.id}
          group={group}
          accounts={data.accounts}
          onChanged={reload}
        />
      ))}
    </div>
  );
}
