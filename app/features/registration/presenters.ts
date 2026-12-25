import { entryHref, type EditorialEntry } from "~/features/editorial/sections";
import { formatDateRange, formatFullDate } from "~/lib/dates";
import type {
  RegistrationQuestion,
  RegistrationSettings,
} from "~/schemas/registration";

export interface RegistrationForm {
  id: string;
  path: string;
  eventTitle: string;
  date: string;
  schedule?: string;
  location?: string;
  summary?: string;
  organisers?: string[];
  agenda?: string[][];
  closesAt: number;
  questions: RegistrationQuestion[];
}

export interface Registration {
  href: string;
  closesAt: number;
  note?: string;
  form?: RegistrationForm;
}

export type Registrations = ReadonlyMap<string, RegistrationSettings>;

export function registrationFor(
  event: EditorialEntry<"programs"> | EditorialEntry<"conferences">,
  registrations: Registrations,
): Registration | undefined {
  const { registration, title, date, location, summary } = event.data;
  if (!registration) return;
  const settings = registrations.get(registration);
  if (!settings) return;
  const program = event.collection === "programs";
  if (program && event.data.status !== "scheduled") return;
  const {
    registrationUrl,
    registrationClosesAt,
    registrationNote: note,
  } = settings;
  // Calendar dates include the entire final UTC day, even for multi-day conferences.
  const lastDay = program ? date : (event.data.endDate ?? date);
  const eventEnd = lastDay.getTime() + 86_400_000;
  const closesAt = Math.min(
    eventEnd,
    registrationClosesAt?.getTime() ?? eventEnd,
  );
  if (Date.now() >= closesAt) return;
  if (registrationUrl) return { href: registrationUrl, note, closesAt };
  if (!registrationClosesAt) return;
  return {
    href: "#register",
    closesAt,
    note,
    form: {
      id:
        settings.registrationTableSuffix ??
        (program ? event.id : `conference~${event.id}`),
      path: entryHref(event.collection, event.id),
      eventTitle: title,
      summary,
      location,
      date: program
        ? formatFullDate(date)
        : formatDateRange(date, event.data.endDate),
      schedule: program ? event.data.schedule : undefined,
      organisers: program ? event.data.organisers : undefined,
      closesAt,
      questions: settings.registrationQuestions ?? [],
    },
  };
}
