"use strict";

const PAYMENT_PAGE_SIZES = [10, 25, 50, 100];

function renderPaymentPages(pagination, page, pages, onPageChange) {
  pagination.hidden = pages < 2;
  pagination.replaceChildren();
  if (pages < 2) return;

  function pageButton(target, label, direction) {
    const button = flightElement("button", direction ? "" : String(target));
    button.type = "button";
    button.setAttribute("aria-label", label);
    if (direction) button.dataset.direction = direction;
    if (target === page) button.setAttribute("aria-current", "page");
    button.disabled = target < 1 || target > pages;
    button.addEventListener("click", () => {
      onPageChange(target);
      pagination.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
    });
    return button;
  }

  const first = Math.max(1, Math.min(page - 1, pages - 3));
  pagination.append(pageButton(page - 1, flightText("Previous page"), "previous"));
  for (let number = first; number <= Math.min(first + 3, pages); number++) {
    pagination.append(pageButton(number, flightText("Page {page}", { page: number })));
  }
  pagination.append(pageButton(page + 1, flightText("Next page"), "next"));
}
