import { changeAccess, members } from "#functions/_lib/organizer-access";
import { eventCatalog } from "#functions/_lib/organizer-events";
import { organizerRoute } from "#functions/_lib/organizer-route";
import { json } from "#functions/_lib/workspace-session";

export const onRequestGet = organizerRoute(
  "GET",
  async ({ env }) => json(await members(env.REGISTRATIONS_DB)),
  "admin",
);

export const onRequestPost = organizerRoute(
  "POST",
  async ({ request, env }, user) =>
    changeAccess(
      env.REGISTRATIONS_DB,
      user,
      () => eventCatalog(request, env, user),
      await request.json().catch(() => null),
    ),
  "admin",
);
