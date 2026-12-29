"use strict";

function fareName(fare) {
  if (fare.seatIncluded !== undefined) return `${flightText(fare.category)} · ${flightText(fare.detail)}`;
  if (!fare.detail) return flightText(fare.category);
  return flightText(`{cabin} ${fare.detail}`, { cabin: flightText(fare.category) });
}

function renderFareTermList(items, className = "fare-terms") {
  const terms = flightElement("dl", "", className);
  for (const [label, value] of items) {
    const row = flightElement("div", "");
    row.append(flightElement("dt", flightText(label)), flightElement("dd", value));
    terms.append(row);
  }
  return terms;
}

function fareTerms(fare, money) {
  return [
    ["Seat selection", flightText("With charges")],
    ["Carry-on Baggage", fare.cabinBaggage == null ? flightText("Unconfirmed") : flightText("{weight} kg / piece", {
      weight: fare.cabinBaggage,
    })],
    ["Flight changes", fare.changes ? flightText("From {amount}", { amount: money(fare.changes) }) : flightText("No change fee")],
    ["Refund", flightText(fare.refundable ? "Partially refundable" : "Non-refundable")],
    ["Cancellation", fare.cancellation ? flightText("From {amount}", { amount: money(fare.cancellation) }) : flightText("Complimentary")],
  ];
}

function emiratesFareTerms(fare) {
  const usd = new Intl.NumberFormat(flightLocale(), { style: "currency", currency: "USD", currencyDisplay: "code" });
  const miles = new Intl.NumberFormat(flightLocale());
  const fee = amount => amount ? usd.format(amount) : flightText("Complimentary");
  const benefits = [
    ["Seat selection", flightText(fare.seatIncluded ? "Complimentary" : "With charges")],
    ["Checked baggage", flightText("{weight} kg", { weight: fare.baggage })],
    ["Change fee", fee(fare.changes)],
    ["Refund fee", fee(fare.cancellation)],
    ["Skywards Miles", miles.format(fare.miles)],
  ];
  if (fare.category.startsWith("Economy")) {
    benefits.push(["Upgrade to Business", flightText(fare.detail === "Saver" ? "From check-in · {miles} miles" : "{miles} miles", {
      miles: miles.format(fare.upgradeMiles),
    })]);
  }
  return renderFareTermList(benefits, "fare-terms emirates-fare-terms");
}

function mountFareRulesPanel() {
  document.body.insertAdjacentHTML("beforeend", `
  <dialog id="fare-rules-dialog" class="flight-side-panel" aria-labelledby="fare-rules-title">
    <header class="flight-details-heading">
      <h2 id="fare-rules-title" data-i18n>Fare rules</h2>
      <button type="button" class="flight-details-close" data-close data-i18n-aria aria-label="Close" autofocus>
        <img class="ink-icon" src="assets/icons/close.svg" alt="">
      </button>
    </header>
    <div class="fare-rules-meta">
      <strong id="fare-rules-airline"></strong>
      <div><img class="ink-icon" src="assets/icons/calendar-month.svg" alt=""><time id="fare-rules-date"></time></div>
    </div>
    <div id="fare-rules-routes" role="group" aria-label="Flight direction" data-i18n-aria></div>
    <div class="fare-rules-note">
      <h3 data-i18n>Before you confirm</h3>
      <p data-i18n>Fare rules follow the airline’s conditions and may vary by fare type. Review the applicable rules before confirming your booking.</p>
    </div>
    <div id="fare-rules-content"></div>
  </dialog>
  `);
  const fareRulesDialog = document.querySelector("#fare-rules-dialog");
  const $ = selector => fareRulesDialog.querySelector(selector);
  let fareRulesTrigger;
  fareRulesDialog.addEventListener("close", () => fareRulesTrigger?.focus({ preventScroll: true }));

  function fareRuleSection(code, title, content, open = false) {
    const section = flightElement("details", "", "fare-rule");
    section.open = open;
    const body = flightElement("div", "", "fare-rule-body");
    body.append(typeof content === "string" ? flightElement("p", flightText(content)) : content);
    section.append(flightElement("summary", `${code}. ${flightText(title)}`), body);
    return section;
  }

  return function showFareRules(itinerary, trip, trigger, buildPenalties) {
    fareRulesTrigger = trigger;
    const routes = $("#fare-rules-routes");
    const dateFormat = new Intl.DateTimeFormat(flightLocale(), {
      day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
    });
    const buttons = itinerary.map((leg, index) => {
      const button = flightElement("button", "", "fare-rules-route");
      button.type = "button";
      button.setAttribute("aria-controls", "fare-rules-content");
      const direction = trip === "multi" ? flightText("Flight {number}", { number: index + 1 })
        : flightText(index === 0 ? "Outbound" : "Return");
      button.append(flightElement("span", direction),
        flightElement("strong", `${leg.from} – ${leg.to}`), flightElement("small", ""));
      button.addEventListener("click", () => selectRoute(index));
      return button;
    });

    function selectRoute(index) {
      const leg = itinerary[index];
      const date = $("#fare-rules-date");
      date.dateTime = leg.departureDate ?? flightDetailTimeline(leg)[0].departure.date;
      date.textContent = dateFormat.format(new Date(date.dateTime));
      $("#fare-rules-airline").textContent = `${AIRLINES[leg.airline]} (${leg.airline})`;
      buttons.forEach((button, buttonIndex) => {
        const selected = buttonIndex === index;
        button.setAttribute("aria-pressed", String(selected));
        button.lastElementChild.textContent = flightText(selected ? "Viewing rules"
          : trip === "multi" ? "View fare rules" : buttonIndex === 0 ? "View outbound rules" : "View return rules");
      });
      const unavailable = "No details are available for this rule category.";
      $("#fare-rules-content").replaceChildren(
        fareRuleSection("VC", "Voluntary changes", "Voluntary change conditions may apply to reissue or revalidation. See Penalties for fare-specific fees and refund terms.", true),
        fareRuleSection("PE", "Penalties", buildPenalties(index)),
        fareRuleSection("RU", "Rule application", "These conditions apply to the selected route and the fare options shown under Penalties."),
        fareRuleSection("MN", "Min stay", unavailable),
        fareRuleSection("MX", "Max stay", unavailable),
        fareRuleSection("BO", "Blackouts", unavailable),
        fareRuleSection("DA", "Day/time", unavailable),
      );
    }

    routes.replaceChildren(...buttons);
    selectRoute(0);
    fareRulesDialog.showModal();
    fareRulesDialog.scrollTop = 0;
  };
}
