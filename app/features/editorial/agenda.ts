import { parseFragment, type DefaultTreeAdapterMap } from "parse5";

export function isAgendaHeading(text: string) {
  return /\b(schedule|agenda)\b/i.test(text);
}

function text(node: DefaultTreeAdapterMap["node"]): string {
  if ("value" in node) return node.value;
  if ("childNodes" in node) return node.childNodes.map(text).join("");
  return "";
}

// Read the existing agenda once at build time. Images and markup are not email content.
export function agendaLines(html: string) {
  let inAgenda = false;
  const sessions: string[][] = [];
  for (const node of parseFragment(html).childNodes) {
    if (!("tagName" in node)) continue;
    if (node.tagName === "h2") inAgenda = isAgendaHeading(text(node));
    if (!inAgenda || !["ul", "ol"].includes(node.tagName)) continue;
    for (const item of node.childNodes) {
      if (item.nodeName !== "li" || !("childNodes" in item)) continue;
      const lines = item.childNodes
        .map((child) => text(child).trim())
        .filter(Boolean);
      if (lines.length) sessions.push(lines);
    }
  }
  return sessions.length ? sessions : undefined;
}
