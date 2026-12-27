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
  return [...agencies.values()];
}

function readCreatedAgencies() {
  const records = readPreference(AGENCY_DIRECTORY_KEY, []);
  return Array.isArray(records) ? records : [];
}

function agencyDirectory() {
  return [...new Map([...agencyDirectorySamples(), ...readCreatedAgencies()].map(record => [record.name, record])).values()];
}
