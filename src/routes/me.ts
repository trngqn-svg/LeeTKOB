import type { DatabaseSync } from "node:sqlite";
import type { FastifyInstance } from "fastify";
import { authenticate } from "../auth.ts";
import { sendProblem } from "../problems.ts";

// GET /me and GET /me/classes (docs/contract/get-me.md, get-my-classes.md): any role.
export function registerMe(
  app: FastifyInstance,
  db: DatabaseSync,
  now: () => Date,
) {
  const myClasses = db.prepare(`
    SELECT c.id, c.name
      FROM class_members m JOIN classes c ON c.id = m.class_id
     WHERE m.user_id = ?
     ORDER BY c.name`);

  app.get("/me", (request, reply) => {
    const user = authenticate(db, request.headers.authorization, now());
    if (!user) {
      return sendProblem(
        reply,
        "unauthenticated",
        "/me",
        "Send a valid Bearer token.",
      );
    }
    return reply.header("cache-control", "private, no-store").send(user);
  });

  app.get("/me/classes", (request, reply) => {
    const user = authenticate(db, request.headers.authorization, now());
    if (!user) {
      return sendProblem(
        reply,
        "unauthenticated",
        "/me/classes",
        "Send a valid Bearer token.",
      );
    }
    return reply
      .header("cache-control", "private, no-store")
      .send({ classes: myClasses.all(user.id) });
  });
}
