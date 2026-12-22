import { describe, expect, it, vi } from "vitest";
import { readConstraint } from "../../src/judge/constraints.ts";
import { ApiError, createApi } from "../../web/src/lib/api.ts";
import { previewConstraint } from "../../web/src/lib/constraint.ts";
import {
  nextPending,
  publishBlocker,
  queueEntries,
} from "../../web/src/lib/review.ts";
import { evidenceAt, parseLineList } from "../../web/src/lib/source.ts";
import type { ReviewItem, ReviewQueue } from "../../web/src/lib/types.ts";

// The parts of web/src/lib that need no browser and no package of web/.

describe("createApi", () => {
  function setup(status: number, body: string, token: string | null = "tok") {
    const fetcher = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response(body, { status })),
    );
    const onUnauthenticated = vi.fn();
    const api = createApi({ token: () => token, onUnauthenticated }, fetcher);
    return { api, fetcher, onUnauthenticated };
  }
  const problem = (slug: string, status: number, extra = {}) =>
    JSON.stringify({
      type: `https://leetkob.example/problems/${slug}`,
      title: "A title",
      status,
      instance: "/x",
      ...extra,
    });

  it("gives the contract's error name, status, detail and fields", async () => {
    const { api, onUnauthenticated } = setup(
      422,
      problem("validation-failed", 422, {
        detail: "One field is wrong.",
        errors: [{ pointer: "/reason", message: "Required." }],
      }),
    );
    const error = await api.appeal("sub-1", "C1", "").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      slug: "validation-failed",
      message: "One field is wrong.",
      fields: [{ pointer: "/reason", message: "Required." }],
    });
    expect(onUnauthenticated).not.toHaveBeenCalled();
  });

  it("ends the session on unauthenticated, not on a wrong password", async () => {
    const expired = setup(401, problem("unauthenticated", 401));
    await expect(expired.api.classes()).rejects.toMatchObject({ status: 401 });
    expect(expired.onUnauthenticated).toHaveBeenCalledOnce();

    const wrong = setup(401, problem("invalid-credentials", 401), null);
    await expect(wrong.api.login("a@b.example", "x")).rejects.toMatchObject({
      slug: "invalid-credentials",
      message: "A title",
    });
    expect(wrong.onUnauthenticated).not.toHaveBeenCalled();
  });

  it("keeps the status of an answer that is not problem+json", async () => {
    const { api } = setup(502, "<html>Bad gateway</html>");
    await expect(api.classes()).rejects.toMatchObject({
      status: 502,
      slug: "http-error",
    });
  });

  it("sends Publish with the key, and no note when there is none", async () => {
    const { api, fetcher } = setup(201, "{}");
    await api.publish("lab/1", "key-1", "");
    const [path, init] = fetcher.mock.calls[0] ?? [];
    expect(path).toBe("/labs/lab%2F1/publish");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer tok",
      "Idempotency-Key": "key-1",
      "Content-Type": "application/json",
    });
    expect(init?.body).toBe('{"confirm":true}');
  });
});

describe("previewConstraint", () => {
  it.each([
    "Do not use `std::sort`, `qsort` or `std::sort`.",
    "  Do not call `std::reverse`.",
    "Do not use any library.",
    "Do not use ``.",
    "do not use `std::sort`.",
    "Do not allocate `new` arrays.",
    "Sort in place, without a second array.",
    "",
  ])("reads %j as the server does", (text) => {
    const { kind, bannedNames } = readConstraint({
      code: "C1",
      text,
      deduction: 1,
    });
    expect(previewConstraint(text)).toEqual({ kind, bannedNames });
  });
});

describe("evidence lines", () => {
  it("reads single lines and ranges, sorted and once each", () => {
    expect(parseLineList(" 16-18, 14 17;3 ")).toEqual([3, 14, 16, 17, 18]);
    expect(parseLineList("")).toEqual([]);
  });

  it.each(["0", "a", "5-3", "1.5", "-2", "1-", "1-999999"])(
    "refuses %j",
    (text) => {
      expect(parseLineList(text)).toBeNull();
    },
  );

  it("takes each line's text from the source, without a CR", () => {
    expect(evidenceAt("one\r\n  two\r\n", [2])).toEqual([
      { line: 2, text: "  two" },
    ]);
    expect(evidenceAt("one", [2])).toBeNull();
  });
});

describe("the review queue", () => {
  const item = (id: number, status: ReviewItem["status"]): ReviewItem => ({
    id,
    status,
    reason: "violation",
    finalVerdict: status === "reviewed" ? "pass" : null,
    finalEvidence: null,
    note: null,
    reviewedBy: null,
    reviewedAt: null,
  });
  function queueOf(
    items: (ReviewItem | null)[],
    summary: Partial<ReviewQueue["summary"]> = {},
  ): ReviewQueue {
    return {
      labId: "lab-1",
      labStatus: "open",
      summary: {
        submissions: items.length,
        pendingReviews: 0,
        unjudgedSubmissions: 0,
        failedSubmissions: 0,
        ...summary,
      },
      constraints: [
        { code: "C1", text: "A rule", kind: "semantic", deduction: 2 },
      ],
      submissions: items.map((reviewItem, i) => ({
        submissionId: `sub-${i}`,
        studentId: "u-1",
        studentName: "Student",
        status: "judged",
        judgeResult: "accepted",
        createdAt: "2026-12-20T00:00:00.000Z",
        verdicts: [
          {
            constraintCode: "C1",
            deduction: 2,
            verdict: "violation",
            decidedBy: "model",
            reasonCode: null,
            evidence: [],
            reviewItem,
          },
        ],
      })),
    };
  }
  const now = new Date("2026-12-22T00:00:00.000Z");

  it("lists only the verdicts that have a review item", () => {
    const entries = queueEntries(
      queueOf([item(1, "pending"), null, item(2, "reviewed")]),
    );
    expect(entries.map((entry) => entry.item.id)).toEqual([1, 2]);
  });

  it("goes to the next pending item, wraps, and stops when none is left", () => {
    const entries = queueEntries(
      queueOf([item(1, "pending"), item(2, "reviewed"), item(3, "pending")]),
    );
    expect(nextPending(entries, 1)).toBe(3);
    expect(nextPending(entries, 3)).toBe(1);
    expect(nextPending(entries.slice(0, 1), 1)).toBeNull();
  });

  it("names what blocks Publish as the contract does", () => {
    expect(publishBlocker(queueOf([]), null, now)).toBeNull();
    expect(
      publishBlocker(queueOf([]), "2026-12-21T00:00:00.000Z", now),
    ).toBeNull();
    expect(
      publishBlocker(queueOf([]), "2026-12-23T00:00:00.000Z", now)?.slug,
    ).toBe("deadline-not-passed");
    for (const blocked of [
      { pendingReviews: 1 },
      { unjudgedSubmissions: 1 },
      { failedSubmissions: 1 },
    ]) {
      expect(publishBlocker(queueOf([], blocked), null, now)?.slug).toBe(
        "reviews-pending",
      );
    }
  });
});
