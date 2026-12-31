"use strict";
function columnHelp(key) {
  const c = columns().find((c) => c.key === key);
  if (!c) return;
  const it = c.it;
  openModal(
    c.name,
    gName(it.g),
    `<p>${esc(c.desc)}</p>${it.type === "flow" ? `<div class="guideline"><h3>${esc(flightText("Access levels"))}</h3>${it.flow.steps.map((x, i) => `<p>${i + 1}. ${esc(label(x).name)} — ${esc(label(x).desc)}</p>`).join("")}</div>` : ""}${c.perm && reqOf(c.perm).size ? `<div class="notice">${esc(flightText("Requires:"))} ${[...reqOf(c.perm)].map((x) => esc(permName(x))).join(", ")}</div>` : ""}<details><summary>${esc(flightText("Permission codes"))}</summary><div class="codes">${(c.perm ? [c.perm] : it.perms).map(esc).join("<br>")}</div></details>`,
    [{ label: flightText("Done"), primary: true, action: close }],
  );
}

function guide() {
  openModal(
    flightText("How permissions work"),
    flightText("Manage access for people across company and partner agencies."),
    `<div class="guideline"><h3>${esc(flightText("Access levels"))}</h3><p>${esc(flightText("Each flow keeps its original step order. Choosing a level includes its earlier steps and required permissions."))}</p></div><div class="guideline"><h3>${esc(flightText("Related permissions"))}</h3><p>${esc(flightText("Required access is added automatically. Removing access used elsewhere asks you to confirm the linked removals."))}</p></div><div class="guideline"><h3>${esc(flightText("Company access"))}</h3><p>${esc(flightText("Company roles need permission to open this page and save changes."))}</p></div><div class="guideline"><h3>${esc(flightText("Review every change"))}</h3><p>${esc(flightText("Review includes edits across all providers and categories, including automatic changes. Sensitive edits require acknowledgement."))}</p></div><div class="guideline"><h3>${esc(flightText("Unused permissions"))}</h3><p>${esc(flightText("Search the permission library to find inactive permission groups."))}</p></div><div class="notice">${esc(flightText("{codes} permission codes · {flows} flows · {people} sample people. Initial assignments are copied exactly. The original file has no save timestamps, so unchanged rows show “—”.", { codes: ALL.length, flows: FLOWS.length, people: PEOPLE.length }))}</div>`,
    [{ label: flightText("Done"), primary: true, action: close }],
  );
}
