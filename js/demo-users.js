"use strict";

const DEMO_AGENCY_NAME = "Sky Air Travels";
const DEMO_USERS_KEY = "popular.demoUsers";
const DEMO_ROLES_KEY = "popular.demoRoles";
const DEMO_ROLE_ASSIGNMENTS_KEY = "popular.demoRoleAssignments";
const COMPANY_ROLES_KEY = `${DEMO_ROLES_KEY}:${POPULAR_TRAVELS_ACCOUNT.name}`;
const COMPANY_ROLE_ASSIGNMENTS_KEY = `${DEMO_ROLE_ASSIGNMENTS_KEY}:${POPULAR_TRAVELS_ACCOUNT.name}`;
const DEMO_PERMISSIONS = ["Manage users", "Manage roles", "Manage bookings", "View payments"];
const AGENCY_AGENT_ROLE = "Agency/Agent";
const DEFAULT_DEMO_ROLES = [
  { name: "Super Admin", description: "Full control over system settings and user management.", permissions: DEMO_PERMISSIONS, fixed: true },
  { name: "Admin", description: "Manage users and daily agency operations.", permissions: ["Manage users", "Manage bookings", "View payments"], fixed: true },
  { name: AGENCY_AGENT_ROLE, description: "Search flights, create bookings, and find and view existing bookings.", permissions: ["Create bookings", "Manage bookings"], fixed: true },
  { name: "Sales Executive", description: "Manage bookings and view payment activity.", permissions: ["Manage bookings", "View payments"] },
  { name: "Customer Support", description: "Help travelers with their bookings.", permissions: ["Manage bookings"] },
];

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

function demoRoleSettings(storageKey = DEMO_ROLES_KEY) {
  const saved = readPreference(storageKey, []);
  return Array.isArray(saved) ? saved : [];
}

function listDemoRoles(users, storageKey = DEMO_ROLES_KEY) {
  const saved = new Map(demoRoleSettings(storageKey).map(role => [role.name, role]));
  const roles = DEFAULT_DEMO_ROLES.map(role => role.fixed ? role : saved.get(role.name) ?? role);
  const names = new Set(roles.map(role => role.name));
  for (const [name, role] of saved) if (!names.has(name)) { roles.push(role); names.add(name); }
  for (const name of new Set(users.map(user => user.role))) {
    if (name && name !== "Unassigned" && !names.has(name)) roles.push({ name, description: "", permissions: [] });
  }
  return roles;
}
