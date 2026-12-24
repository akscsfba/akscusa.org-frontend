export async function checkTurnstile(
  request: Request,
  data: FormData,
  secret: string | undefined,
  action: "send" | "register",
) {
  if (!secret) throw new Error("Missing Turnstile configuration.");
  const token = data.get("cf-turnstile-response");
  if (typeof token !== "string" || !token || token.length > 2048) return false;

  const response = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
      body: new URLSearchParams({ secret, response: token }),
    },
  );
  if (!response.ok) throw new Error("Turnstile validation unavailable.");
  const result: unknown = await response.json();
  if (
    !result ||
    typeof result !== "object" ||
    !("success" in result) ||
    result.success !== true ||
    !("hostname" in result)
  )
    return false;

  const host = new URL(request.url).hostname;
  // Cloudflare's test keys return example.com without the widget action.
  if (
    ["localhost", "127.0.0.1", "[::1]"].includes(host) &&
    result.hostname === "example.com"
  )
    return true;
  return (
    result.hostname === host && "action" in result && result.action === action
  );
}
