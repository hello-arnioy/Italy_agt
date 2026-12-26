"use strict";
function columnHelp(key) {
  const c = columns().find((c) => c.key === key);
  if (!c) return;
  const it = c.it;
  openModal(
    c.name,
    gName(it.g),
    `<p>${esc(c.desc)}</p>${it.type === "flow" ? `<div class="guideline"><h3>Access levels</h3>${it.flow.steps.map((x, i) => `<p>${i + 1}. ${esc(label(x).name)} — ${esc(label(x).desc)}</p>`).join("")}</div>` : ""}${c.perm && reqOf(c.perm).size ? `<div class="notice">Requires: ${[...reqOf(c.perm)].map((x) => esc(permName(x))).join(", ")}</div>` : ""}${it.perms.some((x) => COMPANY_ONLY.has(x)) ? "<p>Some options are restricted to company offices.</p>" : ""}<details><summary>Permission codes</summary><div class="codes">${(c.perm ? [c.perm] : it.perms).map(esc).join("<br>")}</div></details>`,
    [{ label: "Done", primary: true, action: close }],
  );
}

function guide() {
  openModal(
    "How permissions work",
    "The complete catalog from your supplied file.",
    `<div class="guideline"><h3>Access levels</h3><p>Each flow keeps its original step order. Choosing a level includes its earlier steps and required permissions.</p></div><div class="guideline"><h3>Related permissions</h3><p>Required access is added automatically. Removing access used elsewhere asks you to confirm the linked removals.</p></div><div class="guideline"><h3>Company-only access</h3><p>Restricted options stay visible and cannot be given to agency accounts.</p></div><div class="guideline"><h3>Review every change</h3><p>Review includes edits across all providers and categories, including automatic changes. Sensitive edits require acknowledgement.</p></div><div class="guideline"><h3>Unused permissions</h3><p>Use “Show unused permissions” to see the original inactive GDS permission and old roles.</p></div><div class="notice">${ALL.length} permission codes · ${FLOWS.length} flows · ${PEOPLE.length} sample people. Initial assignments are copied exactly. The original file has no save timestamps, so unchanged rows show “—”.</div>`,
    [{ label: "Done", primary: true, action: close }],
  );
}
