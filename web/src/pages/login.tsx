import { useState } from "react";
import { Problem } from "../components/problem.tsx";
import { Button } from "../components/ui/button.tsx";
import { Card } from "../components/ui/card.tsx";
import { Field, Input } from "../components/ui/field.tsx";
import { ApiError } from "../lib/api.ts";
import { useSession } from "../lib/session.tsx";

export function LoginPage() {
  const { signIn, expired } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
    } catch (thrown) {
      setBusy(false);
      setError(
        thrown instanceof ApiError
          ? thrown
          : new ApiError(0, "client-error", String(thrown)),
      );
    }
  }

  return (
    <main className="flex h-full items-center justify-center p-4">
      <Card className="w-full max-w-sm p-6">
        <h1 className="text-2xl font-bold text-accent">LeeTKOB</h1>
        <p className="mt-1 mb-5 text-muted">
          Nộp bài C++ và duyệt ràng buộc của lab.
        </p>
        {expired && !error && (
          <p className="mb-4 rounded-md bg-warn/15 px-3 py-2 text-warn">
            Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.
          </p>
        )}
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <Field label="Email">
            <Input
              type="email"
              autoComplete="username"
              required
              autoFocus
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </Field>
          <Field label="Mật khẩu">
            <Input
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </Field>
          {error && <Problem error={error} />}
          <Button
            type="submit"
            variant="accent"
            className="w-full"
            disabled={busy}
          >
            {busy ? "Đang đăng nhập…" : "Đăng nhập"}
          </Button>
        </form>
      </Card>
    </main>
  );
}
