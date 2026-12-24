import { entryHref, type EditorialEntry } from "~/features/editorial/sections";
import { isAgendaHeading } from "~/features/editorial/agenda";
import { registrationFor } from "~/features/registration/presenters";
import { formatFullDate } from "~/lib/dates";

export function programRegistration(entry: EditorialEntry<"programs">) {
  if (entry.data.status !== "scheduled") return;
  const id = entry.data.registrationTableSuffix ?? entry.id;
  const { title, date, schedule, location } = entry.data;
  return registrationFor(entry.data, {
    id,
    path: entryHref("programs", entry.id),
    eventTitle: title,
    summary: entry.data.summary,
    organisers: entry.data.organisers,
    date: formatFullDate(date),
    schedule,
    location,
  });
}

export function programHeader(
  program: EditorialEntry<"programs">,
  headings: readonly { depth: number; text: string; slug: string }[],
) {
  const { date, schedule, location, heroImage } = program.data;
  const registration = programRegistration(program);
  const agenda = headings.find(
    ({ depth, text }) => depth === 2 && isAgendaHeading(text),
  );
  return {
    date: formatFullDate(date),
    schedule,
    location,
    heroImage,
    registration,
    registrationNote: program.data.registrationNote,
    agendaHref: agenda && `#${agenda.slug}`,
  };
}

export type ProgramHeader = ReturnType<typeof programHeader>;
