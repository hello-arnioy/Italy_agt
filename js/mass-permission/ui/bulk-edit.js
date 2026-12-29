"use strict";
function bulk() {
  const cs = columns(),
    people = [...selected].map(person);
  openModal(
    flightText("Edit access"),
    `${flightText(people.length === 1 ? "1 person selected" : "{count} people selected", { count: people.length })} · ${currentPage().name}`,
    cs
      .map(
        (c, i) =>
          `<label class="formrow"><span>${esc(c.name)}</span><select class="field" id="bulk-${i}">${c.it.type === "flow" ? options(c.it, null, true) : `<option value="keep">${esc(flightText("Keep existing"))}</option><option value="on">${esc(flightText("On"))}</option><option value="off">${esc(flightText("Off"))}</option>`}</select></label>`,
      )
      .join("") + `<p>${esc(flightText("Required permissions are added automatically."))}</p>`,
    [
      { label: flightText("Cancel"), action: close },
      {
        label: flightText("Preview changes"),
        primary: true,
        action: () => {
          const values = cs.map((c, i) => $("bulk-" + i).value);
          if (values.every((x) => x === "keep")) {
            toast(flightText("Choose at least one field to change."));
            return;
          }
          const sims = [];
          people.forEach((who) => {
            const sim = simulateAction(who, (S, T) =>
              cs.forEach((c, i) => {
                const v = values[i];
                if (v === "keep") return;
                if (c.it.type === "flow") applyLevel(S, T, c.it.flow, Number(v));
                else applySingle(S, T, c.perm, v === "on");
              }),
            );
            const d = simDiff(who, sim);
            if (d.add.length || d.rem.length) sims.push({ who, sim, d });
          });
          openModal(
            flightText("Apply to selected people?"),
            flightText(sims.length === 1 ? "1 person will change" : "{count} people will change", { count: sims.length }),
            sims
              .map(
                ({ who, d }) =>
                  `<div class="reviewperson"><h3>${esc(who.name)}</h3>${showChangeList(d.add, d.rem)}</div>`,
              )
              .join("") +
              (!sims.length ? `<p>${esc(flightText("No changes to apply."))}</p>` : ""),
            [
              { label: flightText("Back"), action: bulk },
              {
                label: flightText("Apply to draft"),
                primary: true,
                action: () => {
                  sims.forEach(({ who, sim }) => commit(who, sim));
                  close();
                  update();
                  toast(flightText("Bulk changes added to your draft."));
                },
              },
            ],
          );
        },
      },
    ],
  );
}
