import { z } from "astro/zod";
import { encode } from "./base64url";
import type { GitHubOAuthEnv } from "./github-oauth";
import { cookieValue, privateHeaders } from "./workspace-session";

export interface OrganizerEnv extends GitHubOAuthEnv {
  REGISTRATIONS_DB: D1Database;
  ASSETS: { fetch: typeof fetch };
}

export interface Organizer {
  github_id: number;
  github_login: string;
  role: "admin" | "organizer";
}

const stateName = "__Host-organizer-state";
export const organizerStatePrefix = "organizer.";
const sessionName = "__Host-organizer";
const lifetime = 8 * 3600;
const random = () => encode(crypto.getRandomValues(new Uint8Array(32)));

function cookie(name: string, value: string, seconds: number) {
  return `${name}=${value}; Secure; HttpOnly; Path=/; SameSite=Lax; Max-Age=${seconds}`;
}

async function digest(value: string) {
  return encode(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)),
    ),
  );
}

function redirect(location: string, ...cookies: string[]) {
  const headers = new Headers({ ...privateHeaders, Location: location });
  for (const value of cookies) headers.append("Set-Cookie", value);
  return new Response(null, { status: 303, headers });
}

const account = z.object({
  id: z.number().int().positive(),
  login: z.string().min(1),
  type: z.literal("User"),
});

export async function githubUser(login: string, token?: string) {
  const response = await fetch(
    token
      ? "https://api.github.com/user"
      : `https://api.github.com/users/${encodeURIComponent(login)}`,
    {
      redirect: "manual",
      headers: {
        "User-Agent": "AKSC-organizers",
        Accept: "application/vnd.github+json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("GitHub unavailable");
  const result = account.safeParse(await response.json());
  return result.success ? result.data : null;
}

export async function signIn(
  request: Request,
  env: OrganizerEnv,
  callback: boolean,
) {
  const url = new URL(request.url);
  const client_id = env.GITHUB_CLIENT_ID;
  const client_secret = env.GITHUB_CLIENT_SECRET;
  const redirect_uri = `${url.origin}/callback`;
  const clearState = cookie(stateName, "", 0);
  const failed = () => redirect("/registrations/?auth=failed", clearState);
  if (!client_id || !client_secret) return failed();
  if (!callback) {
    const state = organizerStatePrefix + random();
    // Omitting scope can reuse prior grants to the shared CMS app.
    const params = new URLSearchParams({
      client_id,
      redirect_uri,
      state,
      scope: "read:user",
    });
    return redirect(
      `https://github.com/login/oauth/authorize?${params}`,
      cookie(stateName, state, 600),
    );
  }
  const code = url.searchParams.get("code");
  if (
    !code ||
    url.searchParams.get("state") !== cookieValue(request, stateName)
  )
    return failed();
  try {
    const response = await fetch(
      "https://github.com/login/oauth/access_token",
      {
        method: "POST",
        redirect: "manual",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ client_id, client_secret, code, redirect_uri }),
      },
    );
    if (!response.ok) return failed();
    const { access_token } = z
      .object({ access_token: z.string().min(1) })
      .parse(await response.json());
    const user = await githubUser("", access_token);
    if (!user) return failed();
    const db = env.REGISTRATIONS_DB;
    const session = random();
    const [, , created] = await db.batch([
      db.prepare(
        "DELETE FROM organizer_sessions WHERE expires_at <= unixepoch()",
      ),
      db
        .prepare("UPDATE organizers SET github_login = ? WHERE github_id = ?")
        .bind(user.login, user.id),
      db
        .prepare(
          `INSERT INTO organizer_sessions (id, github_id, expires_at)
        SELECT ?, github_id, unixepoch() + ? FROM organizers WHERE github_id = ?`,
        )
        .bind(await digest(session), lifetime, user.id),
    ]);
    if (!created.meta.changes)
      return redirect(
        "/registrations/?auth=denied",
        clearState,
        cookie(sessionName, "", 0),
      );
    return redirect(
      "/registrations/",
      clearState,
      cookie(sessionName, session, lifetime),
    );
  } catch {
    return failed();
  }
}

export async function currentOrganizer(request: Request, db: D1Database) {
  const session = cookieValue(request, sessionName);
  if (!session) return null;
  return db
    .prepare(
      `SELECT github_id, github_login, role FROM organizers
    JOIN organizer_sessions USING (github_id) WHERE id = ? AND expires_at > unixepoch()`,
    )
    .bind(await digest(session))
    .first<Organizer>();
}

export async function signOut(request: Request, db: D1Database) {
  const session = cookieValue(request, sessionName);
  if (session)
    await db
      .prepare("DELETE FROM organizer_sessions WHERE id = ?")
      .bind(await digest(session))
      .run();
  return Response.json(
    { ok: true },
    {
      headers: { ...privateHeaders, "Set-Cookie": cookie(sessionName, "", 0) },
    },
  );
}
