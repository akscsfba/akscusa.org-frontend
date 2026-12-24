import type { PublishedForm } from "~/features/registration/manifest";

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export function confirmationMessage(event: PublishedForm) {
  const url = `https://akscusa.org${event.path}`;
  const intro = "You’re registered.";
  const details = (
    [
      ["Date", event.date],
      ["Time", event.schedule],
      ["Location", event.location],
      ["Organized by", event.organisers?.join(", ")],
    ] as const
  ).flatMap(([label, value]) => (value ? [{ label, value }] : []));
  const sessions = event.agenda ?? [];
  const text = [
    "AKSC",
    event.eventTitle,
    "",
    intro,
    "",
    ...details.map(({ label, value }) => `${label}: ${value}`),
    ...(event.summary ? ["", event.summary] : []),
    ...(sessions.length
      ? ["", "Schedule", ...sessions.flatMap((lines) => ["", ...lines])]
      : []),
    "",
    `Event details and updates: ${url}`,
    "Questions? Contact AKSC: https://akscusa.org/contact/",
  ].join("\r\n");

  const html = `<!doctype html>
<html lang="en"><body style="margin:0;background:#f6f7f9;color:#0c1e36;font:16px/1.55 Arial,sans-serif">
<div style="max-width:600px;margin:0 auto;background:#fff">
  <div style="background:#0c1e36;color:#fff;padding:28px 24px">
    <strong style="color:#7fe0d2">AKSC</strong>
    <h1 style="margin:12px 0 0;font-size:28px;line-height:1.2">${escapeHtml(event.eventTitle)}</h1>
  </div>
  <div style="padding:24px">
    <p style="margin-top:0">${intro}</p>
    <div style="background:#f2f7fd;padding:12px 16px">
      ${details.map(({ label, value }) => `<p style="margin:6px 0"><strong>${label}:</strong> ${escapeHtml(value).replace(/\r?\n/g, "<br>")}</p>`).join("")}
    </div>
    ${event.summary ? `<p>${escapeHtml(event.summary)}</p>` : ""}
    ${sessions.length ? "<h2>Schedule</h2>" : ""}
    ${sessions
      .map(
        ([
          time,
          ...lines
        ]) => `<div style="border-top:1px solid #dde1e8;padding:16px 0">
      <strong style="color:#0d716d">${escapeHtml(time)}</strong>
      ${lines.map((line, i) => `<p style="margin:4px 0;font-weight:${i === 0 ? "bold" : "normal"}">${escapeHtml(line)}</p>`).join("")}
    </div>`,
      )
      .join("")}
    <p><a style="color:#194e8a" href="${escapeHtml(url)}">View event details and updates</a></p>
    <p>Questions? <a style="color:#194e8a" href="https://akscusa.org/contact/">Contact AKSC</a>.</p>
  </div>
</div></body></html>`;
  return { subject: "AKSC registration confirmed", text, html };
}
