"use strict";
const ALL =
  `1A_SEARCH_FLIGHT 1A_SEARCH_CALENDAR 1A_SEARCH_CONFIRM 1A_SEARCH_FARE_RULES 1A_SEARCH_UPSELL 1A_BOOKING_FLIGHT 1A_BOOKING_SEARCH 1A_BOOKING_RETRIVE 1A_BOOKING_UPDATE 1A_BOOKING_SPLIT 1A_BOOKING_REQUOTE 1A_BOOKING_CANCEL 1A_REBOOK_RESHOP 1A_REBOOK_QUOTE 1A_REBOOK_CONFIRM 1A_TICKET_QUOTE 1A_TICKET_ISSUE NEXI_PAY_AND_ISSUE_TICKET 1A_TICKET_RESHOP 1A_TICKET_REISSUE 1A_TICKET_REFUND 1A_TICKET_VOID 1A_REPORT_SALES
1A_ORDER_CONFIRM 1A_ORDER_CREATE 1A_ORDER_ISSUE 1A_ORDER_RETRIEVE 1A_ORDER_CANCEL 1A_ORDER_VOID
1F_SEARCH_FLIGHT 1F_SEARCH_CALENDAR 1F_SEARCH_CONFIRM 1F_SEARCH_FARE_RULES 1F_BOOKING_FLIGHT 1F_BOOKING_RETRIVE 1F_BOOKING_UPDATE 1F_BOOKING_SPLIT 1F_BOOKING_REQUOTE 1F_BOOKING_CANCEL 1F_REBOOK_CONFIRM 1F_REBOOK_QUOTE 1F_REBOOK_RESHOP 1F_TICKET_ISSUE 1F_TICKET_RESHOP 1F_TICKET_REISSUE 1F_TICKET_CHANGE 1F_TICKET_REFUND 1F_TICKET_VOID 1F_INVOICE_MANUAL
TK_SEARCH_FLIGHT TK_SEARCH_CALENDAR TK_SEARCH_CONFIRM TK_SEARCH_FARE_RULES TK_BOOKING_FLIGHT TK_BOOKING_SEARCH TK_BOOKING_RETRIVE TK_BOOKING_UPDATE TK_BOOKING_SPLIT TK_BOOKING_REQUOTE TK_BOOKING_CANCEL TK_REBOOK_RESHOP TK_REBOOK_QUOTE TK_REBOOK_CONFIRM TK_TICKET_ISSUE TK_TICKET_RESHOP TK_TICKET_QUOTE TK_TICKET_REISSUE TK_TICKET_REFUND TK_TICKET_VOID TK_INVOICE_MANUAL
FZ_SEARCH_FLIGHT FZ_SEARCH_CONFIRM FZ_SEARCH_FARE_RULES FZ_BOOKING_FLIGHT FZ_BOOKING_RETRIVE FZ_BOOKING_UPDATE FZ_BOOKING_REQUOTE FZ_BOOKING_CANCEL FZ_ANCILLARY_BAGGAGE_ADD FZ_ANCILLARY_MEAL_ADD FZ_ANCILLARY_SEAT_ADD FZ_BOOKING_ANCILLARY_REMOVE FZ_TICKET_ISSUE FZ_TICKET_VOID
G9_SEARCH_FLIGHT G9_SEARCH_CONFIRM G9_BOOKING_FLIGHT G9_BOOKING_RETRIVE G9_BOOKING_UPDATE G9_ANCILLARY_BAGGAGE_ADD G9_ANCILLARY_MEAL_ADD G9_ANCILLARY_SEAT_ADD G9_TICKET_ISSUE
BOOKING_RETRIEVE_OUTSIDE
USER_LIST USER_VIEW USER_CREATE USER_UPDATE USER_INACTIVE USER_DELETE USER_PASSWORD_RESET_EMAIL USER_VIEW_AS DEVICE_BLOCK_UNBLOCK TWO_FACTOR_MANAGE
OFFICE_LIST OFFICE_VIEW OFFICE_CREATE OFFICE_UPDATE OFFICE_INACTIVE OFFICE_DELETE OFFICE_MARGIN OFFICE_SEARCH_CONTROL GDS_OFFICE_ASSIGN GDS_OFFICE_CREATE GDS_OFFICE_UPDATE
DOCUMENT_VIEW DOCUMENT_UPLOAD DOCUMENT_DOWNLOAD DOCUMENT_UPDATE DOCUMENT_DELETE PROFILE_UPGRADE PROFILE_REVIEW AGREEMENT_VIEW AGREEMENT_MANAGE
REPORT_BOOKING REPORT_SEARCH REPORT_ACTIVITY REPORT_FARE_TIMELIMIT REPORT_UPCOMING_DEPARTURE REPORT_USER_ACTIVITY REPORT_OFFICE_ACTIVITY REPORT_DUPLICATE_BOOKING REPORT_REQUEST
AIRLINE_VIEW AIRLINE_CREATE AIRLINE_UPDATE AIRLINE_DELETE AIRPORT_VIEW AIRPORT_CREATE AIRPORT_UPDATE AIRPORT_DELETE BANNER_VIEW BANNER_CREATE BANNER_STATUS BANNER_PRIORITY BANNER_DELETE
FOP_VIEW FOP_CREATE FOP_UPDATE FOP_DELETE FOP_SELECT INVOICE_VIEW INVOICE_CREATE INVOICE_UPDATE LIMIT_LIST LIMIT_VIEW LIMIT_CREATE LIMIT_UPDATE PAYMENTSLIP_LIST PAYMENTSLIP_VIEW PAYMENTSLIP_UPLOAD PAYMENTSLIP_DELETE
PERMISSION_LIST PERMISSION_VIEW PERMISSION_ASSIGN PERMISSION_UPDATE
ROLE_LIST ROLE_VIEW ROLE_CREATE ROLE_UPDATE ROLE_ASSIGN ROLE_DELETE`
    .split(/\s+/)
    .filter(Boolean);
const ALLSET = new Set(ALL);
const SAMPLE_COMPANY_PERMISSIONS = new Set(
  `PROFILE_REVIEW AGREEMENT_VIEW AGREEMENT_MANAGE AIRLINE_CREATE AIRLINE_UPDATE AIRLINE_DELETE AIRLINE_VIEW AIRPORT_CREATE AIRPORT_UPDATE AIRPORT_DELETE AIRPORT_VIEW BANNER_CREATE BANNER_VIEW BANNER_STATUS BANNER_PRIORITY BANNER_DELETE FOP_CREATE FOP_VIEW FOP_UPDATE FOP_DELETE OFFICE_DELETE OFFICE_SEARCH_CONTROL USER_DELETE USER_PASSWORD_RESET_EMAIL USER_VIEW_AS DEVICE_BLOCK_UNBLOCK TWO_FACTOR_MANAGE REPORT_REQUEST REPORT_DUPLICATE_BOOKING PAYMENTSLIP_DELETE GDS_OFFICE_ASSIGN GDS_OFFICE_CREATE GDS_OFFICE_UPDATE 1A_ORDER_VOID 1A_TICKET_REFUND 1A_TICKET_VOID 1F_TICKET_REFUND 1F_TICKET_VOID TK_TICKET_REFUND TK_TICKET_VOID FZ_TICKET_VOID ROLE_LIST ROLE_VIEW ROLE_CREATE ROLE_UPDATE ROLE_ASSIGN ROLE_DELETE`.split(
    /\s+/,
  ),
);
const NEW_PERMS = new Set([
  "FZ_ANCILLARY_BAGGAGE_ADD",
  "FZ_ANCILLARY_MEAL_ADD",
  "FZ_ANCILLARY_SEAT_ADD",
  "G9_ANCILLARY_BAGGAGE_ADD",
  "G9_ANCILLARY_MEAL_ADD",
  "G9_ANCILLARY_SEAT_ADD",
]);

/* ===== One plain-language name per permission code ===== */
const GDS_LABEL = {
  SEARCH_FLIGHT: ["Search flights", "Search for flights and see fares."],
  SEARCH_CALENDAR: ["Fare calendar", "Compare prices on nearby dates."],
  SEARCH_CONFIRM: ["Confirm price & seats", "Check the final price and seats before booking."],
  SEARCH_FARE_RULES: ["Read fare rules", "See baggage, change and refund rules of a fare."],
  SEARCH_UPSELL: ["See higher fare options", "Show better fare types for the same flight."],
  BOOKING_FLIGHT: ["Create the booking", "Save the booking for the passengers."],
  BOOKING_SEARCH: ["Search the booking list", "Look up bookings in the list."],
  BOOKING_RETRIVE: [
    "Open a booking",
    "Open a booking by its reference. Most booking actions need this.",
  ],
  BOOKING_UPDATE: ["Edit passenger details", "Add passport details or accept a new price."],
  BOOKING_SPLIT: ["Split a booking", "Move some passengers into a separate booking."],
  BOOKING_REQUOTE: [
    "Get a new price for a booking",
    "Check today's price for a booking that isn't ticketed.",
  ],
  BOOKING_CANCEL: ["Cancel a booking", "Cancel a booking before it is ticketed."],
  BOOKING_ANCILLARY_REMOVE: ["Remove extras", "Take extras off a booking."],
  ANCILLARY_BAGGAGE_ADD: ["Baggage", "Add extra checked bags."],
  ANCILLARY_MEAL_ADD: ["Meal", "Add a meal for a passenger."],
  ANCILLARY_SEAT_ADD: ["Seat", "Choose or change a seat."],
  ORDER_CONFIRM: ["Confirm price & seats", "Check the final price and seats before booking."],
  ORDER_CREATE: ["Create the booking", "Save the booking for the passengers."],
  ORDER_ISSUE: ["Issue the ticket", "Turn a booking into a paid ticket."],
  ORDER_RETRIEVE: [
    "Open a booking",
    "Open a booking by its reference. Most booking actions need this.",
  ],
  ORDER_CANCEL: ["Cancel a booking", "Cancel a booking before it is ticketed."],
  ORDER_VOID: [
    "Cancel a ticket the same day (void)",
    "Cancel a ticket on the day it was issued, with no fee.",
  ],
  REBOOK_RESHOP: ["Find new flights", "Search other flights for a booking that isn't ticketed."],
  REBOOK_QUOTE: ["Price the change", "See the price difference for the new flights."],
  REBOOK_CONFIRM: ["Confirm the change", "Move the booking to the new flights."],
  TICKET_QUOTE: [
    "See the ticket price",
    "Calculate the price before issuing or changing a ticket.",
  ],
  TICKET_ISSUE: ["Issue the ticket", "Turn a booking into a paid ticket."],
  TICKET_RESHOP: [
    "Check if a ticket can be changed",
    "Check the rules and search new flights for an issued ticket.",
  ],
  TICKET_REISSUE: ["Issue the changed ticket", "Issue the new ticket for the changed trip."],
  TICKET_CHANGE: ["Apply the change & issue", "Apply the flight change and issue the new ticket."],
  TICKET_REFUND: ["Refund a ticket", "Start and process a ticket refund."],
  TICKET_VOID: [
    "Cancel a ticket the same day (void)",
    "Cancel a ticket on the day it was issued, with no fee.",
  ],
  REPORT_SALES: ["Sales report", "See ticket sales for this system."],
  INVOICE_MANUAL: ["Manual invoices", "Create invoices for bookings by hand."],
};
const CODE_LABEL = {
  "1F_TICKET_REISSUE": [
    "Check if a ticket can be changed",
    "Check the rules and search new flights for an issued ticket.",
  ],
  "1F_TICKET_CHANGE": ["Issue the changed ticket", "Issue the new ticket for the changed trip."],
  NEXI_PAY_AND_ISSUE_TICKET: [
    "Pay by card (Nexi) and issue",
    "Pay with a card through Nexi and issue the ticket.",
  ],
  BOOKING_RETRIEVE_OUTSIDE: [
    "Open bookings made outside the portal",
    "Open a booking made directly in the booking system.",
  ],
  USER_LIST: ["See list", "See the list of users."],
  USER_VIEW: ["Open", "Open a user's details."],
  USER_CREATE: ["Add", "Create a new login."],
  USER_UPDATE: ["Edit", "Change a user's details."],
  USER_INACTIVE: ["Deactivate", "Switch a login off."],
  USER_DELETE: ["Delete", "Remove a login for good."],
  USER_PASSWORD_RESET_EMAIL: ["Password reset", "Email a link to set a new password."],
  USER_VIEW_AS: ["View as user", "See the portal as that user."],
  DEVICE_BLOCK_UNBLOCK: ["Block devices", "Block or unblock a device."],
  TWO_FACTOR_MANAGE: ["Two-step login", "Turn two-step login on or off."],
  OFFICE_LIST: ["See list", "See the list of agencies."],
  OFFICE_VIEW: ["Open", "Open an agency's details."],
  OFFICE_CREATE: ["Add", "Create a new agency."],
  OFFICE_UPDATE: ["Edit", "Change an agency's details."],
  OFFICE_INACTIVE: ["Deactivate", "Deactivate an agency."],
  OFFICE_DELETE: ["Delete", "Permanently remove an agency."],
  OFFICE_MARGIN: ["Markup", "Set the markup an agency adds to fares."],
  OFFICE_SEARCH_CONTROL: ["Search access", "Choose who may search flights."],
  GDS_OFFICE_ASSIGN: ["Link PCC", "Link an agency to a booking-system ID (PCC)."],
  GDS_OFFICE_CREATE: ["Add PCC", "Create a booking-system ID."],
  GDS_OFFICE_UPDATE: ["Edit PCC", "Change an agency's booking-system ID."],
  DOCUMENT_VIEW: ["Open", "See an agency's documents."],
  DOCUMENT_UPLOAD: ["Upload", "Upload documents."],
  DOCUMENT_DOWNLOAD: ["Download", "Download documents."],
  DOCUMENT_UPDATE: ["Edit", "Change documents."],
  DOCUMENT_DELETE: ["Delete", "Delete documents."],
  PROFILE_UPGRADE: ["Fill in profile", "Open and send the agency profile form."],
  PROFILE_REVIEW: ["Review profiles", "Approve or reject agency profile changes."],
  AGREEMENT_VIEW: ["See agreements", "See agreement templates and history."],
  AGREEMENT_MANAGE: ["Send agreements", "Write templates and send agreements to sign."],
  REPORT_BOOKING: ["Booking report", "See and export bookings."],
  REPORT_SEARCH: ["Search report", "See the flight searches made."],
  REPORT_ACTIVITY: ["Daily activity report", "See what happened today."],
  REPORT_FARE_TIMELIMIT: ["Fare time-limit report", "Bookings whose fare will expire soon."],
  REPORT_UPCOMING_DEPARTURE: ["Upcoming departures", "Trips leaving soon."],
  REPORT_USER_ACTIVITY: ["User statistics", "Activity numbers for one user."],
  REPORT_OFFICE_ACTIVITY: ["Agency activity report", "Activity for each agency."],
  REPORT_DUPLICATE_BOOKING: ["Duplicate booking report", "Find passengers booked twice."],
  REPORT_REQUEST: ["System logs", "API request and login logs."],
  AIRLINE_VIEW: ["Open", "See airlines."],
  AIRLINE_CREATE: ["Add", "Add an airline."],
  AIRLINE_UPDATE: ["Edit", "Change an airline."],
  AIRLINE_DELETE: ["Delete", "Delete an airline."],
  AIRPORT_VIEW: ["Open", "See airports."],
  AIRPORT_CREATE: ["Add", "Add an airport."],
  AIRPORT_UPDATE: ["Edit", "Change an airport."],
  AIRPORT_DELETE: ["Delete", "Delete an airport."],
  BANNER_VIEW: ["Open", "See banners."],
  BANNER_CREATE: ["Add", "Upload a banner."],
  BANNER_STATUS: ["On / off", "Show or hide a banner."],
  BANNER_PRIORITY: ["Reorder", "Change which banner shows first."],
  BANNER_DELETE: ["Delete", "Delete a banner."],
  FOP_VIEW: ["Open", "See payment methods."],
  FOP_CREATE: ["Add", "Add a payment method."],
  FOP_UPDATE: ["Reorder", "Change the order of payment methods."],
  FOP_DELETE: ["Delete", "Remove a payment method."],
  FOP_SELECT: ["Choose at ticketing", "Pick how a ticket is paid when issuing it."],
  INVOICE_VIEW: ["Balance & statement", "Open the balance and account statement."],
  INVOICE_CREATE: ["Create", "Create invoices."],
  INVOICE_UPDATE: ["Edit", "Change invoices."],
  LIMIT_LIST: ["See list", "See the list of credit limits."],
  LIMIT_VIEW: ["Open", "See an agency's credit limit."],
  LIMIT_CREATE: ["Add", "Set a credit limit."],
  LIMIT_UPDATE: ["Edit", "Change a credit limit."],
  PAYMENTSLIP_LIST: ["See list", "See payment slips."],
  PAYMENTSLIP_VIEW: ["Open", "Open a payment slip."],
  PAYMENTSLIP_UPLOAD: ["Upload", "Upload a payment slip."],
  PAYMENTSLIP_DELETE: ["Delete", "Delete a payment slip."],
  PERMISSION_LIST: ["See list", "See the list of permissions."],
  PERMISSION_VIEW: ["Open", "See which permissions an agency has."],
  PERMISSION_ASSIGN: ["Use this page", "Open Mass Permission and load people."],
  PERMISSION_UPDATE: ["Save changes", "Save changes on this page."],
  ROLE_LIST: ["See list", "Old role system. Not used."],
  ROLE_VIEW: ["Open", "Old role system. Not used."],
  ROLE_CREATE: ["Add", "Old role system. Not used."],
  ROLE_UPDATE: ["Edit", "Old role system. Not used."],
  ROLE_ASSIGN: ["Assign", "Old role system. Not used."],
  ROLE_DELETE: ["Delete", "Old role system. Not used."],
};
const PROVIDERS = {
  "1A": "Amadeus",
  "1A_NDC": "Amadeus NDC",
  "1F": "Farelogix",
  TK: "Turkish Airlines (TKConnect)",
  FZ: "Flydubai",
  G9: "Air Arabia",
};
function provOf(p) {
  const pre = p.split("_")[0];
  if (!["1A", "1F", "TK", "FZ", "G9"].includes(pre))
    return p === "NEXI_PAY_AND_ISSUE_TICKET" ? "1A" : null;
  return p.startsWith("1A_ORDER_") ? "1A_NDC" : pre;
}
function label(p) {
  if (CODE_LABEL[p]) return { name: flightText(CODE_LABEL[p][0]), desc: flightText(CODE_LABEL[p][1]) };
  const l = GDS_LABEL[p.split("_").slice(1).join("_")];
  if (l) return { name: flightText(l[0]), desc: flightText(l[1]) };
  const h = p.toLowerCase().replace(/_/g, " ");
  return { name: h[0].toUpperCase() + h.slice(1), desc: "" };
}
