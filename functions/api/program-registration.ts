import { registrationFields } from "~/features/registration/registration-fields";
import { registrationAnswer } from "~/features/registration/registration-answer";
import { registrationCodes } from "#functions/_lib/registration-codes";
import { registrationInsert } from "#functions/_lib/event-table";
import type { PublishedForm } from "~/features/registration/manifest";
import {
  gmailSender,
  verificationMessage,
  type GmailEnv,
} from "#functions/_lib/registration-mail";
import { confirmationMessage } from "#functions/_lib/registration-confirmation";
import { checkTurnstile } from "#functions/_lib/turnstile";

interface RegistrationEnv extends GmailEnv {
  REGISTRATIONS_DB?: D1Database;
  REGISTRATION_CODE_SECRET?: string;
  TURNSTILE_SECRET_KEY?: string;
  ASSETS: { fetch: typeof fetch };
}

function reply(status: number) {
  return new Response(null, {
    status,
    headers: { "Cache-Control": "no-store", Allow: "POST" },
  });
}

export const onRequest: PagesFunction<RegistrationEnv> = async ({
  request,
  env,
}) => {
  if (request.method !== "POST") return reply(405);
  if (request.headers.get("Origin") !== new URL(request.url).origin)
    return reply(403);
  if (!env.REGISTRATIONS_DB) return reply(503);
  if (Number(request.headers.get("Content-Length")) > 512 * 1024)
    return reply(413);

  let data: FormData;
  try {
    data = await request.formData();
  } catch {
    return reply(400);
  }
  const program = data.get("program");
  if (typeof program !== "string" || !program) return reply(400);
  try {
    const manifest = await env.ASSETS.fetch(
      new URL("/program-registration.json", request.url),
    );
    if (!manifest.ok) return reply(503);
    const forms: Record<string, PublishedForm> = await manifest.json();
    if (!Object.hasOwn(forms, program)) return reply(410);
    const { closesAt, questions, path } = forms[program];
    if (
      !Number.isFinite(closesAt) ||
      !Array.isArray(questions) ||
      !questions.length
    )
      return reply(503);
    if (Date.now() >= closesAt) return reply(410);

    const fields = registrationFields(questions);
    if (!fields.some((field) => field.primaryKey)) return reply(503);
    const answers: (string | null)[] = [];
    let email = "";
    for (const field of fields) {
      const answer = registrationAnswer(field, data);
      if (answer === undefined) return reply(400);
      if (field.type === "email") email = answer;
      answers.push(answer || null);
    }

    const action = data.get("action");
    const requestId = data.get("requestId");
    if (
      requestId !== null &&
      (typeof requestId !== "string" || !/^[a-f0-9-]{36}$/i.test(requestId))
    )
      return reply(400);
    if (!email) {
      if (action !== "register" || !requestId) return reply(400);
      if (
        !(await checkTurnstile(
          request,
          data,
          env.TURNSTILE_SECRET_KEY,
          "register",
        ))
      )
        return reply(403);
      const insert = await registrationInsert(
        env.REGISTRATIONS_DB,
        program,
        fields,
        answers,
        requestId,
        false,
      );
      await insert.run();
      return reply(204);
    }
    if (action !== "send" && action !== "verify") return reply(400);
    if (
      !env.REGISTRATION_CODE_SECRET ||
      env.REGISTRATION_CODE_SECRET.length < 32
    )
      return reply(503);
    const codes = await registrationCodes(
      env.REGISTRATIONS_DB,
      env.REGISTRATION_CODE_SECRET,
      program,
      email,
    );
    if (action === "send") {
      const send = gmailSender(env);
      if (!send) return reply(503);
      if (
        !(await checkTurnstile(request, data, env.TURNSTILE_SECRET_KEY, "send"))
      )
        return reply(403);
      const sent = await codes.issue(
        request.headers.get("CF-Connecting-IP") ?? "local",
        (code) => send(email, verificationMessage(path, code)),
      );
      return reply(sent ? 202 : 429);
    }
    const code = data.get("code");
    if (typeof code !== "string" || !/^\d{6}$/.test(code)) return reply(422);
    const outcome = await codes.verify(
      code,
      fields,
      answers,
      requestId ?? undefined,
    );
    if (outcome === "invalid") return reply(422);
    const response = reply(204);
    if (outcome === "duplicate") {
      response.headers.set("X-Registration-Status", "duplicate");
    } else {
      // The request is already committed. A mail failure must not prompt resubmission.
      try {
        const send = gmailSender(env);
        if (!send) throw new Error("Gmail is not configured.");
        await send(email, confirmationMessage(forms[program]));
        response.headers.set("X-Registration-Email", "sent");
      } catch {
        response.headers.set("X-Registration-Email", "failed");
      }
    }
    return response;
  } catch {
    return reply(503);
  }
};
