"use strict";
function agencyChangeSummary(ids) {
  const saved = readAgencyPermissionPolicies();
  const summaries = [];
  for (const [agency, changes] of agencyChangesFor(ids)) {
    const available = [];
    const hidden = [];
    for (const [code, enabled] of changes) {
      if (enabled && saved[agency]?.[code] === false) available.push(code);
      if (!enabled && saved[agency]?.[code] !== false) hidden.push(code);
    }
    if (!available.length && !hidden.length) continue;
    summaries.push(`<div class="reviewperson"><h3>${esc(agency)}</h3>
      ${available.map((code) => `<div class="diff"><span>${esc(permName(code))}</span><b>${esc(flightText("Available"))}</b></div>`).join("")}
      ${hidden.map((code) => `<div class="diff"><span>${esc(permName(code))}</span><b>${esc(flightText("Hidden"))}</b></div>`).join("")}</div>`);
  }
  return summaries.length ? `<h3 class="agency-review-heading">${esc(flightText("Agency role options"))}</h3>` + summaries.join("") : "";
}

function review(ids = changedPeople().map((p) => p.id), single = false) {
  const sens = ids.some((id) => {
    const d = diffOf(id);
    return d.add.concat(d.rem).some(isSensitive);
  });
  const body = ids
    .map((id) => {
      const p = person(id),
        d = diffOf(id),
        directAdd = d.add.filter((x) => TOUCHED[id].has(x)),
        directRem = d.rem.filter((x) => TOUCHED[id].has(x)),
        autoAdd = d.add.filter((x) => !TOUCHED[id].has(x)),
        autoRem = d.rem.filter((x) => !TOUCHED[id].has(x));
      return `<div class="reviewperson"><h3>${esc(p.name)}</h3>${showChangeList(directAdd, directRem)}${autoAdd.length || autoRem.length ? `<div class="notice"><b>${esc(flightText("Required changes · Automatic"))}</b>${showChangeList(autoAdd, autoRem)}</div>` : ""}<details><summary>${esc(flightText("Permission codes"))}</summary><div class="codes">${d.add
        .map((x) => "+ " + esc(x))
        .concat(d.rem.map((x) => "− " + esc(x)))
        .join("<br>")}</div></details></div>`;
    })
    .join("");
  openModal(
    flightText(single ? "Pending changes" : "Review changes"),
    flightText(ids.length === 1 ? "1 person · All booking systems and groups" : "{count} people · All booking systems and groups", { count: ids.length }),
    (single ? "" : agencyChangeSummary(ids)) + body +
      (!single && sens
        ? `<label class="sensitive-confirm"><input type="checkbox" class="check" id="sensOk">${esc(flightText("I understand these changes include money or permission access."))}</label>`
        : ""),
    single
      ? [
          {
            label: flightText("Undo this person"),
            action: () => {
              DRAFT[ids[0]] = new Set(BASE[ids[0]]);
              TOUCHED[ids[0]].clear();
              close();
              update();
            },
          },
          { label: flightText("Done"), primary: true, action: close },
        ]
      : [
          { label: flightText("Back"), action: close },
          {
            label: flightText("Save changes"),
            primary: true,
            action: () => {
              if (!hasMassPermission("PERMISSION_UPDATE")) {
                $("modalSubtitle").textContent = flightText("Your role does not allow you to save permission changes.");
                return;
              }
              if (sens && !$("sensOk").checked) return;
              const base = { ...BASE };
              const touched = { ...TOUCHED };
              const timestamps = { ...savedAt };
              for (const id of ids) {
                base[id] = new Set(DRAFT[id]);
                touched[id] = new Set();
                timestamps[id] = true;
              }
              if (!persist({ base, touched, timestamps, agencyChanges: agencyChangesFor(ids) })) {
                $("modalSubtitle").textContent = flightText("Could not save changes in this browser. Your draft is still open.");
                return;
              }
              Object.assign(BASE, base);
              Object.assign(TOUCHED, touched);
              savedAt = timestamps;
              lastSaved = true;
              close();
              render();
              toast(
                flightText(ids.length === 1 ? "Permissions saved for 1 person." : "Permissions saved for {count} people.", { count: ids.length }),
              );
            },
          },
        ],
  );
  if (!single && sens) {
    const confirm = $("modalFoot").querySelector(".primary");
    confirm.disabled = true;
    $("sensOk").onchange = () => (confirm.disabled = !$("sensOk").checked);
  }
}

function discard() {
  const n = changedPeople().length;
  if (!n) return;
  openModal(
    flightText("Discard all changes?"),
    flightText(n === 1 ? "1 person has pending edits." : "{count} people have pending edits.", { count: n }),
    `<p>${esc(flightText("Changes across all booking systems and groups will be discarded. Saved permissions stay as they are."))}</p>`,
    [
      { label: flightText("Keep editing"), action: close },
      {
        label: flightText("Discard changes"),
        primary: true,
        action: () => {
          PEOPLE.forEach((p) => {
            DRAFT[p.id] = new Set(BASE[p.id]);
            TOUCHED[p.id].clear();
          });
          close();
          update();
          toast(flightText("All pending changes discarded."));
        },
      },
    ],
  );
}
