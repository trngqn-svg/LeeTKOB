import { useEffect, type ReactNode } from "react";
import { NavLink, useMatch } from "react-router-dom";
import { cn } from "../lib/cn.ts";
import { useSession, useUser } from "../lib/session.tsx";
import { APPEAL_DECIDED, useResource } from "../lib/use-resource.ts";
import { Button } from "./ui/button.tsx";
import { Pill } from "./ui/pill.tsx";

export const ROLES = { admin: "Admin", ta: "TA", student: "Sinh viên" };

function Tab({ to, children }: { to: string; children: ReactNode }) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        cn("hover:text-text", isActive ? "text-text" : "text-muted")
      }
    >
      {children}
    </NavLink>
  );
}

/** The TA's links for the lab on screen, with the number of appeals that wait. */
function LabTabs({ labId }: { labId: string }) {
  const { api } = useSession();
  const { data, reload } = useResource(
    `appeals-count/${labId}`,
    (signal) => api.appeals(labId, signal),
    () => 15_000,
  );
  useEffect(() => {
    window.addEventListener(APPEAL_DECIDED, reload);
    return () => window.removeEventListener(APPEAL_DECIDED, reload);
  }, [reload]);
  return (
    <>
      <Tab to={`/labs/${labId}`}>Tổng quan</Tab>
      <Tab to={`/labs/${labId}/review`}>Review</Tab>
      <Tab to={`/labs/${labId}/appeals`}>
        Phúc khảo{data && data.pendingCount > 0 && ` (${data.pendingCount})`}
      </Tab>
    </>
  );
}

export function TopBar() {
  const { signOut } = useSession();
  const user = useUser();
  const labId = useMatch("/labs/:labId/*")?.params.labId;
  return (
    <header className="flex h-12 shrink-0 items-center gap-6 border-b bg-panel px-4">
      <NavLink to="/" className="text-base font-bold text-accent">
        LeeTKOB
      </NavLink>
      <nav className="flex gap-4">
        <Tab to="/">{user.role === "admin" ? "Tài khoản" : "Lab"}</Tab>
        {user.role === "admin" && <Tab to="/classes">Lớp</Tab>}
        {user.role === "student" && <Tab to="/results">Kết quả</Tab>}
        {user.role === "ta" && labId && <LabTabs labId={labId} />}
      </nav>
      <div className="ml-auto flex items-center gap-3">
        <Pill>{ROLES[user.role]}</Pill>
        <span>{user.displayName}</span>
        <Button variant="outline" onClick={signOut}>
          Đăng xuất
        </Button>
      </div>
    </header>
  );
}
