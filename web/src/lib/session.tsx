import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createApi, type Api } from "./api.ts";
import type { LoginAnswer, User } from "./types.ts";

// The token lives in sessionStorage: it goes when the tab closes, never travels in a
// URL or a cookie, and two tabs can hold a TA and a student side by side.
const KEY = "leetkob.session";

type Stored = Pick<LoginAnswer, "token" | "expiresAt" | "user">;

function read(): Stored | null {
  try {
    const stored = JSON.parse(
      sessionStorage.getItem(KEY) ?? "null",
    ) as Stored | null;
    return stored && new Date(stored.expiresAt) > new Date() ? stored : null;
  } catch {
    return null;
  }
}

interface SessionValue {
  api: Api;
  user: User | null;
  /** True when the server refused the token, so the login page can say why. */
  expired: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [stored, setStored] = useState(read);
  const [expired, setExpired] = useState(false);
  const token = useRef(stored?.token ?? null);

  const store = useCallback((next: Stored | null) => {
    token.current = next?.token ?? null;
    if (next) sessionStorage.setItem(KEY, JSON.stringify(next));
    else sessionStorage.removeItem(KEY);
    setStored(next);
  }, []);

  const api = useMemo(
    () =>
      createApi({
        token: () => token.current,
        onUnauthenticated: () => {
          if (token.current === null) return;
          store(null);
          setExpired(true);
        },
      }),
    [store],
  );

  const value = useMemo<SessionValue>(
    () => ({
      api,
      user: stored?.user ?? null,
      expired,
      signIn: async (email, password) => {
        const { token, expiresAt, user } = await api.login(email, password);
        store({ token, expiresAt, user });
        setExpired(false);
      },
      signOut: () => {
        store(null);
        sessionStorage.clear(); // The code drafts too: the next user may be another student.
        setExpired(false);
      },
    }),
    [api, stored, expired, store],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession needs a SessionProvider.");
  return value;
}

/** For the pages behind the login, where a user always exists. */
export function useUser(): User {
  const { user } = useSession();
  if (!user) throw new Error("useUser needs a signed-in user.");
  return user;
}
