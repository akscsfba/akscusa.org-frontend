import { z } from "astro/zod";

import { cmsSlug } from "#cms-slug";

const registration = z.object({
  program: cmsSlug,
  email: z.string().nullable(),
  answers_json: z.string(),
  registered_at: z.string(),
  email_verified_at: z.string().nullable(),
});
const answerList = z.array(z.tuple([z.string(), z.string()]));

function readAnswers(json: string) {
  try {
    return new Map(answerList.parse(JSON.parse(json)));
  } catch {
    throw new Error("Invalid saved event answers. Export stopped.");
  }
}

const queryResult = z.tuple([
  z.object({ success: z.literal(true), results: z.array(registration) }),
]);

function cell(value: string) {
  // Quoting alone doesn't stop spreadsheets interpreting user input as a formula.
  const prefix = /^\s*[=+@-]/.test(value) ? "'" : "";
  return `"${prefix}${value.replaceAll('"', '""')}"`;
}

export function registrationFiles(input: unknown, program?: string) {
  const parsed = queryResult.safeParse(input);
  if (!parsed.success) {
    throw new Error(
      "Expected one successful Wrangler registration query in JSON format.",
    );
  }

  type Group = { labels: Set<string>; rows: Map<string, string>[] };
  const groups = new Map<string, Group>();
  for (const row of parsed.data[0].results) {
    if (row.email !== null && !row.email_verified_at) continue;
    if (program !== undefined && row.program !== program) continue;
    const group: Group = groups.get(row.program) ?? {
      labels: new Set<string>(),
      rows: [],
    };
    const answers = readAnswers(row.answers_json);
    for (const label of answers.keys()) group.labels.add(label);
    answers.set("Registered at (UTC)", row.registered_at);
    answers.set("Email verified at (UTC)", row.email_verified_at ?? "");
    group.rows.push(answers);
    groups.set(row.program, group);
  }

  const files = new Map<string, string>();
  for (const [slug, group] of groups) {
    const columns = [
      ...group.labels,
      "Registered at (UTC)",
      "Email verified at (UTC)",
    ];
    const lines = [columns.map(cell).join(",")];
    for (const row of group.rows) {
      lines.push(
        columns.map((column) => cell(row.get(column) ?? "")).join(","),
      );
    }
    files.set(`${slug}.csv`, lines.join("\r\n") + "\r\n");
  }
  return files;
}
