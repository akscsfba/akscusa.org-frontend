import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { onRequest } from "#functions/api/program-registration";
import { ensureEventTable } from "#functions/_lib/event-table";
import { eventTable } from "#functions/_lib/event-identifiers";
import { exportQuery } from "./export-query.ts";
import { registrationFiles } from "./csv.ts";

let db;
let delivered;
let confirmations;
let closesAt;
const origin = "https://example.org";
const program = "workshop";
const siteverify = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

beforeEach(() => {
  closesAt = Date.now() + 60_000;
  db = new DatabaseSync(":memory:");
  db.exec(
    readFileSync(
      "migrations/registrations/0003_email_verification.sql",
      "utf8",
    ),
  );
  delivered = [];
  confirmations = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url, options) => {
      expect(options.redirect).toBe("manual");
      if (url === siteverify) {
        const token = options.body.get("response");
        return Response.json({
          success: token !== "failed",
          hostname:
            token === "wrong-host" ? "other.example.org" : "example.org",
          action: token,
        });
      }
      if (url === "https://oauth2.googleapis.com/token") {
        return Response.json({ access_token: "test-only" });
      }
      expect(url).toBe(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
      );
      const message = Buffer.from(
        JSON.parse(options.body).raw,
        "base64url",
      ).toString();
      expect(message).toContain("To: reader@example.org\r\n");
      expect(message).not.toContain("Example Reader");
      if (message.includes("Content-Type: multipart/alternative"))
        confirmations.push(message);
      else delivered.push(message.match(/code is (\d{6})/)[1]);
      return Response.json({ id: "test" });
    }),
  );
});

afterEach(() => {
  db.close();
  vi.unstubAllGlobals();
});

// Exercise the actual migrations and SQL with a local D1-shaped batch adapter.
const database = {
  prepare(sql) {
    return {
      run: () => db.prepare(sql).run(),
      all: () => ({ results: db.prepare(sql).all() }),
      bind(...args) {
        return {
          all: () => ({ results: db.prepare(sql).all(...args) }),
          first: () => db.prepare(sql).get(...args) ?? null,
          run() {
            const results = db.prepare(sql).all(...args);
            return {
              results,
              meta: db.prepare("SELECT changes() AS changes").get(),
            };
          },
        };
      },
    };
  },
  batch(statements) {
    db.exec("BEGIN");
    try {
      const results = statements.map((statement) => statement.run());
      db.exec("COMMIT");
      return results;
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  },
};

async function submit(fields, overrides = {}) {
  const request = new Request(`${origin}/api/program-registration`, {
    method: "POST",
    headers: { Origin: origin },
    body: new URLSearchParams({
      "cf-turnstile-response": fields.action ?? "",
      question_email: "Reader@example.org",
      program,
      ...fields,
    }),
  });
  const response = await onRequest({
    request,
    env: {
      REGISTRATIONS_DB: database,
      TURNSTILE_SECRET_KEY: "test-only",
      ASSETS: {
        fetch: async () =>
          Response.json({
            workshop: {
              path: "/programs/workshop/",
              eventTitle: "Reading & discussion",
              date: "January 23, 2027",
              schedule: "9:30 AM Pacific",
              location: "Room <255>",
              agenda: [
                ["9:30 AM", "Introduction"],
                ["10:00 AM", "Discussion", "Presenters: A & B"],
              ],
              closesAt,
              questions: [
                {
                  type: "text",
                  format: "email",
                  label: "Contact",
                  key: "email",
                  required: true,
                  options: [],
                },
              ],
            },
            meeting: {
              path: "/programs/annual-meeting/",
              eventTitle: "Annual meeting",
              date: "January 24, 2027",
              closesAt,
              questions: [
                {
                  type: "text",
                  format: "email",
                  label: "Email",
                  key: "email",
                  required: true,
                  options: [],
                },
              ],
            },
            walk: {
              path: "/programs/walk/",
              closesAt,
              questions: [
                {
                  type: "text",
                  label: "Membership ID",
                  key: "member_id",
                  required: true,
                  primaryKey: true,
                  options: [],
                },
                {
                  type: "select",
                  label: "Route",
                  key: "route",
                  required: true,
                  options: ["Short", "Long"],
                },
              ],
            },
          }),
      },
      REGISTRATION_HMAC_KEY: "test-only".repeat(5),
      GMAIL_CLIENT_ID: "test",
      GMAIL_CLIENT_SECRET: "test",
      GMAIL_REFRESH_TOKEN: "test",
      ...overrides,
    },
  });
  return response;
}

async function post(fields, overrides) {
  return (await submit(fields, overrides)).status;
}

it("rejects sends, verification and direct registrations from the published deadline onward", async () => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(closesAt - 1);
  try {
    expect(await post({ action: "send" })).toBe(202);
    clock.mockReturnValue(closesAt);
    expect(await post({ action: "verify", code: delivered[0] })).toBe(410);
    expect(await post({ action: "send" })).toBe(410);
    clock.mockReturnValue(closesAt + 1);
    expect(
      await post({
        action: "register",
        program: "walk",
        requestId: crypto.randomUUID(),
        question_email: "",
        question_member_id: "AKSC-42",
        question_route: "Short",
      }),
    ).toBe(410);
    expect(
      db
        .prepare(
          "SELECT name FROM sqlite_schema WHERE name GLOB 'registrations_*'",
        )
        .all(),
    ).toEqual([]);
    expect(confirmations).toHaveLength(0);
  } finally {
    clock.mockRestore();
  }
});

it("acknowledges a lost verification response only for the same submission", async () => {
  expect(await post({ action: "send" })).toBe(202);
  const verify = {
    action: "verify",
    code: delivered[0],
    requestId: crypto.randomUUID(),
  };
  const first = await submit(verify);
  expect(first.status).toBe(204);
  expect(first.headers.get("X-Registration-Email")).toBe("sent");
  const retry = await submit(verify);
  expect(retry.status).toBe(204);
  expect(retry.headers.get("X-Registration-Status")).toBe("duplicate");
  expect(retry.headers.has("X-Registration-Email")).toBe(false);
  expect(await post({ ...verify, requestId: crypto.randomUUID() })).toBe(422);
  expect(
    await post({
      ...verify,
      code: verify.code === "000000" ? "111111" : "000000",
    }),
  ).toBe(422);
  db.exec("UPDATE registration_codes SET sent_at = sent_at - 61");
  expect(await post({ action: "send" })).toBe(202);
  expect(await post(verify)).toBe(204);
  expect(
    db
      .prepare(
        "SELECT attempts FROM registration_codes ORDER BY id DESC LIMIT 1",
      )
      .get().attempts,
  ).toBe(0);
  expect(confirmations).toHaveLength(1);
  expect(
    db.prepare("SELECT count(*) AS n FROM registrations_workshop").get().n,
  ).toBe(1);
});

it("links verification mail to the public program path rather than its table suffix", async () => {
  expect(await post({ program: "meeting", action: "send" })).toBe(202);
  const raw = JSON.parse(fetch.mock.calls[2][1].body).raw;
  expect(Buffer.from(raw, "base64url").toString()).toContain(
    "https://akscusa.org/programs/annual-meeting/",
  );
});

it("registers only after verification for the same program and email, once", async () => {
  expect(await post({})).toBe(400);
  expect(await post({ action: "send" })).toBe(202);
  const verify = { action: "verify", code: delivered[0] };
  expect(await post({ ...verify, program: "meeting" })).toBe(422);
  expect(await post({ ...verify, question_email: "other@example.org" })).toBe(
    422,
  );
  expect(db.prepare("SELECT * FROM registrations_workshop").all()).toHaveLength(
    0,
  );
  expect(await post(verify)).toBe(204);
  expect(await post(verify)).toBe(422);
  expect(confirmations).toHaveLength(1);
  const parts = [
    ...confirmations[0].matchAll(
      /Content-Transfer-Encoding: base64\r\n\r\n([\s\S]*?)\r\n--/g,
    ),
  ].map((match) => Buffer.from(match[1], "base64").toString());
  expect(parts).toHaveLength(2);
  for (const part of parts) {
    expect(part).toContain("You’re registered.");
    expect(part).not.toContain("seat");
    expect(part).toContain("January 23, 2027");
    expect(part).toContain("9:30 AM Pacific");
    expect(part).toContain("Introduction");
    expect(part).toContain("https://akscusa.org/programs/workshop/");
    expect(part).not.toContain(delivered[0]);
  }
  expect(parts[0]).toContain("Room <255>");
  expect(parts[1]).toContain("Room &lt;255&gt;");
  expect(parts[1]).toContain("Presenters: A &amp; B");
  db.exec("UPDATE registration_codes SET sent_at = sent_at - 61");
  expect(await post({ action: "send" })).toBe(202);
  expect(await post({ action: "verify", code: delivered[1] })).toBe(204);
  expect(confirmations).toHaveLength(1);
  expect(
    db
      .prepare(
        "SELECT email FROM registrations_workshop WHERE email_verified_at IS NOT NULL",
      )
      .all(),
  ).toEqual([{ email: "reader@example.org" }]);
});

it("keeps a verified request if confirmation delivery fails", async () => {
  expect(await post({ action: "send" })).toBe(202);
  fetch.mockResolvedValueOnce(new Response(null, { status: 503 }));
  expect(await post({ action: "verify", code: delivered[0] })).toBe(204);
  expect(
    db.prepare("SELECT count(*) AS n FROM registrations_workshop").get().n,
  ).toBe(1);
});

it("uses the organizer's primary key for repeat visits without email", async () => {
  const direct = {
    action: "register",
    requestId: crypto.randomUUID(),
    program: "walk",
    question_member_id: "AKSC-42",
    question_route: "Short",
  };
  expect(await post({ ...direct, question_member_id: " " })).toBe(400);
  expect(await post({ ...direct, question_route: "Unknown" })).toBe(400);
  expect(await post(direct)).toBe(204);
  expect(await post(direct)).toBe(204);
  expect(
    await post({
      ...direct,
      requestId: crypto.randomUUID(),
      question_member_id: " aksc-42 ",
      question_route: "Long",
    }),
  ).toBe(204);
  expect(
    db
      .prepare(
        "SELECT name FROM pragma_table_info('registrations_walk') WHERE pk=1",
      )
      .get(),
  ).toEqual({ name: "member_id" });
  expect(
    await post({ ...direct, program: "workshop", question_email: "" }),
  ).toBe(400);
  expect(
    await post({
      ...direct,
      program: "workshop",
      question_email: "reader@example.org",
    }),
  ).toBe(400);
  expect(db.prepare("SELECT * FROM registrations_walk").all()).toEqual([
    {
      request_id: direct.requestId,
      registered_at: expect.any(String),
      email_verified_at: null,
      member_id: "AKSC-42",
      route: "Short",
    },
  ]);
  expect(fetch.mock.calls.every(([url]) => url === siteverify)).toBe(true);
});

it("requires a successful check for the correct host and action before sending or saving", async () => {
  for (const token of ["", "failed", "register", "wrong-host"]) {
    expect(await post({ action: "send", "cf-turnstile-response": token })).toBe(
      403,
    );
  }
  expect(
    await post({ action: "send" }, { TURNSTILE_SECRET_KEY: undefined }),
  ).toBe(503);
  expect(
    await post({
      program: "walk",
      action: "register",
      requestId: crypto.randomUUID(),
      question_member_id: "123",
      question_route: "Short",
      "cf-turnstile-response": "send",
    }),
  ).toBe(403);
  expect(delivered).toHaveLength(0);
  expect(
    db.prepare("SELECT count(*) AS n FROM registration_codes").get().n,
  ).toBe(0);
  expect(
    db
      .prepare("SELECT name FROM sqlite_schema WHERE name='registrations_walk'")
      .get(),
  ).toBeUndefined();
});

it("keeps similar slugs in different tables and exports", async () => {
  const fields = [{ key: "route", primaryKey: true }];
  const first = await ensureEventTable(database, "city-walk", fields);
  await ensureEventTable(database, "city-walk", fields);
  const second = await ensureEventTable(database, "city_walk", fields);
  db.exec(`INSERT INTO ${first}(request_id,route) VALUES ('same-id','Short');
           INSERT INTO ${second}(request_id,route) VALUES ('same-id','Long')`);
  expect(db.prepare(`SELECT route FROM ${first}`).all()).toEqual([
    { route: "Short" },
  ]);
  expect(db.prepare(`SELECT route FROM ${second}`).all()).toEqual([
    { route: "Long" },
  ]);
  expect(() => eventTable("Not a slug")).toThrow();
  const catalog = db
    .prepare(
      "SELECT m.name, p.name AS column_name FROM sqlite_schema m JOIN pragma_table_info(m.name) p WHERE m.type='table' AND m.name GLOB 'registrations_*' ORDER BY m.name,p.cid",
    )
    .all();
  const rows = db
    .prepare(exportQuery([{ success: true, results: catalog }]))
    .all();
  const files = registrationFiles([{ success: true, results: rows }]);
  expect(files.get("city-walk.csv")).toContain('"Short"');
  expect(files.get("city_walk.csv")).toContain('"Long"');
});

it("keeps answers through renames, new questions and retired fields", async () => {
  const member = { key: "member", primaryKey: true };
  const table = await ensureEventTable(database, "outing", [
    member,
    { key: "route", label: "Route" },
  ]);
  db.exec(
    `INSERT INTO ${table}(request_id,member,route) VALUES ('r','42','Short')`,
  );
  await ensureEventTable(database, "outing", [
    member,
    { key: "route", label: "Trail" },
    { key: "lunch", label: "Lunch" },
  ]);
  await ensureEventTable(database, "outing", [
    member,
    { key: "lunch", label: "Lunch" },
  ]);
  expect(db.prepare(`SELECT route,lunch FROM ${table}`).get()).toEqual({
    route: "Short",
    lunch: null,
  });
});

it("keeps the last sent code usable when Gmail rejects a resend but still limits sends", async () => {
  expect(await post({ action: "send" })).toBe(202);
  db.exec("UPDATE registration_codes SET sent_at = sent_at - 61");
  fetch
    .mockResolvedValueOnce(
      Response.json({ success: true, hostname: "example.org", action: "send" }),
    )
    .mockResolvedValueOnce(Response.json({ access_token: "test-only" }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  expect(await post({ action: "send" })).toBe(503);
  expect(await post({ action: "send" })).toBe(429);
  expect(await post({ action: "verify", code: delivered[0] })).toBe(204);
  expect(await post({ action: "verify", code: delivered[0] })).toBe(422);
});

it("supersedes the previous code after a successful resend", async () => {
  const random = vi
    .spyOn(crypto, "getRandomValues")
    .mockImplementationOnce((values) => values.fill(123456))
    .mockImplementationOnce((values) => values.fill(654321));
  try {
    expect(await post({ action: "send" })).toBe(202);
    db.exec("UPDATE registration_codes SET sent_at = sent_at - 61");
    expect(await post({ action: "send" })).toBe(202);
  } finally {
    random.mockRestore();
  }
  expect(await post({ action: "verify", code: delivered[0] })).toBe(422);
  expect(await post({ action: "verify", code: delivered[1] })).toBe(204);
});

it("limits retries and resends and expires stale codes", async () => {
  expect(await post({ action: "send" })).toBe(202);
  expect(await post({ action: "send" })).toBe(429);
  const wrong = delivered[0] === "000000" ? "000001" : "000000";
  for (let i = 0; i < 5; i++)
    expect(await post({ action: "verify", code: wrong })).toBe(422);
  expect(await post({ action: "verify", code: delivered[0] })).toBe(422);
  db.exec("UPDATE registration_codes SET sent_at = sent_at - 61");
  expect(await post({ action: "send" })).toBe(202);
  db.exec("UPDATE registration_codes SET sent_at = sent_at - 600");
  expect(await post({ action: "verify", code: delivered[1] })).toBe(422);
});

it("fails closed if authorization is missing or Google redirects", async () => {
  expect(
    await post({ action: "send" }, { GMAIL_REFRESH_TOKEN: undefined }),
  ).toBe(503);
  fetch
    .mockResolvedValueOnce(
      Response.json({ success: true, hostname: "example.org", action: "send" }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 302 }));
  expect(await post({ action: "send" })).toBe(503);
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(
    db
      .prepare(
        "SELECT name FROM sqlite_schema WHERE name='registrations_workshop'",
      )
      .get(),
  ).toBeUndefined();
});
