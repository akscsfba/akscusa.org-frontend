import type { Organizer } from "#functions/_lib/organizer-auth";

export interface Dashboard {
  user: Organizer;
  catalogUnavailable?: boolean;
  events: { id: string; title: string }[];
}

export class DashboardError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function element<T extends Node = HTMLElement>(id: string) {
  const node = document.querySelector<T & HTMLElement>(`#${id}`);
  if (!node) throw new Error(`Missing control: ${id}`);
  return node;
}

export async function api<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    cache: "no-store",
    ...(body && {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  });
  if (response.status === 401 && path !== "registrations/") location.reload();
  if (!response.ok) {
    const data = await response.json<{ error: string }>().catch(() => null);
    throw new DashboardError(
      response.status,
      data?.error ?? "Unable to load registrations. Please try again.",
    );
  }
  return response.json<T>();
}

export function message(error: unknown) {
  return error instanceof Error && !(error instanceof SyntaxError)
    ? error.message
    : "Unable to load data. Please try again.";
}

export function eventLabel({ id, title }: Dashboard["events"][number]) {
  return title === id ? id : `${title} (${id})`;
}
