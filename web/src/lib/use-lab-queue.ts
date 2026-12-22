import { useSession } from "./session.tsx";
import type { Lab, ReviewQueue } from "./types.ts";
import { useResource, type Resource } from "./use-resource.ts";

/** A TA's view of one lab: the lab with its tests, and its review queue, kept fresh. */
export function useLabQueue(
  labId: string,
): Resource<{ lab: Lab; queue: ReviewQueue }> {
  const { api } = useSession();
  return useResource(
    `lab-queue/${labId}`,
    async (signal) => {
      const [lab, queue] = await Promise.all([
        api.lab(labId, signal, true),
        api.reviewQueue(labId, signal),
      ]);
      return { lab, queue };
    },
    ({ queue }) =>
      queue.labStatus === "published"
        ? null
        : queue.summary.unjudgedSubmissions > 0
          ? 2000
          : 10_000,
  );
}
