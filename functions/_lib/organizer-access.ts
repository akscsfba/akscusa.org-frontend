import { z } from "astro/zod";
import {
  lookupAccount,
  type Organizer,
  type OrganizerEnv,
} from "./organizer-auth";
import { json } from "./workspace-session";

export async function members(db: D1Database) {
  // Read each revision and its assignments from the same snapshot.
  const users = await db
    .prepare(
      `SELECT github_id, github_login, role, revision,
    json_group_array(event_id) FILTER (WHERE event_id IS NOT NULL) AS assignments
    FROM organizers LEFT JOIN organizer_events USING (github_id)
    GROUP BY github_id ORDER BY github_login COLLATE NOCASE`,
    )
    .all<Organizer & { revision: string; assignments: string }>();
  return users.results.map(({ assignments, ...user }) => ({
    ...user,
    events: z.array(z.string()).parse(JSON.parse(assignments)),
  }));
}

const id = z.number().int().positive();
const revision = z.string().length(32);
const action = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("lookup"),
    login: z.string().regex(/^[a-z\d][a-z\d-]{0,38}$/i),
  }),
  z.object({ action: z.literal("revoke"), id, revision }),
  z.object({
    action: z.literal("save"),
    revision: revision.nullable(),
    id,
    login: z.string().min(1),
    role: z.enum(["admin", "organizer"]),
    events: z.array(z.string()),
  }),
]);

export async function changeAccess(
  env: OrganizerEnv,
  admin: Organizer,
  loadEvents: () => Promise<ReadonlyMap<string, unknown>>,
  input: unknown,
) {
  const parsed = action.safeParse(input);
  if (!parsed.success)
    return json(
      { error: "Check the GitHub username and event selection." },
      400,
    );
  const data = parsed.data;
  const db = env.REGISTRATIONS_DB;
  if (data.action === "lookup") {
    const account = await lookupAccount(data.login, env);
    if (account instanceof Response) return account;
    return account
      ? json(account)
      : json({ error: "No GitHub user found with that name." }, 404);
  }
  if (data.id === admin.github_id)
    return json({ error: "You cannot change your own access." }, 403);
  // Recheck the acting admin inside the write, including after GitHub lookup.
  const stillAdmin =
    "EXISTS (SELECT 1 FROM organizers WHERE github_id = ? AND role = 'admin')";
  const conflict = () =>
    json(
      { error: "Access changed. Reload the dashboard before trying again." },
      409,
    );
  if (data.action === "revoke") {
    const result = await db
      .prepare(
        `DELETE FROM organizers WHERE github_id = ? AND revision = ? AND ${stillAdmin}`,
      )
      .bind(data.id, data.revision, admin.github_id)
      .run();
    return result.meta.changes ? json({ ok: true }) : conflict();
  }
  const assigned = new Set(data.events);
  const events = assigned.size ? await loadEvents() : new Map();
  if (
    (data.role === "organizer") !== assigned.size > 0 ||
    data.events.some((event) => !events.has(event))
  )
    return json(
      {
        error:
          "Choose at least one available event for an organizer and none for an admin.",
      },
      400,
    );
  const account = await lookupAccount(data.login, env);
  if (account instanceof Response) return account;
  if (!account || account.id !== data.id)
    return json(
      { error: "GitHub account changed. Look up the username again." },
      409,
    );
  // Only the winning write can replace assignments in the same D1 batch.
  const next = crypto.randomUUID().replaceAll("-", "");
  const written =
    "EXISTS (SELECT 1 FROM organizers WHERE github_id = ? AND revision = ?)";
  const write =
    data.revision === null
      ? db
          .prepare(
            `INSERT INTO organizers (github_id, github_login, role, revision)
        SELECT ?, ?, ?, ? WHERE ${stillAdmin} ON CONFLICT(github_id) DO NOTHING`,
          )
          .bind(account.id, account.login, data.role, next, admin.github_id)
      : db
          .prepare(
            `UPDATE organizers SET github_login = ?, role = ?, revision = ?
        WHERE github_id = ? AND revision = ? AND ${stillAdmin}`,
          )
          .bind(
            account.login,
            data.role,
            next,
            account.id,
            data.revision,
            admin.github_id,
          );
  const [saved] = await db.batch([
    write,
    db
      .prepare(
        `DELETE FROM organizer_events WHERE github_id = ? AND ${written}`,
      )
      .bind(account.id, account.id, next),
    db
      .prepare(
        `INSERT INTO organizer_events (github_id, event_id)
      SELECT ?, value FROM json_each(?) WHERE ${written}`,
      )
      .bind(account.id, JSON.stringify([...assigned]), account.id, next),
  ]);
  return saved.meta.changes ? json({ ok: true }) : conflict();
}
