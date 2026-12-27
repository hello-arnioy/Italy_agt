"use strict";

const DEMO_AGENCY_NAME = "Sky Air Travels";
const DEMO_USERS_KEY = "popular.demoUsers";
const DEMO_ROLES_KEY = "popular.demoRoles";
const DEMO_ROLE_ASSIGNMENTS_KEY = "popular.demoRoleAssignments";
const COMPANY_ROLES_KEY = `${DEMO_ROLES_KEY}:${POPULAR_TRAVELS_ACCOUNT.name}`;
const COMPANY_ROLE_ASSIGNMENTS_KEY = `${DEMO_ROLE_ASSIGNMENTS_KEY}:${POPULAR_TRAVELS_ACCOUNT.name}`;
const DEMO_PERMISSIONS = ["Manage users", "Manage roles", "Manage bookings", "View payments"];
const AGENCY_AGENT_ROLE = "Agency/Agent";
const SALES_EXECUTIVE_ROLE = "Sales Executive";
const DEFAULT_DEMO_ROLES = [
  { name: "Super Admin", description: "Full control over system settings and user management.", permissions: DEMO_PERMISSIONS, fixed: true },
  { name: "Admin", description: "Manage users and daily agency operations.", permissions: ["Manage users", "Manage bookings", "View payments"], fixed: true },
  { name: AGENCY_AGENT_ROLE, description: "Search flights, create bookings, and find and view existing bookings.", permissions: ["Create bookings", "Manage bookings"], fixed: true },
  { name: SALES_EXECUTIVE_ROLE, description: "Manage bookings and view payment activity.", permissions: ["Manage bookings", "View payments"] },
  { name: "Customer Support", description: "Help travelers with their bookings.", permissions: ["Manage bookings"] },
];

function demoRoleLabel(name) {
  return flightText(name === AGENCY_AGENT_ROLE ? "Agency" : name);
}

function sampleRole(index) {
  if (index < 2) return "Super Admin";
  if (index === 2) return "Admin";
  if (index < 15) return "Sales Executive";
  if (index < 22) return "Customer Support";
  return "Unassigned";
}

function sampleDemoUsers() {
  const sampleNames = [
    "Alba Moretti", "Amelia Costa", "Andrea Riva", "Arianna Greco", "Bruno Marino", "Camilla Conti",
    "Carlo Gallo", "Chiara Rizzi", "Dario Fontana", "Elena Lombardi", "Elisa Ferretti", "Fabio Villa",
    "Giada Rossi", "Giulia Leone", "Irene Serra", "Leo Romano", "Luca Ricci", "Marco Bruno",
    "Marta De Luca", "Matteo Russo", "Mia Barbieri", "Nadia Costa", "Nina Martinelli", "Omar Ferri",
    "Paolo Esposito", "Rita Bellini", "Sara Colombo", "Sofia Rinaldi", "Teresa Giordano", "Vera Mancini",
    "Viola Ferrari", "Zoe Bianchi",
  ];
  const agencies = [DEMO_AGENCY_NAME, "Adriatic Travel Services", "Roma Travel Partners", "Milano Travel Office"];
  return sampleNames.map((name, index) => {
    const username = name.toLowerCase().replaceAll(" ", ".");
    return { name, username, email: username + "@example.com", agency: agencies[index % agencies.length],
      role: sampleRole(index), loginMinutes: 15 + index * 12, mobile: "+1 202 555 " + String(100 + index).padStart(4, "0"),
      status: index % 8 === 4 ? "Inactive" : index % 8 === 7 ? "Pending" : "Active" };
  });
}

function savedDemoUsers() {
  const saved = readPreference(DEMO_USERS_KEY, []);
  return Array.isArray(saved) ? saved : [];
}

function demoRoleAssignments(storageKey = DEMO_ROLE_ASSIGNMENTS_KEY) {
  const saved = readPreference(storageKey, {});
  return saved && typeof saved === "object" && !Array.isArray(saved) ? saved : {};
}

function listDemoUsers(users = [...sampleDemoUsers(), ...savedDemoUsers()], assignmentKey = DEMO_ROLE_ASSIGNMENTS_KEY) {
  const assignments = demoRoleAssignments(assignmentKey);
  return users.map(user => Object.hasOwn(assignments, user.username) ? { ...user, role: assignments[user.username] } : user);
}

function listCompanyUsers() {
  const { name, username, role } = POPULAR_TRAVELS_ACCOUNT;
  const account = { name, username, agency: name, role, email: "", mobile: "", status: "Active", loginMinutes: 0 };
  const team = savedDemoUsers().filter(user => user.agency === name);
  return [account, ...listDemoUsers(team, COMPANY_ROLE_ASSIGNMENTS_KEY)];
}

function roleStorageKeys(agency) {
  if (agency === POPULAR_TRAVELS_ACCOUNT.name) {
    return { rolesKey: COMPANY_ROLES_KEY, assignmentsKey: COMPANY_ROLE_ASSIGNMENTS_KEY };
  }
  if (agency === DEMO_AGENCY_NAME) {
    return { rolesKey: DEMO_ROLES_KEY, assignmentsKey: DEMO_ROLE_ASSIGNMENTS_KEY };
  }
  return { rolesKey: `${DEMO_ROLES_KEY}:${agency}`, assignmentsKey: `${DEMO_ROLE_ASSIGNMENTS_KEY}:${agency}` };
}

function sampleAgencyTeam(agency, existingCount) {
  const sampleIndex = agencyDirectorySamples().findIndex(record => record.name === agency);
  if (sampleIndex === -1) return [];

  const givenNames = ["Sofia", "Nicola", "Emma", "Riccardo", "Lucia", "Enrico",
    "Bianca", "Pietro", "Claudia", "Gabriele", "Silvia", "Alberto"];
  const familyNames = ["Bellini", "Romano", "Sartori", "Carbone", "Piras", "Gentile",
    "Marchetti", "Leone", "Fiore", "Landi", "Ferretti", "Verdi"];
  const officeSlug = agency.toLowerCase().replace(/[^a-z0-9]+/g, ".");
  const roles = ["Super Admin", "Admin"];

  return Array.from({ length: 12 - existingCount }, (_, index) => {
    const username = `demo.${officeSlug}.${index + 1}`;
    const familyName = familyNames[(index + sampleIndex) % familyNames.length];
    return {
      name: `${givenNames[index]} ${familyName}`,
      username,
      email: `${username}@example.com`,
      role: roles[index] ?? SALES_EXECUTIVE_ROLE,
    };
  });
}

function listAgencyUsers(record) {
  const agency = record.name;
  const accounts = new Map();
  for (const person of MASS_PERMISSION_PEOPLE) {
    if (person.officeType === "agency" && person.office === agency) {
      accounts.set(person.username, { name: person.name, username: person.username });
    }
  }
  for (const user of sampleDemoUsers()) {
    if (user.agency === agency) accounts.set(user.username, { ...user, role: SALES_EXECUTIVE_ROLE });
  }
  if (!accounts.has(record.username)) accounts.set(record.username, { name: record.owner, username: record.username });
  for (const user of sampleAgencyTeam(agency, accounts.size)) accounts.set(user.username, user);
  for (const user of savedDemoUsers()) {
    if (user.agency === agency) accounts.set(user.username, user);
  }
  const users = [...accounts.values()].map(person => ({
    agency, email: "", status: "Active", role: SALES_EXECUTIVE_ROLE, ...person,
  }));
  return listDemoUsers(users, roleStorageKeys(agency).assignmentsKey).map(user =>
    user.role === AGENCY_AGENT_ROLE ? { ...user, role: SALES_EXECUTIVE_ROLE } : user);
}

function saveDemoRoleAssignments(assignmentsKey, usernames, role) {
  const updates = Object.fromEntries(usernames.map(username => [username, role]));
  localStorage.setItem(assignmentsKey, JSON.stringify({ ...demoRoleAssignments(assignmentsKey), ...updates }));
}

function demoRoleSettings(storageKey = DEMO_ROLES_KEY) {
  const saved = readPreference(storageKey, []);
  return Array.isArray(saved) ? saved : [];
}

function listDemoRoles(users, storageKey = DEMO_ROLES_KEY, scopedAgency = false) {
  const saved = new Map(demoRoleSettings(storageKey).filter(role => !scopedAgency || role.name !== AGENCY_AGENT_ROLE)
    .map(role => [role.name, role]));
  const agencyAgent = DEFAULT_DEMO_ROLES.find(role => role.name === AGENCY_AGENT_ROLE);
  const defaults = scopedAgency ? [
    ...DEFAULT_DEMO_ROLES.filter(role => role.fixed && role.name !== AGENCY_AGENT_ROLE),
    { ...agencyAgent, name: SALES_EXECUTIVE_ROLE, fixed: false },
  ] : DEFAULT_DEMO_ROLES;
  const roles = defaults.map(role => role.fixed ? role : saved.get(role.name) ?? role);
  const names = new Set(roles.map(role => role.name));
  for (const [name, role] of saved) if (!names.has(name)) { roles.push(role); names.add(name); }
  for (const name of new Set(users.map(user => user.role))) {
    if (name && name !== "Unassigned" && !names.has(name)) {
      roles.push(DEFAULT_DEMO_ROLES.find(role => role.name === name) ?? { name, description: "", permissions: [] });
    }
  }
  return roles;
}
