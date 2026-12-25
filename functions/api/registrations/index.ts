import { eventCatalog } from "#functions/_lib/organizer-events";
import { organizerRoute } from "#functions/_lib/organizer-route";
import { json } from "#functions/_lib/workspace-session";

export const onRequest = organizerRoute(
  "GET",
  async ({ request, env }, user) => {
    // Keep revocation available even if the event manifest cannot be read.
    const catalog = await eventCatalog(request, env, user).catch(() => null);
    if (!catalog) return json({ user, events: [], catalogUnavailable: true });
    return json({
      user,
      events: Array.from(catalog, ([id, { title }]) => ({ id, title })),
    });
  },
);
