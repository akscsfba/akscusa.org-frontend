import { encode } from "./base64url";
import { registrationInsert } from "./event-table";
import type { EventColumn } from "./event-identifiers";

const bytes = new TextEncoder();

function randomCode() {
  const value = new Uint32Array(1);
  // Rejection sampling gives every six-digit code the same probability.
  do {
    crypto.getRandomValues(value);
  } while (value[0] >= 4_294_000_000);
  return String(value[0] % 1_000_000).padStart(6, "0");
}

export async function registrationCodes(
  db: D1Database,
  secret: string,
  program: string,
  email: string,
) {
  const key = await crypto.subtle.importKey(
    "raw",
    bytes.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  async function digest(...parts: string[]) {
    const signed = await crypto.subtle.sign(
      "HMAC",
      key,
      bytes.encode(JSON.stringify(parts)),
    );
    return encode(new Uint8Array(signed));
  }
  const recipient = await digest("recipient", email);
  const codeHash = (code: string) => digest("code", program, email, code);

  async function issue(address: string, send: (code: string) => Promise<void>) {
    const network = await digest("network", address);
    // An empty digest counts toward send limits but cannot supersede a usable code.
    const [, insert] = await db.batch<{ id: number }>([
      db.prepare(
        "DELETE FROM registration_codes WHERE sent_at <= unixepoch() - 86400",
      ),
      db
        .prepare(
          `INSERT INTO registration_codes (program, recipient, network, digest)
        SELECT ?, ?, ?, ''
        WHERE NOT EXISTS (SELECT 1 FROM registration_codes WHERE recipient = ? AND sent_at > unixepoch() - 60)
        AND (SELECT count(*) FROM registration_codes WHERE recipient = ? AND sent_at > unixepoch() - 3600) < 5
        AND (SELECT count(*) FROM registration_codes WHERE network = ? AND sent_at > unixepoch() - 3600) < 30
        AND (SELECT count(*) FROM registration_codes) < 400
        RETURNING id`,
        )
        .bind(program, recipient, network, recipient, recipient, network),
    ]);
    const reservation = insert.results[0];
    if (!reservation) return false;

    const code = randomCode();
    const hash = await codeHash(code);
    await send(code);
    await db
      .prepare("UPDATE registration_codes SET digest = ? WHERE id = ?")
      .bind(hash, reservation.id)
      .run();
    return true;
  }

  async function verify(
    code: string,
    fields: EventColumn[],
    answers: (string | null)[],
    requestId?: string,
  ) {
    const receipt = crypto.randomUUID();
    const hash = await codeHash(code);
    // Replace the consumed code's digest with a fingerprint of this exact submission.
    // A retry can acknowledge the result, but it cannot authorize another insert.
    const retry = requestId
      ? await digest(
          "retry",
          program,
          email,
          requestId,
          code,
          JSON.stringify(fields.map(({ key }, i) => [key, answers[i]])),
        )
      : undefined;
    const insert = await registrationInsert(
      db,
      program,
      fields,
      answers,
      receipt,
      true,
    );
    // Only this batch can use the receipt. Even concurrent submissions cannot
    // reuse a code, and a failed registration write rolls the attempt back.
    const [attempt, registration] = await db.batch<{ receipt: string | null }>([
      db
        .prepare(
          `UPDATE registration_codes SET attempts = attempts + 1,
          receipt = CASE WHEN digest = ? THEN ? END,
          digest = CASE WHEN digest = ? THEN ? ELSE digest END
        WHERE id = (SELECT max(id) FROM registration_codes
          WHERE program = ? AND recipient = ? AND digest <> '')
          AND NOT EXISTS (SELECT 1 FROM registration_codes WHERE digest = ? AND receipt IS NOT NULL)
          AND receipt IS NULL AND attempts < 5 AND sent_at > unixepoch() - 600
        RETURNING receipt`,
        )
        .bind(
          hash,
          receipt,
          hash,
          retry ?? hash,
          program,
          recipient,
          retry ?? null,
        ),
      insert,
    ]);
    if (attempt.results[0]?.receipt !== receipt) {
      if (!retry) return "invalid";
      const completed = await db
        .prepare(
          `SELECT 1 FROM registration_codes
         WHERE program = ? AND recipient = ? AND digest = ?
           AND receipt IS NOT NULL AND sent_at > unixepoch() - 86400`,
        )
        .bind(program, recipient, retry)
        .first();
      return completed ? "duplicate" : "invalid";
    }
    return registration.meta.changes === 1 ? "created" : "duplicate";
  }
  return { issue, verify };
}
