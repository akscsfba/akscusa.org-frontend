import { cmsSlug } from "#cms-slug";
import { registrationColumn } from "#registration-column";

export const tablePrefix = "registrations_";

export interface EventColumn {
  key: string;
  primaryKey: boolean;
}

// Only validated identifiers from a published form may enter SQL text.
export function eventTable(program: string) {
  return `"${tablePrefix}${cmsSlug.parse(program)}"`;
}

export function columnName(key: string) {
  return `"${registrationColumn.parse(key)}"`;
}
