import {
  columnName,
  eventTable,
  tablePrefix,
  type EventColumn,
} from "./event-identifiers";

function definition({ key, primaryKey }: EventColumn) {
  if (primaryKey)
    return `${columnName(key)} TEXT COLLATE NOCASE PRIMARY KEY NOT NULL`;
  return `${columnName(key)} TEXT${key === "email" ? " COLLATE NOCASE" : ""}`;
}

async function columnsOf(db: D1Database, program: string) {
  const { results } = await db
    .prepare("SELECT name, pk FROM pragma_table_info(?)")
    .bind(`${tablePrefix}${program}`)
    .all<{ name: string; pk: number }>();
  return new Map(results.map((row) => [row.name, row.pk]));
}

export async function ensureEventTable(
  db: D1Database,
  program: string,
  fields: EventColumn[],
) {
  const table = eventTable(program);
  const existing = await columnsOf(db, program);
  const [primary, extra] = fields.filter((field) => field.primaryKey);
  if (!primary || extra)
    throw new Error("An event needs exactly one registration key.");
  const missing = fields.filter((field) => !existing.has(field.key));
  const steps: D1PreparedStatement[] = [];
  if (!existing.size) {
    steps.push(
      db.prepare(`CREATE TABLE IF NOT EXISTS ${table} (
      request_id TEXT UNIQUE NOT NULL,
      registered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      email_verified_at TEXT,
      ${fields.map(definition).join(", ")}
    )`),
    );
  } else {
    if (!existing.get(primary.key))
      throw new Error(
        "The registration primary key cannot change after collection starts.",
      );
    for (const field of missing) {
      steps.push(
        db.prepare(`ALTER TABLE ${table} ADD COLUMN ${definition(field)}`),
      );
    }
  }
  if (missing.some((field) => field.key === "email" && !field.primaryKey)) {
    steps.push(
      db.prepare(
        `CREATE UNIQUE INDEX IF NOT EXISTS "registration_email_${program}" ON ${table} ("email")`,
      ),
    );
  }
  if (steps.length) await db.batch(steps);
  return table;
}

export async function registrationInsert(
  db: D1Database,
  program: string,
  fields: EventColumn[],
  answers: (string | null)[],
  requestId: string,
  verified: boolean,
) {
  const table = await ensureEventTable(db, program, fields);
  const columns = fields.map((field) => columnName(field.key));
  const insert = `INSERT INTO ${table} (request_id, ${columns.join(", ")}, email_verified_at)
    SELECT ?, ${columns.map(() => "?").join(", ")},`;
  if (!verified) {
    return db
      .prepare(`${insert} NULL WHERE 1 ON CONFLICT DO NOTHING`)
      .bind(requestId, ...answers);
  }
  return db
    .prepare(
      `${insert} CURRENT_TIMESTAMP
    WHERE EXISTS (SELECT 1 FROM registration_codes WHERE receipt = ?)
    ON CONFLICT DO NOTHING`,
    )
    .bind(requestId, ...answers, requestId);
}
