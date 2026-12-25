import { api, element, eventLabel, message, type Dashboard } from "./api";
import type { members } from "#functions/_lib/organizer-access";

type Account = { id: number; login: string };

type Members = Awaited<ReturnType<typeof members>>;

export function manageAccess(data: Dashboard) {
  const panel = element<HTMLDetailsElement>("access");
  const status = element("access-status");
  panel.hidden = false;
  element("lookup").hidden = true;
  let loading = false;
  panel.ontoggle = async () => {
    if (!panel.open || loading) return;
    loading = true;
    status.textContent = "Loading organizers…";
    try {
      const people = await api<Members>("organizers/");
      bindAccess(data, people);
      panel.ontoggle = null;
      status.textContent = "";
      element("lookup").hidden = false;
    } catch (error) {
      status.textContent = message(error);
      loading = false;
    }
  };
}

function bindAccess(data: Dashboard, members: Members) {
  const lookup = element<HTMLFormElement>("lookup");
  const username = element<HTMLInputElement>("login-name");
  const form = element<HTMLFormElement>("permissions");
  const role = element<HTMLSelectElement>("role");
  const profile = element<HTMLAnchorElement>("profile");
  const status = element("access-status");
  const choices = element("choices");

  function showRole() {
    element("assignments").hidden = role.value === "admin";
    element("admin-note").hidden = role.value !== "admin";
  }
  role.onchange = showRole;

  async function save(body: object) {
    status.textContent = "Updating access…";
    try {
      await api("organizers/", body);
      location.reload();
    } catch (error) {
      status.textContent = message(error);
    }
  }

  function edit(account: Account) {
    form.hidden = true;
    if (account.id === data.user.github_id) {
      status.textContent = "You cannot change your own access.";
      return;
    }
    const member = members.find((person) => person.github_id === account.id);
    status.textContent = "Check the GitHub profile before granting access.";
    profile.textContent = `@${account.login} · GitHub ID ${account.id}`;
    profile.href = `https://github.com/${encodeURIComponent(account.login)}`;
    role.value = member?.role ?? "organizer";
    showRole();
    choices.replaceChildren();
    if (!data.events.length)
      choices.textContent = "No events available to assign.";
    for (const event of data.events) {
      const label = document.createElement("label");
      label.className = "flex min-h-11 items-center gap-3 wrap-anywhere";
      const box = document.createElement("input");
      box.type = "checkbox";
      box.className = "size-5 shrink-0 accent-ambedkar-700";
      box.name = "event";
      box.value = event.id;
      box.checked = member?.events.includes(event.id) ?? false;
      label.appendChild(box);
      label.appendChild(document.createTextNode(eventLabel(event)));
      choices.appendChild(label);
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      const events =
        role.value === "admin" ? [] : new FormData(form).getAll("event");
      if (role.value === "organizer" && !events.length) {
        status.textContent = "Select at least one event.";
        return;
      }
      if (
        role.value === "admin" &&
        !confirm(
          `Give @${account.login} access to all events and permission to manage other accounts?`,
        )
      )
        return;
      void save({
        action: "save",
        revision: member?.revision ?? null,
        id: account.id,
        login: account.login,
        role: role.value,
        events,
      });
    };
    form.hidden = false;
    profile.focus();
  }

  lookup.onsubmit = async (e) => {
    e.preventDefault();
    form.hidden = true;
    status.textContent = "Looking up GitHub account…";
    try {
      edit(
        await api<Account>("organizers/", {
          action: "lookup",
          login: username.value.trim().replace(/^@/, ""),
        }),
      );
    } catch (error) {
      status.textContent = message(error);
    }
  };
  element("cancel").onclick = () => {
    form.hidden = true;
    status.textContent = "";
    username.focus();
  };
  for (const person of members) {
    const li = document.createElement("li");
    li.className = "flex flex-wrap items-center gap-2 py-3";
    const info = document.createElement("span");
    info.className = "mr-auto wrap-anywhere";
    const login = person.github_login;
    const id = person.github_id;
    info.textContent = `@${login} · ${person.role === "admin" ? "Admin" : `Organizer (${person.events.length})`}`;
    li.appendChild(info);
    if (id !== data.user.github_id) {
      for (const name of ["Edit", "Revoke"]) {
        const button = document.createElement("button");
        button.className = "btn btn-outline";
        button.textContent = name;
        button.setAttribute("aria-label", `${name} access for @${login}`);
        button.onclick = () => {
          if (name === "Edit") edit({ id, login });
          else if (
            confirm(`Revoke all access for @${login} and sign them out?`)
          )
            void save({ action: "revoke", id, revision: person.revision });
        };
        li.appendChild(button);
      }
    }
    element("members").appendChild(li);
  }
}
