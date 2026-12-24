"use strict";

// Active permission catalog from https://hello-arnioy.github.io/Mass-Permission/.
const ROLE_PERMISSION_CATALOG = [
  { id: "1A", name: "Amadeus", scope: "gds", groups: {
    "Search & book": [
      {name: "Book a flight", steps: [["1A_SEARCH_FLIGHT", "Search flights"], ["1A_SEARCH_CONFIRM", "Confirm price & seats"], ["1A_BOOKING_FLIGHT", "Create the booking"]]},
      {name: "Fare calendar", code: "1A_SEARCH_CALENDAR"},
      {name: "Read fare rules", code: "1A_SEARCH_FARE_RULES"},
      {name: "See higher fare options", code: "1A_SEARCH_UPSELL"},
    ],
    "Manage the booking": [
      {name: "Search the booking list", code: "1A_BOOKING_SEARCH"},
      {name: "Open a booking", code: "1A_BOOKING_RETRIVE"},
      {name: "Edit passenger details", code: "1A_BOOKING_UPDATE"},
      {name: "Get a new price for a booking", code: "1A_BOOKING_REQUOTE"},
      {name: "Split a booking", code: "1A_BOOKING_SPLIT"},
      {name: "Change flights before ticketing", steps: [["1A_REBOOK_RESHOP", "Find new flights"], ["1A_REBOOK_QUOTE", "Price the change"], ["1A_REBOOK_CONFIRM", "Confirm the change"]]},
      {name: "Cancel a booking", code: "1A_BOOKING_CANCEL"},
    ],
    "Issue the ticket": [
      {name: "Issue a ticket", steps: [["1A_TICKET_QUOTE", "See the ticket price"], ["1A_TICKET_ISSUE", "Issue the ticket"]]},
      {name: "Pay by card (Nexi) and issue", code: "NEXI_PAY_AND_ISSUE_TICKET"},
    ],
    "After ticketing": [
      {name: "Cancel a ticket the same day (void)", code: "1A_TICKET_VOID"},
      {name: "Change a ticket (reissue)", steps: [["1A_TICKET_RESHOP", "Check if a ticket can be changed"], ["1A_TICKET_QUOTE", "See the ticket price"], ["1A_TICKET_REISSUE", "Issue the changed ticket"]]},
      {name: "Refund a ticket", code: "1A_TICKET_REFUND"},
    ],
    "Reports & invoices": [
      {name: "Sales report", code: "1A_REPORT_SALES"},
    ],
  } },
  { id: "1A_NDC", name: "Amadeus NDC (airline offers)", scope: "gds", groups: {
    "Search & book": [
      {name: "Book a flight", steps: [["1A_SEARCH_FLIGHT", "Search flights"], ["1A_ORDER_CONFIRM", "Confirm price & seats"], ["1A_ORDER_CREATE", "Create the booking"]]},
    ],
    "Manage the booking": [
      {name: "Open a booking", code: "1A_ORDER_RETRIEVE"},
      {name: "Cancel a booking", code: "1A_ORDER_CANCEL"},
    ],
    "Issue the ticket": [
      {name: "Issue a ticket", code: "1A_ORDER_ISSUE"},
    ],
    "After ticketing": [
      {name: "Cancel a ticket the same day (void)", code: "1A_ORDER_VOID"},
    ],
  } },
  { id: "1F", name: "Farelogix", scope: "gds", groups: {
    "Search & book": [
      {name: "Book a flight", steps: [["1F_SEARCH_FLIGHT", "Search flights"], ["1F_SEARCH_CONFIRM", "Confirm price & seats"], ["1F_BOOKING_FLIGHT", "Create the booking"]]},
      {name: "Fare calendar", code: "1F_SEARCH_CALENDAR"},
      {name: "Read fare rules", code: "1F_SEARCH_FARE_RULES"},
    ],
    "Manage the booking": [
      {name: "Open a booking", code: "1F_BOOKING_RETRIVE"},
      {name: "Edit passenger details", code: "1F_BOOKING_UPDATE"},
      {name: "Get a new price for a booking", code: "1F_BOOKING_REQUOTE"},
      {name: "Split a booking", code: "1F_BOOKING_SPLIT"},
      {name: "Change flights before ticketing", steps: [["1F_REBOOK_RESHOP", "Find new flights"], ["1F_REBOOK_QUOTE", "Price the change"], ["1F_REBOOK_CONFIRM", "Confirm the change"]]},
      {name: "Cancel a booking", code: "1F_BOOKING_CANCEL"},
    ],
    "Issue the ticket": [
      {name: "Issue a ticket", code: "1F_TICKET_ISSUE"},
    ],
    "After ticketing": [
      {name: "Cancel a ticket the same day (void)", code: "1F_TICKET_VOID"},
      {name: "Change a ticket (reissue)", steps: [["1F_TICKET_REISSUE", "Check if a ticket can be changed"], ["1F_TICKET_CHANGE", "Issue the changed ticket"]]},
      {name: "Refund a ticket", code: "1F_TICKET_REFUND"},
    ],
    "Reports & invoices": [
      {name: "Manual invoices", code: "1F_INVOICE_MANUAL"},
    ],
  } },
  { id: "TK", name: "Turkish Airlines (TKConnect)", scope: "gds", groups: {
    "Search & book": [
      {name: "Book a flight", steps: [["TK_SEARCH_FLIGHT", "Search flights"], ["TK_SEARCH_CONFIRM", "Confirm price & seats"], ["TK_BOOKING_FLIGHT", "Create the booking"]]},
      {name: "Fare calendar", code: "TK_SEARCH_CALENDAR"},
      {name: "Read fare rules", code: "TK_SEARCH_FARE_RULES"},
    ],
    "Manage the booking": [
      {name: "Search the booking list", code: "TK_BOOKING_SEARCH"},
      {name: "Open a booking", code: "TK_BOOKING_RETRIVE"},
      {name: "Edit passenger details", code: "TK_BOOKING_UPDATE"},
      {name: "Get a new price for a booking", code: "TK_BOOKING_REQUOTE"},
      {name: "Split a booking", code: "TK_BOOKING_SPLIT"},
      {name: "Change flights before ticketing", steps: [["TK_REBOOK_RESHOP", "Find new flights"], ["TK_REBOOK_QUOTE", "Price the change"], ["TK_REBOOK_CONFIRM", "Confirm the change"]]},
      {name: "Cancel a booking", code: "TK_BOOKING_CANCEL"},
    ],
    "Issue the ticket": [
      {name: "Issue a ticket", code: "TK_TICKET_ISSUE"},
    ],
    "After ticketing": [
      {name: "Cancel a ticket the same day (void)", code: "TK_TICKET_VOID"},
      {name: "Change a ticket (reissue)", steps: [["TK_TICKET_RESHOP", "Check if a ticket can be changed"], ["TK_TICKET_QUOTE", "See the ticket price"], ["TK_TICKET_REISSUE", "Issue the changed ticket"]]},
      {name: "Refund a ticket", code: "TK_TICKET_REFUND"},
    ],
    "Reports & invoices": [
      {name: "Manual invoices", code: "TK_INVOICE_MANUAL"},
    ],
  } },
  { id: "FZ", name: "Flydubai", scope: "gds", groups: {
    "Search & book": [
      {name: "Book a flight", steps: [["FZ_SEARCH_FLIGHT", "Search flights"], ["FZ_SEARCH_CONFIRM", "Confirm price & seats"], ["FZ_BOOKING_FLIGHT", "Create the booking"]]},
      {name: "Read fare rules", code: "FZ_SEARCH_FARE_RULES"},
    ],
    "Manage the booking": [
      {name: "Open a booking", code: "FZ_BOOKING_RETRIVE"},
      {name: "Edit passenger details", code: "FZ_BOOKING_UPDATE"},
      {name: "Get a new price for a booking", code: "FZ_BOOKING_REQUOTE"},
      {name: "Cancel a booking", code: "FZ_BOOKING_CANCEL"},
    ],
    "Extras": [
      {name: "Baggage", code: "FZ_ANCILLARY_BAGGAGE_ADD"},
      {name: "Meal", code: "FZ_ANCILLARY_MEAL_ADD"},
      {name: "Seat", code: "FZ_ANCILLARY_SEAT_ADD"},
      {name: "Remove extras", code: "FZ_BOOKING_ANCILLARY_REMOVE"},
    ],
    "Issue the ticket": [
      {name: "Issue a ticket", code: "FZ_TICKET_ISSUE"},
    ],
    "After ticketing": [
      {name: "Cancel a ticket the same day (void)", code: "FZ_TICKET_VOID"},
    ],
  } },
  { id: "G9", name: "Air Arabia", scope: "gds", groups: {
    "Search & book": [
      {name: "Book a flight", steps: [["G9_SEARCH_FLIGHT", "Search flights"], ["G9_SEARCH_CONFIRM", "Confirm price & seats"], ["G9_BOOKING_FLIGHT", "Create the booking"]]},
    ],
    "Manage the booking": [
      {name: "Open a booking", code: "G9_BOOKING_RETRIVE"},
      {name: "Edit passenger details", code: "G9_BOOKING_UPDATE"},
    ],
    "Extras": [
      {name: "Baggage", code: "G9_ANCILLARY_BAGGAGE_ADD"},
      {name: "Meal", code: "G9_ANCILLARY_MEAL_ADD"},
      {name: "Seat", code: "G9_ANCILLARY_SEAT_ADD"},
    ],
    "Issue the ticket": [
      {name: "Issue a ticket", code: "G9_TICKET_ISSUE"},
    ],
  } },
  { id: "allgds", name: "All booking systems", scope: "gds", groups: {
    "Manage the booking": [
      {name: "Open bookings made outside the portal", code: "BOOKING_RETRIEVE_OUTSIDE"},
    ],
  } },
  { id: "users", name: "Users", scope: "general", groups: {
    "Users": [
      {name: "See list", code: "USER_LIST"},
      {name: "Open", code: "USER_VIEW"},
      {name: "Add", code: "USER_CREATE"},
      {name: "Edit", code: "USER_UPDATE"},
      {name: "Deactivate", code: "USER_INACTIVE"},
      {name: "Delete", code: "USER_DELETE"},
    ],
    "User security": [
      {name: "Password reset", code: "USER_PASSWORD_RESET_EMAIL"},
      {name: "View as user", code: "USER_VIEW_AS"},
      {name: "Block devices", code: "DEVICE_BLOCK_UNBLOCK"},
      {name: "Two-step login", code: "TWO_FACTOR_MANAGE"},
    ],
  } },
  { id: "offices", name: "Offices & agencies", scope: "general", groups: {
    "Offices": [
      {name: "See list", code: "OFFICE_LIST"},
      {name: "Open", code: "OFFICE_VIEW"},
      {name: "Add", code: "OFFICE_CREATE"},
      {name: "Edit", code: "OFFICE_UPDATE"},
      {name: "Deactivate", code: "OFFICE_INACTIVE"},
      {name: "Delete", code: "OFFICE_DELETE"},
    ],
    "Office settings & PCC": [
      {name: "Markup", code: "OFFICE_MARGIN"},
      {name: "Search access", code: "OFFICE_SEARCH_CONTROL"},
      {name: "Add PCC", code: "GDS_OFFICE_CREATE"},
      {name: "Link PCC", code: "GDS_OFFICE_ASSIGN"},
      {name: "Edit PCC", code: "GDS_OFFICE_UPDATE"},
    ],
    "Office documents": [
      {name: "Open", code: "DOCUMENT_VIEW"},
      {name: "Upload", code: "DOCUMENT_UPLOAD"},
      {name: "Download", code: "DOCUMENT_DOWNLOAD"},
      {name: "Edit", code: "DOCUMENT_UPDATE"},
      {name: "Delete", code: "DOCUMENT_DELETE"},
    ],
    "Agency profile & agreements": [
      {name: "Fill in profile", code: "PROFILE_UPGRADE"},
      {name: "Review profiles", code: "PROFILE_REVIEW"},
      {name: "See agreements", code: "AGREEMENT_VIEW"},
      {name: "Send agreements", code: "AGREEMENT_MANAGE"},
    ],
  } },
  { id: "reports", name: "Reports", scope: "general", groups: {
    "Reports": [
      {name: "Booking report", code: "REPORT_BOOKING"},
      {name: "Search report", code: "REPORT_SEARCH"},
      {name: "Daily activity report", code: "REPORT_ACTIVITY"},
      {name: "Fare time-limit report", code: "REPORT_FARE_TIMELIMIT"},
      {name: "Upcoming departures", code: "REPORT_UPCOMING_DEPARTURE"},
      {name: "User statistics", code: "REPORT_USER_ACTIVITY"},
      {name: "Office activity report", code: "REPORT_OFFICE_ACTIVITY"},
      {name: "Duplicate booking report", code: "REPORT_DUPLICATE_BOOKING"},
      {name: "System logs", code: "REPORT_REQUEST"},
    ],
  } },
  { id: "reference", name: "Airlines, airports & banners", scope: "general", groups: {
    "Airlines": [
      {name: "Open", code: "AIRLINE_VIEW"},
      {name: "Add", code: "AIRLINE_CREATE"},
      {name: "Edit", code: "AIRLINE_UPDATE"},
      {name: "Delete", code: "AIRLINE_DELETE"},
    ],
    "Airports": [
      {name: "Open", code: "AIRPORT_VIEW"},
      {name: "Add", code: "AIRPORT_CREATE"},
      {name: "Edit", code: "AIRPORT_UPDATE"},
      {name: "Delete", code: "AIRPORT_DELETE"},
    ],
    "Banners": [
      {name: "Open", code: "BANNER_VIEW"},
      {name: "Add", code: "BANNER_CREATE"},
      {name: "On / off", code: "BANNER_STATUS"},
      {name: "Reorder", code: "BANNER_PRIORITY"},
      {name: "Delete", code: "BANNER_DELETE"},
    ],
  } },
  { id: "money", name: "Money & payments", scope: "sensitive", groups: {
    "Payment methods": [
      {name: "Open", code: "FOP_VIEW"},
      {name: "Add", code: "FOP_CREATE"},
      {name: "Reorder", code: "FOP_UPDATE"},
      {name: "Choose at ticketing", code: "FOP_SELECT"},
      {name: "Delete", code: "FOP_DELETE"},
    ],
    "Invoices & balance": [
      {name: "Balance & statement", code: "INVOICE_VIEW"},
      {name: "Create", code: "INVOICE_CREATE"},
      {name: "Edit", code: "INVOICE_UPDATE"},
    ],
    "Credit limits": [
      {name: "See list", code: "LIMIT_LIST"},
      {name: "Open", code: "LIMIT_VIEW"},
      {name: "Add", code: "LIMIT_CREATE"},
      {name: "Edit", code: "LIMIT_UPDATE"},
    ],
    "Payment slips": [
      {name: "See list", code: "PAYMENTSLIP_LIST"},
      {name: "Open", code: "PAYMENTSLIP_VIEW"},
      {name: "Upload", code: "PAYMENTSLIP_UPLOAD"},
      {name: "Delete", code: "PAYMENTSLIP_DELETE"},
    ],
  } },
  { id: "admin", name: "Permissions", scope: "sensitive", groups: {
    "Permissions": [
      {name: "See list", code: "PERMISSION_LIST"},
      {name: "Open", code: "PERMISSION_VIEW"},
      {name: "Use this page", code: "PERMISSION_ASSIGN"},
      {name: "Save changes", code: "PERMISSION_UPDATE"},
    ],
  } },
];
