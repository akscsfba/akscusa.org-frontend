import { base64, encode } from "./base64url";

export interface GmailEnv {
  GMAIL_CLIENT_ID?: string;
  GMAIL_CLIENT_SECRET?: string;
  GMAIL_REFRESH_TOKEN?: string;
}

interface Message {
  subject: string;
  text: string;
  html?: string;
}

export function verificationMessage(path: string, code: string): Message {
  return {
    subject: "Your AKSC registration code",
    text: [
      `Your AKSC verification code is ${code}. Use it within 10 minutes and before registration closes.`,
      `Event: https://akscusa.org${path}`,
      "",
      "Enter this code on the registration page to finish registering.",
      "If you did not request this code, ignore this email.",
    ].join("\r\n"),
  };
}

function mimeMessage(email: string, { subject, text, html }: Message) {
  const headers = [`To: ${email}`, `Subject: ${subject}`, "MIME-Version: 1.0"];
  if (!html)
    return [
      ...headers,
      "Content-Type: text/plain; charset=UTF-8",
      "",
      text,
    ].join("\r\n");
  const boundary = crypto.randomUUID();
  const part = (type: string, body: string) => [
    `--${boundary}`,
    `Content-Type: text/${type}; charset=UTF-8`,
    "Content-Transfer-Encoding: base64",
    "",
    base64(new TextEncoder().encode(body))
      .match(/.{1,76}/g)
      ?.join("\r\n"),
  ];
  return [
    ...headers,
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    ...part("plain", text),
    ...part("html", html),
    `--${boundary}--`,
    "",
  ].join("\r\n");
}

export function gmailSender(env: GmailEnv) {
  const { GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, GMAIL_REFRESH_TOKEN } = env;
  if (!GMAIL_CLIENT_ID || !GMAIL_CLIENT_SECRET || !GMAIL_REFRESH_TOKEN) return;

  return async (email: string, message: Message) => {
    const signal = AbortSignal.timeout(10_000);
    const token = await fetch("https://oauth2.googleapis.com/token", {
      signal,
      method: "POST",
      redirect: "manual",
      body: new URLSearchParams({
        client_id: GMAIL_CLIENT_ID,
        client_secret: GMAIL_CLIENT_SECRET,
        refresh_token: GMAIL_REFRESH_TOKEN,
        grant_type: "refresh_token",
      }),
    });
    if (!token.ok) throw new Error("Gmail authorization failed.");
    const credentials: unknown = await token.json();
    if (
      !credentials ||
      typeof credentials !== "object" ||
      !("access_token" in credentials) ||
      typeof credentials.access_token !== "string" ||
      !credentials.access_token
    )
      throw new Error("Missing Gmail authorization.");

    const sent = await fetch(
      "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
      {
        signal,
        method: "POST",
        redirect: "manual",
        headers: {
          Authorization: `Bearer ${credentials.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          raw: encode(new TextEncoder().encode(mimeMessage(email, message))),
        }),
      },
    );
    if (!sent.ok)
      throw new Error("Gmail could not send the registration code.");
  };
}
