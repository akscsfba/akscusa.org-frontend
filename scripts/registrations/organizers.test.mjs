import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { onRequest as signIn } from "#functions/api/auth/github/login";
import { onRequestGet as callback } from "#functions/callback";
import { onRequest as logout } from "#functions/api/auth/logout";
import {
  onRequestGet as list,
  onRequestPost as access,
} from "#functions/api/organizers/index";
import { onRequest as dashboard } from "#functions/api/registrations/index";
import { onRequest as attendees } from "#functions/api/registrations/[eventId]";
import { ensureEventTable } from "#functions/_lib/event-table";

const origin = "https://example.org";
let db;
let user;
let manifest;
const database = {
  prepare(sql) {
    const statement = db.prepare(sql);
    return {
      bind(...args) {
        return {
          all: () => ({ results: statement.all(...args) }),
          first: () => statement.get(...args),
          run: () => ({ meta: statement.run(...args) }),
          raw() {
            statement.setReturnArrays(true);
            return statement.all(...args);
          },
        };
      },
      all: () => ({ results: statement.all() }),
      run: () => ({ meta: statement.run() }),
    };
  },
  batch(statements) {
    db.exec("BEGIN");
    try {
      const result = statements.map((statement) => statement.run());
      db.exec("COMMIT");
      return result;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  },
};

beforeEach(() => {
  manifest = () =>
    Response.json({ open: { eventTitle: "Workshop", questions: [] } });
  db = new DatabaseSync(":memory:");
  db.exec(readFileSync("migrations/registrations/0004_organizers.sql", "utf8"));
  db.exec(
    "INSERT INTO organizers (github_id,github_login,role) VALUES (1,'first','admin')",
  );
  user = { id: 1, login: "first", type: "User" };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, options) => {
      expect(options.redirect).toBe("manual");
      if (url === "https://github.com/login/oauth/access_token")
        return Response.json({ access_token: "synthetic" });
      if (url === "https://api.github.com/user") {
        expect(options.headers.Authorization).toBe("Bearer synthetic");
        return Response.json(user);
      }
      expect(url).toBe("https://api.github.com/users/second");
      expect(options.headers.Authorization).toBe(`Basic ${btoa("test:test")}`);
      return Response.json({ id: 2, login: "second", type: "User" });
    }),
  );
});

afterEach(() => {
  db.close();
  vi.unstubAllGlobals();
});

const routes = new Map([
  [signIn, "auth/github/login"],
  [logout, "auth/logout"],
  [list, "organizers/"],
  [access, "organizers/"],
  [dashboard, "registrations/"],
  [attendees, "registrations/"],
]);

function call(handler, cookie = "", body, from = origin, suffix = "") {
  return handler({
    request: new Request(
      `${origin}/${handler === callback ? "callback" : `api/${routes.get(handler)}`}${suffix}`,
      {
        method: body ? "POST" : "GET",
        headers: { Cookie: cookie, Origin: from },
        body: JSON.stringify(body),
      },
    ),
    params: { eventId: suffix.split("?")[0] },
    env: {
      REGISTRATIONS_DB: database,
      ALLOWED_DOMAINS: "example.org",
      GITHUB_CLIENT_ID: "test",
      GITHUB_CLIENT_SECRET: "test",
      CMS_WORKSPACES_ENABLED: "true",
      ASSETS: { fetch: manifest },
    },
  });
}

async function login() {
  const start = await call(signIn);
  const url = new URL(start.headers.get("location"));
  expect(url.searchParams.get("redirect_uri")).toBe(`${origin}/callback`);
  expect(url.searchParams.get("scope")).toBe("read:user");
  const cookie = start.headers.get("set-cookie").split(";")[0];
  const result = await call(
    callback,
    cookie,
    undefined,
    origin,
    `?code=test&state=${url.searchParams.get("state")}`,
  );
  return result.headers
    .getSetCookie()
    .find((value) => value.startsWith("__Host-organizer="))
    .split(";")[0];
}

it("keeps CMS popup sign-in separate even when an organizer login is in progress", async () => {
  const start = await call(signIn);
  const cookie = start.headers.get("set-cookie").split(";")[0];
  const state = "a".repeat(32);
  const result = await call(
    callback,
    `${cookie}; github-oauth-state=${state}.workspace`,
    undefined,
    origin,
    `?code=test&state=${state}`,
  );
  expect(result.headers.get("set-cookie")).toContain("__Host-cms-workspace=");
  expect(result.headers.get("set-cookie")).not.toContain("__Host-organizer=");
  expect(await result.text()).toContain("workspace-session");
  expect(db.prepare("SELECT * FROM organizer_sessions").all()).toEqual([]);
});

it("requires a matching OAuth state and an approved numeric GitHub ID", async () => {
  expect((await call(dashboard)).status).toBe(401);
  expect(
    (
      await call(
        callback,
        "",
        undefined,
        origin,
        "?code=test&state=organizer.wrong",
      )
    ).headers.get("location"),
  ).toContain("failed");
  expect(fetch).not.toHaveBeenCalled();
  user.id = 2;
  expect((await call(dashboard, await login())).status).toBe(401);
  expect(db.prepare("SELECT * FROM organizer_sessions").all()).toEqual([]);
});

it("limits access to assigned events, even after closing, and invalidates revoked sessions", async () => {
  await ensureEventTable(database, "conference~past", [
    { key: "email", primaryKey: true },
    { key: "full_name", primaryKey: false },
  ]);
  db.exec(`INSERT INTO "registrations_conference~past" (request_id,email,email_verified_at,full_name)
    VALUES ('hidden','reader@example.org',CURRENT_TIMESTAMP,'Reader'),('pending','pending@example.org',NULL,'Pending')`);
  const admin = await login();
  const grant = {
    action: "save",
    revision: null,
    id: 2,
    login: "second",
    role: "organizer",
    events: ["conference~past"],
  };
  expect(
    (await call(access, admin, grant, "https://other.example")).status,
  ).toBe(403);
  expect(
    (
      await call(access, admin, {
        action: "revoke",
        id: 1,
        revision: "0".repeat(32),
      })
    ).status,
  ).toBe(403);
  expect(
    (await call(access, admin, { ...grant, events: ["missing"] })).status,
  ).toBe(400);
  expect((await call(access, admin, grant)).status).toBe(200);
  expect(await (await call(list, admin)).json()).toHaveLength(2);
  expect((await (await call(dashboard, admin)).json()).members).toBeUndefined();
  user = { id: 2, login: "renamed", type: "User" };
  const organizer = await login();
  const data = await (await call(dashboard, organizer)).json();
  expect((await call(list, organizer)).status).toBe(403);
  expect(data.events.map((event) => event.id)).toEqual(["conference~past"]);
  expect((await call(access, organizer, grant)).status).toBe(403);
  const registrations = (id) =>
    call(attendees, organizer, undefined, origin, id);
  expect((await registrations("open")).status).toBe(403);
  const response = await registrations("conference~past");
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({
    columns: ["email", "full name"],
    rows: [[expect.any(String), "reader@example.org", "Reader"]],
    next: null,
  });
  expect(
    (
      await call(access, admin, {
        ...grant,
        revision: await revision(admin),
        events: ["open"],
      })
    ).status,
  ).toBe(200);
  expect((await registrations("conference~past")).status).toBe(403);
  expect((await registrations("open")).status).toBe(200);
  await call(access, admin, {
    action: "revoke",
    id: 2,
    revision: await revision(admin),
  });
  await call(access, admin, grant);
  expect((await call(dashboard, organizer)).status).toBe(401);
  await call(logout, admin, {});
  expect((await call(dashboard, admin)).status).toBe(401);
});

it("authenticates Find account with the app and reports GitHub errors separately", async () => {
  const admin = await login();
  const lookup = () =>
    call(access, admin, { action: "lookup", login: "second" });
  expect(await (await lookup()).json()).toMatchObject({
    id: 2,
    login: "second",
  });
  fetch.mockResolvedValueOnce(
    new Response(null, {
      status: 403,
      headers: { "x-ratelimit-remaining": "0" },
    }),
  );
  expect((await lookup()).status).toBe(429);
  fetch.mockResolvedValueOnce(new Response(null, { status: 404 }));
  expect((await lookup()).status).toBe(404);
  fetch.mockResolvedValueOnce(
    new Response("upstream details", { status: 502 }),
  );
  const failed = await lookup();
  expect(failed.status).toBe(502);
  expect(await failed.text()).not.toContain("upstream details");
});

async function revision(admin) {
  const people = await (await call(list, admin)).json();
  return people.find((person) => person.github_id === 2).revision;
}

it("rejects a pending edit after revocation and preserves a fresh grant", async () => {
  const admin = await login();
  const grant = {
    action: "save",
    revision: null,
    id: 2,
    login: "second",
    role: "organizer",
    events: ["open"],
  };
  expect((await call(access, admin, grant)).status).toBe(200);
  const original = await revision(admin);
  const edit = { ...grant, role: "admin", events: [], revision: original };
  const started = Promise.withResolvers();
  const lookup = Promise.withResolvers();
  fetch.mockImplementationOnce(() => {
    started.resolve();
    return lookup.promise;
  });
  const pending = call(access, admin, edit);
  await started.promise;
  manifest = vi.fn(() => new Response(null, { status: 503 }));
  expect(
    (await call(access, admin, { action: "revoke", id: 2, revision: original }))
      .status,
  ).toBe(200);
  expect(manifest).not.toHaveBeenCalled();
  lookup.resolve(Response.json({ id: 2, login: "second", type: "User" }));
  expect((await pending).status).toBe(409);
  expect(await (await call(list, admin)).json()).toHaveLength(1);
  expect(await (await call(dashboard, admin)).json()).toMatchObject({
    catalogUnavailable: true,
    user: { role: "admin" },
  });
  manifest = () => Response.json({ open: {} });
  expect((await call(access, admin, grant)).status).toBe(200);
  expect((await call(access, admin, edit)).status).toBe(409);
  expect((await call(access, admin, grant)).status).toBe(409);
  expect(await (await call(list, admin)).json()).toContainEqual(
    expect.objectContaining({
      github_id: 2,
      events: ["open"],
      role: "organizer",
    }),
  );
});

it("continues past the last attendee despite new arrivals and timestamp ties", async () => {
  const admin = await login();
  const table = await ensureEventTable(database, "open", [
    { key: "name", primaryKey: true },
  ]);
  const add = db.prepare(
    `INSERT INTO ${table} (request_id,name,registered_at) VALUES (?,?,'2026-12-01 00:00:00')`,
  );
  for (let i = 10; i < 36; i++) add.run(String(i), `Person ${i}`);
  const first = await (
    await call(attendees, admin, undefined, origin, "open")
  ).json();
  expect(first.rows).toHaveLength(25);
  add.run("36", "New arrival");
  const second = await (
    await call(attendees, admin, undefined, origin, `open?after=${first.next}`)
  ).json();
  expect(second.rows).toEqual([[expect.any(String), "Person 10"]]);
  expect(second.next).toBeNull();
});
