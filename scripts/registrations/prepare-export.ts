import { json } from "node:stream/consumers";

import { exportQuery } from "./export-query.ts";

process.stdout.write(exportQuery(await json(process.stdin)));
