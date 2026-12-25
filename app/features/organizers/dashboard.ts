import type { attendees } from "#functions/_lib/organizer-events";
import { formatPacificTime } from "~/lib/dates";
import { manageAccess } from "./access";
import {
  api,
  DashboardError,
  element,
  eventLabel,
  message,
  type Dashboard,
} from "./api";

const status = element("status");
const event = element<HTMLSelectElement>("event");
const rows = element("rows");
const summary = element("summary");
const next = element<HTMLButtonElement>("next");
const previous = element<HTMLButtonElement>("previous");
let page = 0;
const cursors: number[] = [];
let preview = false;

async function showPage(index: number) {
  event.disabled = true;
  previous.disabled = next.disabled = true;
  summary.textContent = "Loading registrations…";
  try {
    const data = preview
      ? {
          columns: ["Name", "Email"],
          rows: [
            ["2026-12-01 18:00:00", "Sample attendee", "attendee@example.org"],
          ],
          next: null,
        }
      : await api<Awaited<ReturnType<typeof attendees>>>(
          `registrations/${encodeURIComponent(event.value)}${index ? `?after=${cursors[index - 1]}` : ""}`,
        );
    page = index;
    cursors.length = page;
    if (data.next !== null) cursors.push(data.next);
    rows.replaceChildren();
    const count = data.rows.length;
    summary.textContent = count
      ? `Page ${page + 1} · ${count} ${count === 1 ? "registration" : "registrations"} on this page`
      : "No registrations yet.";
    element("caption").textContent = event.selectedOptions[0].text;
    element("columns").replaceChildren(
      ...["Registered (Pacific)", ...data.columns].map((label) => {
        const th = document.createElement("th");
        th.scope = "col";
        th.textContent = label;
        return th;
      }),
    );
    for (const [date, ...answers] of data.rows) {
      const tr = document.createElement("tr");
      for (const value of [
        formatPacificTime(new Date(`${date.replace(" ", "T")}Z`)),
        ...answers,
      ])
        tr.insertCell().textContent = value || "—";
      rows.appendChild(tr);
    }
    element("results").hidden = !count;
    element("paging").hidden = !page && data.next === null;
  } catch (error) {
    if (error instanceof DashboardError && [401, 403].includes(error.status))
      clearResults();
    summary.textContent = message(error);
  } finally {
    previous.disabled = page === 0;
    next.disabled = cursors.length <= page;
    event.disabled = preview;
  }
}

async function start() {
  const auth = new URLSearchParams(location.search).get("auth");
  if (auth) history.replaceState(null, "", location.pathname);
  try {
    const data = await api<Dashboard>("registrations/");
    element("identity").textContent =
      `@${data.user.github_login} · ${data.user.role}`;
    element("dashboard").hidden = false;
    for (const item of data.events)
      event.add(new Option(eventLabel(item), item.id));
    if (data.user.role === "admin") manageAccess(data);
    if (event.length) await showPage(0);
    else {
      event.disabled = true;
      summary.textContent = data.catalogUnavailable
        ? "Events could not be loaded. Reload the page to try again."
        : "No events available for this account.";
    }
  } catch (error) {
    if (
      error instanceof DashboardError &&
      [403, 404].includes(error.status) &&
      ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname)
    ) {
      preview = true;
      status.textContent =
        "Local preview with sample data only. GitHub sign-in and real registrations are available only on akscusa.org.";
      element("dashboard").hidden = false;
      element("logout").hidden = true;
      event.add(new Option("Sample workshop", "sample"));
      await showPage(0);
      return;
    }
    element("login").hidden = !(
      error instanceof DashboardError && error.status === 401
    );
    status.textContent =
      auth === "denied"
        ? "This GitHub account doesn’t have access. Ask an admin to add you."
        : auth === "failed"
          ? "GitHub sign-in failed. Try again or contact an admin."
          : message(error);
  }
}

function clearResults() {
  page = cursors.length = 0;
  rows.replaceChildren();
  element("results").hidden = element("paging").hidden = true;
}
event.onchange = () => {
  clearResults();
  void showPage(0);
};
next.onclick = () => showPage(page + 1);
previous.onclick = () => showPage(page - 1);
element("logout").onclick = async () => {
  element("dashboard").hidden = true;
  try {
    await api("auth/logout", {});
    location.replace(location.pathname);
  } catch {
    element("dashboard").hidden = false;
    status.textContent = "Could not sign out. Try again.";
  }
};
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
window.addEventListener("pagehide", () => {
  element("dashboard").hidden = true;
  rows.replaceChildren();
});
void start();
