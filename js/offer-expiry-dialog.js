"use strict";

function mountOfferExpiryDialog({ onSearchAgain, onCancel }) {
  document.body.insertAdjacentHTML("beforeend", `
  <dialog id="offer-expiry-dialog" aria-labelledby="offer-expiry-title" aria-describedby="offer-expiry-message offer-expiry-guidance">
    <header class="offer-expiry-header">
      <h2 id="offer-expiry-title" data-i18n>Offer expired</h2>
      <p id="offer-expiry-message" data-i18n>Search again to see the latest fares and availability for this trip.</p>
    </header>
    <div class="offer-expiry-layout">
      <div class="offer-expiry-clock">
        <strong data-i18n>Time Left</strong>
        <span class="offer-expiry-time">00:00</span>
        <span data-i18n>Min : Sec</span>
      </div>
      <div class="offer-expiry-content">
        <h3><span data-i18n>Oops.</span><span data-i18n>Time’s up!</span></h3>
        <p id="offer-expiry-guidance" data-i18n>Your filters and preferences are saved. Run your search again to continue.</p>
        <div class="offer-expiry-actions">
          <button id="refresh-flight-search" class="primary" type="button" data-i18n autofocus>Search again</button>
          <button type="button" class="offer-expiry-cancel" data-close data-i18n>Cancel</button>
        </div>
      </div>
    </div>
  </dialog>
  `);
  const dialog = document.querySelector("#offer-expiry-dialog");
  dialog.querySelector("#refresh-flight-search").addEventListener("click", onSearchAgain);
  if (onCancel) dialog.addEventListener("close", onCancel);
  return dialog;
}

function refreshFlightSearch(request, preferences) {
  const target = new URL(flightSearchUrl("flight-loading.html", request), location.href);
  if (preferences) target.searchParams.set("resultPreferences", preferences);
  location.replace(target);
}
