import { spawnSync } from "node:child_process";
import { appendFileSync } from "node:fs";

const stages = [
  "check",
  "lint",
  "format:check",
  "test",
  "build",
  "verify:pages",
  "verify:links",
  "test:browser",
];

const started = performance.now();
const elapsed = (start) =>
  `${((performance.now() - start) / 1000).toFixed(1)}s`;
const rows = ["| Validation stage | Result | Time |", "| --- | --- | ---: |"];

for (const stage of stages) {
  const start = performance.now();
  const result = spawnSync(
    process.execPath,
    [process.env.npm_execpath, "run", stage],
    {
      stdio: "inherit",
    },
  );
  const passed = result.status === 0;
  rows.push(
    `| ${stage} | ${passed ? "Passed" : "Failed"} | ${elapsed(start)} |`,
  );
  if (!passed) {
    if (result.error) console.error(result.error);
    process.exitCode = result.status ?? 1;
    break;
  }
}

rows.push(`| **Total** | | **${elapsed(started)}** |`);
const summary = `\n${rows.join("\n")}\n`;
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) {
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
}
