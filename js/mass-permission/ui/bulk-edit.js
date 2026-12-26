"use strict";
function bulk() {
  const cs = columns(),
    people = [...selected].map(person);
  openModal(
    "Edit access",
    `${people.length} people selected · ${currentPage().name}`,
    cs
      .map(
        (c, i) =>
          `<label class="formrow"><span>${esc(c.name)}</span><select class="field" id="bulk-${i}">${c.it.type === "flow" ? options(c.it, null, people) : '<option value="keep">Keep existing</option><option value="on">On</option><option value="off">Off</option>'}</select></label>`,
      )
      .join("") + "<p>Company-only restrictions and required access apply automatically.</p>",
    [
      { label: "Cancel", action: close },
      {
        label: "Preview changes",
        primary: true,
        action: () => {
          const values = cs.map((c, i) => $("bulk-" + i).value);
          if (values.every((x) => x === "keep")) {
            toast("Choose at least one field to change.");
            return;
          }
          let skipped = 0,
            sims = [];
          people.forEach((who) => {
            const sim = simulateAction(who, (S, T) =>
              cs.forEach((c, i) => {
                const v = values[i];
                if (v === "keep") return;
                if (c.it.type === "flow") {
                  const L = +v;
                  if (c.it.flow.steps.slice(0, L).every((x) => canHave(x, who)))
                    applyLevel(S, T, c.it.flow, L);
                  else skipped++;
                } else if (canHave(c.perm, who)) applySingle(S, T, c.perm, v === "on");
                else skipped++;
              }),
            );
            const d = simDiff(who, sim);
            if (d.add.length || d.rem.length) sims.push({ who, sim, d });
          });
          openModal(
            "Apply to selected people?",
            `${sims.length} people will change`,
            sims
              .map(
                ({ who, d }) =>
                  `<div class="reviewperson"><h3>${esc(who.name)}</h3>${showChangeList(d.add, d.rem)}</div>`,
              )
              .join("") +
              (skipped
                ? `<div class="notice">${skipped} restricted ${skipped === 1 ? "field was" : "fields were"} skipped.</div>`
                : "") +
              (!sims.length ? "<p>No changes to apply.</p>" : ""),
            [
              { label: "Back", action: bulk },
              {
                label: "Apply to draft",
                primary: true,
                action: () => {
                  sims.forEach(({ who, sim }) => commit(who, sim));
                  close();
                  update();
                  toast("Bulk changes added to your draft.");
                },
              },
            ],
          );
        },
      },
    ],
  );
}
