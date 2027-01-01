import { Route, Routes } from "react-router-dom";
import { TopBar } from "./components/top-bar.tsx";
import { useSession } from "./lib/session.tsx";
import { LoginPage } from "./pages/login.tsx";
import { AccountsPage } from "./pages/admin/accounts.tsx";
import { ClassesPage } from "./pages/admin/classes.tsx";
import { StudentLabPage } from "./pages/student/lab.tsx";
import { StudentLabsPage } from "./pages/student/labs.tsx";
import { SubmissionPage } from "./pages/submission.tsx";
import { AppealsPage } from "./pages/ta/appeals.tsx";
import { CreateLabPage } from "./pages/ta/create-lab.tsx";
import { TaLabPage } from "./pages/ta/lab.tsx";
import { TaLabsPage } from "./pages/ta/labs.tsx";
import { ReviewPage } from "./pages/ta/review.tsx";

const Message = ({ text }: { text: string }) => (
  <p className="p-6 text-center text-muted">{text}</p>
);

export function App() {
  const { user } = useSession();
  // The address stays, so the page the user asked for opens after the login.
  if (!user) return <LoginPage />;
  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <main className="min-h-0 flex-1 overflow-y-auto">
        {/* The role only picks the pages. The API checks it again on every request. */}
        {user.role === "admin" ? (
          <Routes>
            <Route index element={<AccountsPage />} />
            <Route path="classes" element={<ClassesPage />} />
            <Route path="*" element={<Message text="Không có trang này." />} />
          </Routes>
        ) : (
          <Routes>
            {user.role === "ta" ? (
              <>
                <Route index element={<TaLabsPage />} />
                <Route
                  path="classes/:classId/labs/new"
                  element={<CreateLabPage />}
                />
                <Route path="labs/:labId" element={<TaLabPage />} />
                <Route path="labs/:labId/review" element={<ReviewPage />} />
                <Route path="labs/:labId/appeals" element={<AppealsPage />} />
              </>
            ) : (
              <>
                <Route index element={<StudentLabsPage />} />
                <Route
                  path="results"
                  element={<StudentLabsPage publishedOnly />}
                />
                <Route path="labs/:labId" element={<StudentLabPage />} />
              </>
            )}
            <Route
              path="submissions/:submissionId"
              element={<SubmissionPage />}
            />
            <Route path="*" element={<Message text="Không có trang này." />} />
          </Routes>
        )}
      </main>
    </div>
  );
}
