import type { PublishedForm } from "~/features/registration/manifest";
import { metadataColumns } from "#registration-column";
import { columnName, eventTable, tablePrefix } from "./event-identifiers";
import type { Organizer, OrganizerEnv } from "./organizer-auth";

const pageSize = 25;

export async function eventCatalog(
  request: Request,
  env: OrganizerEnv,
  user: Organizer,
) {
  const db = env.REGISTRATIONS_DB;
  const [manifest, tables, grants] = await Promise.all([
    env.ASSETS.fetch(new URL("/program-registration.json", request.url)),
    db
      .prepare(
        "SELECT name FROM sqlite_schema WHERE type='table' AND name GLOB 'registrations_*'",
      )
      .all<{ name: string }>(),
    user.role === "admin"
      ? null
      : db
          .prepare("SELECT event_id FROM organizer_events WHERE github_id = ?")
          .bind(user.github_id)
          .all<{ event_id: string }>(),
  ]);
  if (!manifest.ok) throw new Error("Missing registration manifest");
  const forms: Record<string, PublishedForm> = await manifest.json();
  const stored = new Set(
    tables.results.map(({ name }) => name.slice(tablePrefix.length)),
  );
  const allowed =
    grants && new Set(grants.results.map(({ event_id }) => event_id));
  const events = new Map<
    string,
    { title: string; stored: boolean; form?: PublishedForm }
  >();
  for (const id of new Set([...Object.keys(forms), ...stored])) {
    if (allowed && !allowed.has(id)) continue;
    const form = Object.hasOwn(forms, id) ? forms[id] : undefined;
    events.set(id, {
      title: form?.eventTitle ?? id,
      stored: stored.has(id),
      form,
    });
  }
  return events;
}

export async function attendees(
  db: D1Database,
  id: string,
  event: { stored: boolean; form?: PublishedForm },
  after: number | null,
) {
  if (!event.stored) return { columns: [], rows: [], next: null };
  const { results } = await db
    .prepare("SELECT name FROM pragma_table_info(?) ORDER BY cid")
    .bind(`${tablePrefix}${id}`)
    .all<{ name: string }>();
  const keys = results
    .map(({ name }) => name)
    .filter((key) => !metadataColumns.includes(key));
  const labels = new Map(
    event.form?.questions.map(({ key, label }) => [key, label]),
  );
  const columns = keys.map(
    (key) => labels.get(key) ?? key.replaceAll("_", " "),
  );
  const table = eventTable(id);
  // Pass only the row locator to the browser, not the registration receipt.
  const filters = [];
  if (keys.includes("email"))
    filters.push("(email IS NULL OR email_verified_at IS NOT NULL)");
  if (after !== null)
    filters.push(`(registered_at, request_id) <
    (SELECT registered_at, request_id FROM ${table} WHERE rowid = ?)`);
  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  const data = await db
    .prepare(
      `SELECT rowid, registered_at, ${keys.map(columnName).join(", ")}
    FROM ${table} ${where} ORDER BY registered_at DESC, request_id DESC LIMIT ?`,
    )
    .bind(...(after === null ? [] : [after]), pageSize + 1)
    .raw<[number, string, ...(string | null)[]]>();
  return {
    columns,
    rows: data
      .slice(0, pageSize)
      .map(([, date, ...answers]) => [date, ...answers] as const),
    next: data.length > pageSize ? data[pageSize - 1][0] : null,
  };
}
