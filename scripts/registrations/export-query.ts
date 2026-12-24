import { z } from "astro/zod";
import {
  columnName,
  eventTable,
  tablePrefix,
} from "#functions/_lib/event-identifiers";
import { metadataColumns } from "#registration-column";

const catalog = z.tuple([
  z.object({
    success: z.literal(true),
    results: z.array(
      z.object({
        name: z.string().startsWith(tablePrefix),
        column_name: z.string(),
      }),
    ),
  }),
]);

// Discover closed events too, including those no longer in the site build.
export function exportQuery(input: unknown) {
  const [tables] = catalog.parse(input);
  if (!tables.results.length) return "SELECT NULL AS program WHERE 0;";
  const groups = Map.groupBy(tables.results, (row) => row.name);
  const queries = [...groups].map(([name, rows]) => {
    const slug = name.slice(tablePrefix.length);
    const table = eventTable(slug);
    const columns = rows.map((row) => row.column_name);
    // Only the export projection uses JSON so tables with different columns can be combined.
    const pairs = columns
      .filter((key) => !metadataColumns.includes(key))
      .map((key) => {
        const column = columnName(key);
        return `json_array('${key}',coalesce(${column},''))`;
      });
    const email = columns.includes("email") ? "email" : "NULL AS email";
    return `SELECT '${slug}' AS program, ${email}, json_array(${pairs.join(",")}) AS answers_json,
      registered_at, email_verified_at, request_id FROM ${table}`;
  });
  return `SELECT * FROM (${queries.join("\nUNION ALL\n")})
    WHERE email IS NULL OR email_verified_at IS NOT NULL
    ORDER BY program, registered_at, request_id;`;
}
