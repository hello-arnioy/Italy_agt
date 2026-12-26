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
      ${available.map((code) => `<div class="diff"><span>${esc(permName(code))}</span><b>Available</b></div>`).join("")}
      ${hidden.map((code) => `<div class="diff"><span>${esc(permName(code))}</span><b>Hidden</b></div>`).join("")}</div>`);
  }
  return summaries.length ? '<h3 class="agency-review-heading">Agency role options</h3>' + summaries.join("") : "";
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
      return `<div class="reviewperson"><h3>${esc(p.name)}</h3>${showChangeList(directAdd, directRem)}${autoAdd.length || autoRem.length ? `<div class="notice"><b>Required changes · Automatic</b>${showChangeList(autoAdd, autoRem)}</div>` : ""}<details><summary>Permission codes</summary><div class="codes">${d.add
        .map((x) => "+ " + esc(x))
        .concat(d.rem.map((x) => "− " + esc(x)))
        .join("<br>")}</div></details></div>`;
    })
    .join("");
  openModal(
    single ? "Pending changes" : "Review changes",
    `${ids.length} ${ids.length === 1 ? "person" : "people"} · All booking systems and groups`,
    (single ? "" : agencyChangeSummary(ids)) + body +
      (!single && sens
        ? '<label class="sensitive-confirm"><input type="checkbox" class="check" id="sensOk">I understand these changes include money or permission access.</label>'
        : ""),
    single
      ? [
          {
            label: "Undo this person",
            action: () => {
              DRAFT[ids[0]] = new Set(BASE[ids[0]]);
              TOUCHED[ids[0]].clear();
              close();
              update();
            },
          },
          { label: "Done", primary: true, action: close },
        ]
      : [
          { label: "Back", action: close },
          {
            label: "Save changes",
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
                $("modalSubtitle").textContent = "Could not save changes in this browser. Your draft is still open.";
                return;
              }
              Object.assign(BASE, base);
              Object.assign(TOUCHED, touched);
              savedAt = timestamps;
              lastSaved = true;
              close();
              render();
              toast(
                `Permissions saved for ${ids.length} ${ids.length === 1 ? "person" : "people"}.`,
              );
            },
          },
        ],
  );
  if (!single && sens) {
    $("modalFoot").lastElementChild.disabled = true;
    $("sensOk").onchange = () => ($("modalFoot").lastElementChild.disabled = !$("sensOk").checked);
  }
}

function discard() {
  const n = changedPeople().length;
  if (!n) return;
  openModal(
    "Discard all changes?",
    `${n} ${n === 1 ? "person has" : "people have"} pending edits.`,
    `<p>Changes across all booking systems and groups will be discarded. Saved permissions stay as they are.</p>`,
    [
      { label: "Keep editing", action: close },
      {
        label: "Discard changes",
        primary: true,
        action: () => {
          PEOPLE.forEach((p) => {
            DRAFT[p.id] = new Set(BASE[p.id]);
            TOUCHED[p.id].clear();
          });
          close();
          update();
          toast("All pending changes discarded.");
        },
      },
    ],
  );
}
