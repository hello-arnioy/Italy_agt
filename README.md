# Popular Travels & Tours · Flight Search

A static travel-agent workspace for searching, filtering, and comparing flight itineraries. It includes an animated route map and loading placeholders on the results page, an English and Italian interface, and a flight details drawer.

## Run locally

From the project directory, start a local HTTP server with Python 3.

```sh
python3 -m http.server 8769 --bind 127.0.0.1
```

Open [Flight Search](http://127.0.0.1:8769/flight-search.html). The app uses HTML, CSS, and JavaScript and runs without a build step.

## What you can do

- Search one-way, round-trip, or multi-city itineraries with airport autocomplete, traveler and cabin selection, airline preferences, flexible dates, and a direct-flights option.
- Compare matching sample itineraries by price or duration. Filter by airline, stops, budget, baggage, refundability, transit time, or departure window.
- Use **Smart Filters** to apply common requests such as “Qatar Airways under €3,300” or “direct flights under €300”. The browser interprets supported phrases using built-in rules.
- Open fare options and view each itinerary’s flight segments, local times, and layovers. Use **Modify search** to revise your request from the results page.
- Switch between English and Italian and select EUR, USD, or GBP. The browser stores preferences and recent searches locally.

## Pages

| File | Purpose |
| --- | --- |
| [flight-search.html](flight-search.html) | Search form and recent searches |
| [flight-loading.html](flight-loading.html) | Entry point for the flight results loading state |
| [flight-result.html](flight-result.html) | Flight results, filters, fare cards, and flight details |
| [flight-booking.html](flight-booking.html) | Selected flight segments, passenger and passport details, fare review and demo confirmation |
| [dashboard.html](dashboard.html) | Booking summary, ticketing deadlines, and recent activity. Use `dashboard.html?demo=1` to preview sample reservations. |
| [index.html](index.html) | Entry point that opens the Dashboard with sample reservations |

The flight schedules, fares, availability, balances, and currency rates are demo data. Live inventory and booking require a flight provider integration.

Passport import reads the first photo page locally using PDF.js and Tesseract.js, loaded on demand. Manual entry works without those downloads. Reservations created in the workspace are shared across tabs on the same site in this browser. Passport fields and sample reservations are kept in the current tab.

Airport data comes from [OurAirports](https://ourairports.com/data/). Map boundaries come from [Natural Earth](https://www.naturalearthdata.com/).
