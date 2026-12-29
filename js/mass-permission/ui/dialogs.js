"use strict";
const close = () => $("modal").close();

function openModal(title, subtitle, body, buttons) {
  $("modalTitle").textContent = title;
  $("modalSubtitle").textContent = subtitle || "";
  $("modalBody").innerHTML = body;
  $("modalFoot").innerHTML = "";
  const ordered = [...buttons.filter(button => button.primary), ...buttons.filter(button => !button.primary)];
  ordered.forEach((b) => {
    const e = document.createElement("button");
    e.className = "btn " + (b.primary ? "primary" : "");
    e.textContent = b.label;
    e.onclick = b.action;
    $("modalFoot").append(e);
  });
  if (!$("modal").open) $("modal").showModal();
}

let tt;

function toast(msg) {
  $("toast").textContent = msg;
  $("toast").hidden = false;
  clearTimeout(tt);
  tt = setTimeout(() => ($("toast").hidden = true), 4500);
}
