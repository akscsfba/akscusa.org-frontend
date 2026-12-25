import { attendees, eventCatalog } from "#functions/_lib/organizer-events";
import { organizerRoute } from "#functions/_lib/organizer-route";
import { json } from "#functions/_lib/workspace-session";

export const onRequest = organizerRoute(
  "GET",
  async ({ request, env, params }, user) => {
    const id = params.eventId;
    if (typeof id !== "string") return json({ error: "Invalid event." }, 400);
    const catalog = await eventCatalog(request, env, user);
    const event = catalog.get(id);
    if (!event)
      return json({ error: "You do not have access to this event." }, 403);
    const cursor = new URL(request.url).searchParams.get("after");
    const after = cursor === null ? null : Number(cursor);
    if (after !== null && (!Number.isSafeInteger(after) || after < 1))
      return json({ error: "Invalid cursor." }, 400);
    return json(await attendees(env.REGISTRATIONS_DB, id, event, after));
  },
);
