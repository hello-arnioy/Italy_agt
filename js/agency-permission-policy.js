"use strict";

const MASS_PERMISSION_STORAGE_KEY = "popular-exact-source-permissions-v1";

function agencyRolesUrl(agency) {
  return "roles-permissions.html?" + new URLSearchParams({ agency });
}

function readAgencyPermissionPolicies() {
  const record = readPreference(MASS_PERMISSION_STORAGE_KEY, null);
  const policy = record?.version === 1 ? record.agencyAvailability : null;
  return policy && typeof policy === "object" && !Array.isArray(policy) ? policy : {};
}

const AGENCY_DIRECTORY_KEY = "popular.configuration.agencies";

function readCreatedAgencies() {
  const records = readPreference(AGENCY_DIRECTORY_KEY, []);
  return Array.isArray(records) ? records : [];
}
