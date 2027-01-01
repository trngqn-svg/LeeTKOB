import { toast } from "sonner";
import { ApiError } from "../lib/api.ts";
import { cn } from "../lib/cn.ts";

export const asApiError = (error: unknown) =>
  error instanceof ApiError
    ? error
    : new ApiError(0, "client-error", String(error));

/** The error as the contract names it: status, type and detail, then each wrong field. */
export function Problem({
  error,
  className,
}: {
  error: ApiError;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "rounded-md bg-bad/15 px-3 py-2 font-mono text-xs leading-relaxed text-bad",
        className,
      )}
    >
      <strong>
        {error.status > 0 && `${error.status} `}
        {error.slug}
      </strong>
      {" – "}
      {error.message}
      {error.fields.length > 0 && (
        <ul className="mt-1 list-disc pl-4">
          {error.fields.map((field, i) => (
            <li key={i}>
              {field.pointer || "/"}: {field.message}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function toastProblem(error: unknown) {
  const problem = asApiError(error);
  // The session's own message on the login page says it better.
  if (problem.slug === "unauthenticated") return;
  toast.custom(
    () => (
      <div className="w-[356px] rounded-lg border border-bad bg-panel">
        <Problem error={problem} />
      </div>
    ),
    { duration: 8000 },
  );
}

/** What a page shows while its data is missing: the error, or a loading line. */
export function Pending({ error }: { error: ApiError | null }) {
  return (
    <div className="mx-auto w-full max-w-[1080px] p-6">
      {error ? (
        <Problem error={error} />
      ) : (
        <p className="text-muted">Đang tải…</p>
      )}
    </div>
  );
}
