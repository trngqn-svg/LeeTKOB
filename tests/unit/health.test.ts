import { expect, it, vi } from "vitest";
import { buildApp } from "../../src/app.ts";
import { createStore } from "../../src/store.ts";

it("GET /health answers ok without auth", async () => {
  const app = buildApp(createStore({ users: [], labs: [] }));
  const res = await app.inject({ method: "GET", url: "/health" });
  expect(res.statusCode).toBe(200);
  expect(res.json()).toEqual({ status: "ok" });
});

it("GET /version answers the build's commit without auth", async () => {
  vi.stubEnv("GIT_COMMIT", "e5f67fdc3f1d2a0b9c8e7d6f5a4b3c2d1e0f9a8b");
  const app = buildApp(createStore({ users: [], labs: [] }));
  const res = await app.inject({ method: "GET", url: "/version" });
  expect(res.statusCode).toBe(200);
  expect(res.json()).toEqual({
    commit: "e5f67fdc3f1d2a0b9c8e7d6f5a4b3c2d1e0f9a8b",
  });
  vi.unstubAllEnvs();
});

it("GET /version says unknown when the build got no commit", async () => {
  vi.stubEnv("GIT_COMMIT", "");
  const app = buildApp(createStore({ users: [], labs: [] }));
  const res = await app.inject({ method: "GET", url: "/version" });
  expect(res.json()).toEqual({ commit: "unknown" });
  vi.unstubAllEnvs();
});
