import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { json } from "node:stream/consumers";
import { parseArgs } from "node:util";

import { registrationFiles } from "./csv.ts";

const { values } = parseArgs({ options: { program: { type: "string" } } });

if (process.stdin.isTTY) {
  throw new Error(
    "Pipe the Wrangler JSON query into this command. See README: Program registration.",
  );
}

// Never include the JSON parser's input excerpt in an error or a log.
const input: unknown = await json(process.stdin).catch(() => {
  throw new Error(
    "No valid registration JSON received. Check the Wrangler query.",
  );
});
const files = registrationFiles(input, values.program);
if (!files.size) {
  console.log("No matching registrations. No CSV files created.");
} else {
  const root = "registration-exports";
  mkdirSync(root, { recursive: true, mode: 0o700 });
  const directory = mkdtempSync(join(root, "export-"));
  for (const [filename, csv] of files) {
    writeFileSync(join(directory, filename), csv, { flag: "wx", mode: 0o600 });
  }
  console.log(`Wrote ${files.size} event CSV file(s) to ${directory}/`);
}
