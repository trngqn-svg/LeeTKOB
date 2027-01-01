import { useState } from "react";
import { Pending, Problem, asApiError } from "../../components/problem.tsx";
import { ROLES } from "../../components/top-bar.tsx";
import { Button } from "../../components/ui/button.tsx";
import { Card, CardTitle } from "../../components/ui/card.tsx";
import {
  Dialog,
  DialogClose,
  DialogContent,
} from "../../components/ui/dialog.tsx";
import { Field, Input, Select } from "../../components/ui/field.tsx";
import { Pill } from "../../components/ui/pill.tsx";
import { Table, Td, Th, Tr } from "../../components/ui/table.tsx";
import type { ApiError } from "../../lib/api.ts";
import { shortDate } from "../../lib/format.ts";
import { useSession } from "../../lib/session.tsx";
import type { Account, ClassSummary } from "../../lib/types.ts";
import { useResource } from "../../lib/use-resource.ts";

function PasswordField({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <Field label="Mật khẩu (8 đến 128 ký tự)">
      <Input
        type="password"
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={128}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

function CreateAccount({
  classes,
  onCreated,
}: {
  classes: ClassSummary[];
  onCreated: () => void;
}) {
  const { api } = useSession();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<"ta" | "student">("student");
  const [classId, setClassId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [done, setDone] = useState("");
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    setError(null);
    setDone("");
    try {
      const account = await api.createAccount({
        email,
        displayName,
        role,
        password,
      });
      setDone(`Đã tạo tài khoản ${account.email}.`);
      // The role and the class stay: the next account is often for the same class.
      setEmail("");
      setDisplayName("");
      setPassword("");
      // A second call. If it fails the account exists, and its row shows no class.
      if (classId !== "") {
        await api
          .addMember(classId, account.id)
          .catch((thrown: unknown) => setError(asApiError(thrown)));
      }
      onCreated();
    } catch (thrown) {
      setError(asApiError(thrown));
    }
    setBusy(false);
  }

  return (
    <Card>
      <CardTitle>Tạo tài khoản</CardTitle>
      <form
        className="space-y-4 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void create();
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label="Email">
            <Input
              type="email"
              autoComplete="off"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <Field label="Tên hiển thị">
            <Input
              required
              maxLength={100}
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
            />
          </Field>
          <PasswordField value={password} onChange={setPassword} />
          <Field label="Vai trò">
            <Select
              value={role}
              onChange={(event) =>
                setRole(event.target.value as "ta" | "student")
              }
            >
              <option value="student">{ROLES.student}</option>
              <option value="ta">{ROLES.ta}</option>
            </Select>
          </Field>
          <Field label="Lớp">
            <Select
              value={classId}
              onChange={(event) => setClassId(event.target.value)}
            >
              <option value="">Chưa xếp lớp</option>
              {classes.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.name}
                </option>
              ))}
            </Select>
          </Field>
          <div className="flex items-end justify-end">
            <Button type="submit" variant="accent" disabled={busy}>
              {busy ? "Đang tạo…" : "Tạo tài khoản"}
            </Button>
          </div>
        </div>
        {done && (
          <p role="status" className="text-ok">
            {done}
          </p>
        )}
        {error && <Problem error={error} />}
      </form>
    </Card>
  );
}

function SetPassword({
  account,
  onClose,
  onSaved,
}: {
  account: Account;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { api } = useSession();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api.setPassword(account.id, password);
      onSaved();
    } catch (thrown) {
      setError(asApiError(thrown));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={`Đặt lại mật khẩu của ${account.displayName}`}
        description={`${account.email} sẽ bị đăng xuất ở mọi nơi và phải dùng mật khẩu mới.`}
      >
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <PasswordField value={password} onChange={setPassword} />
          {error && <Problem error={error} />}
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button variant="outline">Hủy</Button>
            </DialogClose>
            <Button type="submit" variant="accent" disabled={busy}>
              {busy ? "Đang lưu…" : "Đặt lại mật khẩu"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function AccountsPage() {
  const { api } = useSession();
  const { data, error, reload } = useResource(
    "admin-accounts",
    async (signal) => {
      const [accounts, classes] = await Promise.all([
        api.accounts(signal),
        api.allClasses(signal),
      ]);
      return { accounts, classes };
    },
  );
  const [search, setSearch] = useState("");
  const [changing, setChanging] = useState<Account | null>(null);
  const [saved, setSaved] = useState("");
  if (!data) return <Pending error={error} />;

  const wanted = search.trim().toLowerCase();
  const shown = data.accounts.filter((account) =>
    [
      account.email,
      account.displayName,
      ...account.classes.map((group) => group.name),
    ].some((text) => text.toLowerCase().includes(wanted)),
  );
  return (
    <div className="mx-auto max-w-[1080px] space-y-6 p-6">
      <h1 className="text-2xl font-bold">Tài khoản</h1>
      <CreateAccount classes={data.classes} onCreated={reload} />
      <Card>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2">
          {wanted === ""
            ? `${data.accounts.length} tài khoản`
            : `${shown.length} / ${data.accounts.length} tài khoản`}
          <Input
            type="search"
            className="w-64 font-normal"
            aria-label="Tìm tài khoản"
            placeholder="Tìm theo email, tên hoặc lớp"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </CardTitle>
        {saved && (
          <p role="status" className="border-b px-4 py-2.5 text-ok">
            {saved}
          </p>
        )}
        <Table>
          <thead>
            <tr>
              <Th>Email</Th>
              <Th>Tên</Th>
              <Th>Vai trò</Th>
              <Th>Lớp</Th>
              <Th>Tạo lúc</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {shown.map((account) => (
              <Tr key={account.id}>
                <Td>{account.email}</Td>
                <Td>{account.displayName}</Td>
                <Td>
                  <Pill tone={account.role === "ta" ? "info" : "neutral"}>
                    {ROLES[account.role]}
                  </Pill>
                </Td>
                <Td className="text-muted">
                  {account.classes.map((group) => group.name).join(", ") || "–"}
                </Td>
                <Td className="text-muted">{shortDate(account.createdAt)}</Td>
                <Td className="text-right">
                  {account.role !== "admin" && (
                    <Button
                      variant="ghost"
                      aria-label={`Đặt lại mật khẩu của ${account.email}`}
                      onClick={() => {
                        setSaved("");
                        setChanging(account);
                      }}
                    >
                      Đặt lại mật khẩu
                    </Button>
                  )}
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
        {shown.length === 0 && (
          <p className="border-t p-4 text-muted">
            Không có tài khoản nào khớp.
          </p>
        )}
      </Card>
      {changing && (
        <SetPassword
          key={changing.id}
          account={changing}
          onClose={() => setChanging(null)}
          onSaved={() => {
            setSaved(`Đã đặt lại mật khẩu của ${changing.email}.`);
            setChanging(null);
          }}
        />
      )}
    </div>
  );
}
