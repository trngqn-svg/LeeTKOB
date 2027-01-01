import type {
  Account,
  NewAccount,
  AppealList,
  Appeal,
  ClassSummary,
  Evidence,
  Lab,
  LabSummary,
  LoginAnswer,
  NewLab,
  Publication,
  ReviewQueue,
  Submission,
  SubmissionSummary,
  SubmitAnswer,
} from "./types.ts";

/** A refused request. `slug` is the end of the problem's `type`, the name in the contract. */
export class ApiError extends Error {
  readonly status: number;
  readonly slug: string;
  readonly fields: { pointer: string; message: string }[];

  constructor(
    status: number,
    slug: string,
    detail: string,
    fields: { pointer: string; message: string }[] = [],
  ) {
    super(detail);
    this.name = "ApiError";
    this.status = status;
    this.slug = slug;
    this.fields = fields;
  }
}

/** Reads an error answer. Anything that is not problem+json (a proxy's page) keeps its status. */
export async function readProblem(response: Response): Promise<ApiError> {
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON: the status below is all there is to show.
  }
  const problem = (typeof body === "object" && body !== null ? body : {}) as {
    type?: unknown;
    title?: unknown;
    detail?: unknown;
    errors?: unknown;
  };
  const slug =
    typeof problem.type === "string"
      ? (problem.type.split("/").pop() ?? "")
      : "";
  const detail = [problem.detail, problem.title].find(
    (text) => typeof text === "string" && text !== "",
  ) as string | undefined;
  return new ApiError(
    response.status,
    slug || "http-error",
    detail ?? `Máy chủ trả lời HTTP ${response.status}.`,
    Array.isArray(problem.errors)
      ? (problem.errors as { pointer: string; message: string }[])
      : [],
  );
}

export interface Session {
  token: () => string | null;
  /** Called when the server no longer accepts the token (expired or unknown). */
  onUnauthenticated: () => void;
}

interface Options {
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
}

export function createApi(session: Session, fetcher: typeof fetch = fetch) {
  async function call<T>(
    method: "GET" | "POST" | "PUT" | "DELETE",
    path: string,
    { body, headers = {}, signal }: Options = {},
  ): Promise<T> {
    const token = session.token();
    let response: Response;
    try {
      response = await fetcher(path, {
        method,
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...headers,
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        ...(signal ? { signal } : {}),
      });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new ApiError(0, "network", "Không kết nối được tới máy chủ.");
    }
    if (!response.ok) {
      const problem = await readProblem(response);
      if (problem.slug === "unauthenticated") session.onUnauthenticated();
      throw problem;
    }
    return (await response.json()) as T;
  }

  const id = encodeURIComponent;
  return {
    login: (email: string, password: string) =>
      call<LoginAnswer>("POST", "/auth/login", { body: { email, password } }),
    classes: async (signal?: AbortSignal) =>
      (
        await call<{ classes: ClassSummary[] }>("GET", "/me/classes", {
          signal,
        })
      ).classes,
    labs: async (classId: string, signal?: AbortSignal) =>
      (
        await call<{ labs: LabSummary[] }>(
          "GET",
          `/classes/${id(classId)}/labs`,
          { signal },
        )
      ).labs,
    lab: (labId: string, signal?: AbortSignal, withTests = false) =>
      call<Lab>(
        "GET",
        `/labs/${id(labId)}${withTests ? "?include=tests" : ""}`,
        {
          signal,
        },
      ),
    createLab: (classId: string, lab: NewLab) =>
      call<Lab>("POST", `/classes/${id(classId)}/labs`, { body: lab }),
    submissions: async (labId: string, signal?: AbortSignal) =>
      (
        await call<{ submissions: SubmissionSummary[] }>(
          "GET",
          `/labs/${id(labId)}/submissions`,
          { signal },
        )
      ).submissions,
    submit: (labId: string, sourceCode: string) =>
      call<SubmitAnswer>("POST", `/labs/${id(labId)}/submissions`, {
        body: { sourceCode },
      }),
    submission: (submissionId: string, signal?: AbortSignal) =>
      call<Submission>("GET", `/submissions/${id(submissionId)}`, { signal }),
    appeal: (submissionId: string, constraintCode: string, reason: string) =>
      call<Appeal>("POST", `/submissions/${id(submissionId)}/appeals`, {
        body: { constraintCode, reason },
      }),
    reviewQueue: (labId: string, signal?: AbortSignal) =>
      call<ReviewQueue>("GET", `/labs/${id(labId)}/review-queue`, { signal }),
    decideReview: (
      itemId: number,
      decision: {
        finalVerdict: "pass" | "violation";
        evidence: Evidence[];
        note: string | null;
      },
    ) =>
      call<{ pendingReviews: number }>(
        "POST",
        `/review-items/${itemId}/decision`,
        { body: decision },
      ),
    publish: (labId: string, idempotencyKey: string, note: string) =>
      call<Publication>("POST", `/labs/${id(labId)}/publish`, {
        body: note === "" ? { confirm: true } : { confirm: true, note },
        headers: { "Idempotency-Key": idempotencyKey },
      }),
    appeals: (labId: string, signal?: AbortSignal) =>
      call<AppealList>("GET", `/labs/${id(labId)}/appeals`, { signal }),
    accounts: async (signal?: AbortSignal) =>
      (await call<{ users: Account[] }>("GET", "/users", { signal })).users,
    createAccount: (account: NewAccount) =>
      call<Account>("POST", "/users", { body: account }),
    setPassword: (userId: string, password: string) =>
      call<Account>("PUT", `/users/${id(userId)}/password`, {
        body: { password },
      }),
    allClasses: async (signal?: AbortSignal) =>
      (await call<{ classes: ClassSummary[] }>("GET", "/classes", { signal }))
        .classes,
    createClass: (name: string, taId: string) =>
      call<ClassSummary>("POST", "/classes", { body: { name, taId } }),
    addMember: (classId: string, userId: string) =>
      call<Account>("PUT", `/classes/${id(classId)}/members/${id(userId)}`),
    removeMember: (classId: string, userId: string) =>
      call<Account>("DELETE", `/classes/${id(classId)}/members/${id(userId)}`),
    decideAppeal: (
      appealId: number,
      decision: "accepted" | "rejected",
      reason: string,
    ) =>
      call<{ appeal: Appeal; mark: number }>(
        "POST",
        `/appeals/${appealId}/decision`,
        { body: { decision, reason } },
      ),
  };
}

export type Api = ReturnType<typeof createApi>;
