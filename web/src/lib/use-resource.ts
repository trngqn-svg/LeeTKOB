import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "./api.ts";

/** Sent on `window` after a TA decides an appeal, so the count in the top bar follows at once. */
export const APPEAL_DECIDED = "leetkob:appeal-decided";

export interface Resource<T> {
  data: T | null;
  error: ApiError | null;
  /** Loads again now; the data on screen stays until the answer comes. */
  reload: () => void;
}

/**
 * Loads `load()` and again after `pollMs(data)` milliseconds, until that returns null.
 * A new `key` forgets the old data. The next request starts only after the last answer,
 * so slow answers never pile up. While polling, a failed request keeps the data on
 * screen and is tried again, unless the server refused it (4xx other than 429).
 */
export function useResource<T>(
  key: string,
  load: (signal: AbortSignal) => Promise<T>,
  pollMs: (data: T) => number | null = () => null,
): Resource<T> {
  const [state, setState] = useState<{
    key: string;
    data: T | null;
    error: ApiError | null;
  }>({ key, data: null, error: null });
  const [round, setRound] = useState(0);
  const latest = useRef({ load, pollMs });
  useEffect(() => {
    latest.current = { load, pollMs };
  });

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function run() {
      let wait: number | null;
      try {
        const data = await latest.current.load(controller.signal);
        if (controller.signal.aborted) return;
        setState({ key, data, error: null });
        wait = latest.current.pollMs(data);
      } catch (thrown) {
        if (controller.signal.aborted) return;
        const error =
          thrown instanceof ApiError
            ? thrown
            : new ApiError(0, "client-error", String(thrown));
        setState((old) => ({
          key,
          data: old.key === key ? old.data : null,
          error,
        }));
        const refused =
          error.status >= 400 && error.status < 500 && error.status !== 429;
        wait = refused ? null : 5000;
      }
      if (wait !== null) timer = setTimeout(() => void run(), wait);
    }

    void run();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [key, round]);

  const reload = useCallback(() => setRound((n) => n + 1), []);
  // Until the effect runs for a new key, the old key's data must not show.
  return state.key === key
    ? { data: state.data, error: state.error, reload }
    : { data: null, error: null, reload };
}
