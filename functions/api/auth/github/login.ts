import { signIn } from "#functions/_lib/organizer-auth";
import { authRoute } from "#functions/_lib/organizer-route";

export const onRequest = authRoute("GET", ({ request, env }) =>
  signIn(request, env, false),
);
