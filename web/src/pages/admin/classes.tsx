import { useState } from "react";
import { toast } from "sonner";
import { Pending, toastProblem } from "../../components/problem.tsx";
import { ROLES } from "../../components/top-bar.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Card, CardTitle } from "../../components/ui/card.tsx";
import { Field, Input, Select } from "../../components/ui/field.tsx";
import { Pill } from "../../components/ui/pill.tsx";
import { Table, Td, Tr } from "../../components/ui/table.tsx";
import { useSession } from "../../lib/session.tsx";
import type { Account, ClassSummary } from "../../lib/types.ts";
import { useResource } from "../../lib/use-resource.ts";

function CreateClass({ onCreated }: { onCreated: () => void }) {
  const { api } = useSession();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    try {
      const group = await api.createClass(name);
      toast.success(`Đã tạo lớp ${group.name}.`);
      setName("");
      onCreated();
    } catch (thrown) {
      toastProblem(thrown);
    }
    setBusy(false);
  }

  return (
    <Card>
      <form
        className="flex items-end gap-3 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <Field label="Tên lớp mới" className="flex-1">
          <Input
            required
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Button type="submit" variant="accent" disabled={busy}>
          {busy ? "Đang tạo…" : "Tạo lớp"}
        </Button>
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

  async function change(run: () => Promise<Account>, done: string) {
    setBusy(true);
    try {
      const account = await run();
      toast.success(`${done}: ${account.email}.`);
      setUserId("");
      onChanged();
    } catch (thrown) {
      toastProblem(thrown);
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
          void change(
            () => api.addMember(group.id, userId),
            `Đã thêm vào ${group.name}`,
          );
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
                      disabled={busy}
                      onClick={() =>
                        void change(
                          () => api.removeMember(group.id, account.id),
                          `Đã đưa ra khỏi ${group.name}`,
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
          họ. Thêm lại là họ vào được như cũ.
        </p>
      </div>
      <CreateClass onCreated={reload} />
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
