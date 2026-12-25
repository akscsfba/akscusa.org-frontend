import {
  currentOrganizer,
  type Organizer,
  type OrganizerEnv,
} from "./organizer-auth";
import { json, privateHeaders } from "./workspace-session";

type Context = Parameters<PagesFunction<OrganizerEnv>>[0];

export function authRoute(
  method: "GET" | "POST",
  handle: (context: Context) => Promise<Response>,
): PagesFunction<OrganizerEnv> {
  return async (context) => {
    const { request, env } = context;
    const url = new URL(request.url);
    const domains = env.ALLOWED_DOMAINS?.split(",").map((domain) =>
      domain.trim(),
    );
    if (request.method !== method)
      return json({ error: "Method not allowed." }, 405);
    if (url.protocol !== "https:" || !domains?.includes(url.hostname)) {
      if (
        method === "GET" &&
        (url.pathname === "/callback" ||
          url.pathname.startsWith("/api/auth/github/"))
      )
        return new Response(null, {
          status: 303,
          headers: { ...privateHeaders, Location: "/registrations/" },
        });
      return json({ error: "Use the main site's organizer dashboard." }, 403);
    }
    if (method === "POST" && request.headers.get("Origin") !== url.origin)
      return json({ error: "Use the main site's organizer dashboard." }, 403);
    try {
      return await handle(context);
    } catch {
      return json(
        { error: "The organizer service is unavailable. Try again later." },
        503,
      );
    }
  };
}

export function organizerRoute(
  method: "GET" | "POST",
  handle: (context: Context, user: Organizer) => Promise<Response>,
  role: Organizer["role"] = "organizer",
) {
  return authRoute(method, async (context) => {
    const user = await currentOrganizer(
      context.request,
      context.env.REGISTRATIONS_DB,
    );
    if (!user)
      return json({ error: "Sign in with GitHub to view registrations." }, 401);
    if (role === "admin" && user.role !== "admin")
      return json({ error: "Only admins can manage access." }, 403);
    return handle(context, user);
  });
}
