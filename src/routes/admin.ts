import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { authenticate } from "../auth.ts";
import { hashPassword } from "../password.ts";
import { sendProblem } from "../problems.ts";
import { escapePointer, type FieldError } from "./publish.ts";

// Accounts and classes, for the role admin only: docs/contract/list-users.md, create-user.md,
// set-user-password.md, list-classes.md, create-class.md, add-class-member.md and
// remove-class-member.md. Nothing here creates or changes an admin account.

// One "@" with text on both sides, and no space.
const EMAIL = /^[^\s@]+@[^\s@]+$/;

/** One rule per allowed field: the value to store, or the message of the error. */
type Rules = Record<string, (value: unknown) => { value: string } | string>;

const trimmed =
  (max: number): Rules[string] =>
  (value) => {
    const text = typeof value === "string" ? value.trim() : "";
    return text.length >= 1 && text.length <= max
      ? { value: text }
      : `Required: 1 to ${max} characters after trimming.`;
  };

const password: Rules[string] = (value) =>
  typeof value === "string" && value.length >= 8 && value.length <= 128
    ? { value }
    : "Required: 8 to 128 characters.";

const USER_RULES: Rules = {
  email: (value) => {
    const email = typeof value === "string" ? value.trim() : "";
    return email.length <= 254 && EMAIL.test(email)
      ? { value: email }
      : "Required: an email of 3 to 254 characters, with one @ and no space.";
  },
  displayName: trimmed(100),
  role: (value) =>
    value === "ta" || value === "student"
      ? { value }
      : 'Required: "ta" or "student".',
  password,
};
const PASSWORD_RULES: Rules = { password };

/** Checks the whole body, so the answer names every wrong field at once. */
function readBody(body: unknown, rules: Rules) {
  const errors: FieldError[] = [];
  const values: Record<string, string> = {};
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    errors.push({ pointer: "", message: "Body must be a JSON object." });
    return { errors, values };
  }
  const fields = body as Record<string, unknown>;
  for (const key of Object.keys(fields)) {
    if (!Object.hasOwn(rules, key)) {
      errors.push({
        pointer: `/${escapePointer(key)}`,
        message: "Unknown field.",
      });
    }
  }
  for (const [key, rule] of Object.entries(rules)) {
    const read = rule(fields[key]);
    if (typeof read === "string") {
      errors.push({ pointer: `/${key}`, message: read });
    } else {
      values[key] = read.value;
    }
  }
  return { errors, values };
}

interface UserRow {
  id: string;
  email: string;
  displayName: string;
  role: string;
  createdAt: string;
}

export function registerAdmin(
  app: FastifyInstance,
  db: DatabaseSync,
  now: () => Date,
) {
  // Never the password hash: these columns are the answer.
  const USER = `SELECT id, email, display_name AS displayName, role,
                       created_at AS createdAt FROM users`;
  const listUsers = db.prepare(`${USER} ORDER BY email`);
  const findUser = db.prepare(`${USER} WHERE id = ?`);
  const listMembers = db.prepare(`
    SELECT m.user_id AS userId, c.id, c.name
      FROM class_members m JOIN classes c ON c.id = m.class_id
     ORDER BY c.name`);
  const classesOf = db.prepare(`
    SELECT c.id, c.name
      FROM class_members m JOIN classes c ON c.id = m.class_id
     WHERE m.user_id = ?
     ORDER BY c.name`);
  // The database decides who is first, so a taken email or name is no error 500.
  const addUser = db.prepare(`
    INSERT INTO users (id, email, display_name, role, password_hash, created_at)
    VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (email) DO NOTHING`);
  const setPassword = db.prepare(
    "UPDATE users SET password_hash = ? WHERE id = ?",
  );
  const endSessions = db.prepare("DELETE FROM sessions WHERE user_id = ?");
  const listClasses = db.prepare(
    "SELECT id, name, created_at AS createdAt FROM classes ORDER BY name",
  );
  const findClass = db.prepare("SELECT 1 FROM classes WHERE id = ?");
  const addClass = db.prepare(`
    INSERT INTO classes (id, name, created_at) VALUES (?, ?, ?)
    ON CONFLICT (name) DO NOTHING`);
  const addMember = db.prepare(
    "INSERT INTO class_members (class_id, user_id) VALUES (?, ?) ON CONFLICT DO NOTHING",
  );
  const isOnlyTa = db.prepare(`
    SELECT 1 FROM class_members
     WHERE class_id = :classId AND user_id = :userId AND NOT EXISTS (
       SELECT 1 FROM class_members m JOIN users u ON u.id = m.user_id
        WHERE m.class_id = :classId AND m.user_id <> :userId AND u.role = 'ta')`);
  const removeMember = db.prepare(
    "DELETE FROM class_members WHERE class_id = ? AND user_id = ?",
  );

  const classRules: Rules = {
    name: trimmed(100),
    taId: (value) => {
      const user =
        typeof value === "string"
          ? (findUser.get(value) as UserRow | undefined)
          : undefined;
      return user?.role === "ta"
        ? { value: user.id }
        : "Required: the id of a TA account.";
    },
  };

  /** The checks every endpoint starts with. False when the problem is already sent. */
  function isAdmin(
    request: FastifyRequest,
    reply: FastifyReply,
    instance: string,
  ): boolean {
    const user = authenticate(db, request.headers.authorization, now());
    if (!user) {
      sendProblem(
        reply,
        "unauthenticated",
        instance,
        "Send a valid Bearer token.",
      );
      return false;
    }
    if (user.role !== "admin") {
      sendProblem(
        reply,
        "role-not-allowed",
        instance,
        `Role ${user.role} cannot manage accounts and classes.`,
        { requiredRole: "admin" },
      );
      return false;
    }
    return true;
  }

  const invalid = (
    reply: FastifyReply,
    instance: string,
    errors: FieldError[],
  ) =>
    sendProblem(
      reply,
      "validation-failed",
      instance,
      "The body breaks the rules of the contract.",
      { errors },
    );

  const unknownUser = (reply: FastifyReply, instance: string) =>
    sendProblem(reply, "user-not-found", instance, "No account has this id.");

  const adminProtected = (reply: FastifyReply, instance: string) =>
    sendProblem(
      reply,
      "admin-account-protected",
      instance,
      "An admin account is changed only on the server, by the seed command.",
    );

  const sendJson = (reply: FastifyReply, body: unknown) =>
    reply.header("cache-control", "private, no-store").send(body);

  const sendUser = (reply: FastifyReply, userId: string) =>
    sendJson(reply, {
      ...findUser.get(userId),
      classes: classesOf.all(userId),
    });

  app.get("/users", (request, reply) => {
    if (!isAdmin(request, reply, "/users")) return reply;
    const classes = new Map<string, { id: string; name: string }[]>();
    for (const { userId, id, name } of listMembers.all() as unknown as {
      userId: string;
      id: string;
      name: string;
    }[]) {
      const list = classes.get(userId) ?? [];
      list.push({ id, name });
      classes.set(userId, list);
    }
    return sendJson(reply, {
      users: (listUsers.all() as unknown as UserRow[]).map((user) => ({
        ...user,
        classes: classes.get(user.id) ?? [],
      })),
    });
  });

  app.post("/users", (request, reply) => {
    const instance = "/users";
    if (!isAdmin(request, reply, instance)) return reply;
    const { errors, values } = readBody(request.body, USER_RULES);
    if (errors.length > 0) return invalid(reply, instance, errors);

    const id = `u-${randomUUID()}`;
    const { changes } = addUser.run(
      id,
      values.email!,
      values.displayName!,
      values.role!,
      hashPassword(values.password!),
      now().toISOString(),
    );
    if (changes === 0) {
      return sendProblem(
        reply,
        "email-taken",
        instance,
        "Another account signs in with this email.",
      );
    }
    return sendUser(reply.code(201).header("location", `/users/${id}`), id);
  });

  app.put<{ Params: { userId: string } }>(
    "/users/:userId/password",
    (request, reply) => {
      const { userId } = request.params;
      const instance = `/users/${userId}/password`;
      if (!isAdmin(request, reply, instance)) return reply;
      const user = findUser.get(userId) as UserRow | undefined;
      if (!user) return unknownUser(reply, instance);
      const { errors, values } = readBody(request.body, PASSWORD_RULES);
      if (errors.length > 0) return invalid(reply, instance, errors);
      if (user.role === "admin") return adminProtected(reply, instance);

      const hash = hashPassword(values.password!);
      db.exec("BEGIN IMMEDIATE");
      try {
        setPassword.run(hash, userId);
        endSessions.run(userId);
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
      return sendUser(reply, userId);
    },
  );

  app.get("/classes", (request, reply) => {
    if (!isAdmin(request, reply, "/classes")) return reply;
    return sendJson(reply, { classes: listClasses.all() });
  });

  app.post("/classes", (request, reply) => {
    const instance = "/classes";
    if (!isAdmin(request, reply, instance)) return reply;
    const { errors, values } = readBody(request.body, classRules);
    if (errors.length > 0) return invalid(reply, instance, errors);

    const id = `class-${randomUUID()}`;
    const name = values.name!;
    const createdAt = now().toISOString();
    let created = false;
    db.exec("BEGIN IMMEDIATE");
    try {
      created = addClass.run(id, name, createdAt).changes === 1;
      if (created) addMember.run(id, values.taId!);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    if (!created) {
      return sendProblem(
        reply,
        "class-name-taken",
        instance,
        "Choose another name for the class.",
      );
    }
    return sendJson(reply.code(201).header("location", `/classes/${id}`), {
      id,
      name,
      createdAt,
    });
  });

  // PUT and DELETE differ only in the statement they run; both can be repeated.
  for (const [method, change] of [
    ["PUT", addMember],
    ["DELETE", removeMember],
  ] as const) {
    app.route<{ Params: { classId: string; userId: string } }>({
      method,
      url: "/classes/:classId/members/:userId",
      handler: (request, reply) => {
        const { classId, userId } = request.params;
        const instance = `/classes/${classId}/members/${userId}`;
        if (!isAdmin(request, reply, instance)) return reply;
        if (!findClass.get(classId)) {
          return sendProblem(
            reply,
            "class-not-found",
            instance,
            "No class has this id.",
          );
        }
        const user = findUser.get(userId) as UserRow | undefined;
        if (!user) return unknownUser(reply, instance);
        if (user.role === "admin") return adminProtected(reply, instance);
        if (
          method === "DELETE" &&
          user.role === "ta" &&
          isOnlyTa.get({ classId, userId })
        ) {
          return sendProblem(
            reply,
            "last-ta",
            instance,
            "Add another TA to the class first.",
          );
        }
        change.run(classId, userId);
        return sendUser(reply, userId);
      },
    });
  }
}
