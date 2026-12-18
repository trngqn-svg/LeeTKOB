import type { FastifyInstance } from "fastify";

// Liveness probe for the deployment (PA#5); no auth, no data.
export function registerHealth(app: FastifyInstance) {
  app.get("/health", () => ({ status: "ok" }));
  // The image build sets GIT_COMMIT (docker/app/Dockerfile): the container has no .git.
  app.get("/version", () => ({ commit: process.env.GIT_COMMIT || "unknown" }));
}
