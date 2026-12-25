import { signOut } from "#functions/_lib/organizer-auth";
import { authRoute } from "#functions/_lib/organizer-route";

export const onRequest = authRoute("POST", ({ request, env }) =>
  signOut(request, env.REGISTRATIONS_DB),
);
