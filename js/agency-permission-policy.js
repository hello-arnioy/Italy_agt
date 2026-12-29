"use strict";

const MASS_PERMISSION_STORAGE_KEY = "popular-exact-source-permissions-v1";

function agencyRolesUrl(agency) {
  return "roles-permissions.html?" + new URLSearchParams({ agency });
}

function agencyUsersUrl(agency) {
  return "users.html?" + new URLSearchParams({ agency });
}

function readAgencyPermissionPolicies() {
  const record = readPreference(MASS_PERMISSION_STORAGE_KEY, null);
  const policy = record?.version === 1 ? record.agencyAvailability : null;
  return policy && typeof policy === "object" && !Array.isArray(policy) ? policy : {};
}

const AGENCY_STATUSES = ["Active", "Inactive", "Pending"];
const AGENCY_DIRECTORY_KEY = "popular.configuration.agencies";

function agencyDirectorySamples() {
  const agencies = new Map();
  for (const person of MASS_PERMISSION_PEOPLE) {
    if (person.officeType === "agency" && !agencies.has(person.office)) {
      agencies.set(person.office, { name: person.office, owner: person.name, username: person.username });
    }
  }
  for (const [name, owner] of [
    ["Islam Service Center", "Phillip Schleifer"],
    ["Adriatic Travel Services", "Amelia Costa"],
    ["Roma Travel Partners", "Andrea Riva"],
    ["Milano Travel Office", "Arianna Greco"],
    ["Sky Air Travels", "Bruno Marino"],
  ]) {
    if (!agencies.has(name)) agencies.set(name, { name, owner, username: owner.toLowerCase().replaceAll(" ", ".") });
  }
  const sampleDates = ["2027-03-31", "2027-06-30", "2027-12-31"].map(value => demoDate(value));
  return [...agencies.values()].map((record, index) => ({
    ...record,
    email: record.username.toLowerCase() + "@example.com",
    validity: sampleDates[index % sampleDates.length],
    verification: "No Submission",
    status: ["Active", "Pending", "Active", "Inactive"][index % 4],
  }));
}

function readCreatedAgencies() {
  const records = readPreference(AGENCY_DIRECTORY_KEY, []);
  return Array.isArray(records) ? records : [];
}

function agencyDirectory() {
  const legacyStatuses = new Map([["Approved", "Active"], ["Rejected", "Inactive"]]);
  const created = readCreatedAgencies().map(record => ({
    ...record,
    status: AGENCY_STATUSES.includes(record.status)
      ? record.status : (legacyStatuses.get(record.status) ?? "Pending"),
  }));
  return [...new Map([...agencyDirectorySamples(), ...created].map(record => [record.name, record])).values()];
}
