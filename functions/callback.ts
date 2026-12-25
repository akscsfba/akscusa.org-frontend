import { handleGitHubCallback } from "./_lib/github-oauth";
import {
  organizerStatePrefix,
  signIn,
  type OrganizerEnv,
} from "./_lib/organizer-auth";
import { authRoute } from "./_lib/organizer-route";

const organizerCallback = authRoute("GET", ({ request, env }) =>
  signIn(request, env, true),
);

export const onRequestGet: PagesFunction<OrganizerEnv> = (context) => {
  const { request, env } = context;
  const state = new URL(request.url).searchParams.get("state");
  // The prefix only selects a flow. Each handler verifies its own state cookie.
  return state?.startsWith(organizerStatePrefix)
    ? organizerCallback(context)
    : handleGitHubCallback(request, env);
};
