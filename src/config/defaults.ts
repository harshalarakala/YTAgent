import { DashboardConfig, Person, Role } from "../types";

export const OWNER_EMAIL = "harshal.arakala@gmail.com";

const editors: Person[] = [
  { id: "editor-1", name: "Editor 1", email: "", active: true },
  { id: "editor-2", name: "Editor 2", email: "", active: true },
];

const managementPartners: Person[] = [
  { id: "management-partner-1", name: "Management partner", email: "", active: true },
];

export const DEFAULT_CONFIG: DashboardConfig = {
  channel: {
    name: "RPM Trivia",
    channelId: "UCpy_5Tst1P6vEIe7d80gxYw",
    url: "https://www.youtube.com/channel/UCpy_5Tst1P6vEIe7d80gxYw",
  },
  cadence: {
    shortsPerEditorPerDay: 1,
  },
  editors,
  managementPartners,
  ownerEmail: OWNER_EMAIL,
  editorEmails: [],
  managementPartnerEmails: [],
};

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  editor: "Editor",
  management_partner: "Management partner",
  none: "No access",
};

export function withDerivedEmails(config: DashboardConfig): DashboardConfig {
  const editors = normalizeEmails(config.editors);
  const managementPartners = normalizeEmails(config.managementPartners);
  return {
    ...config,
    editors,
    managementPartners,
    ownerEmail: normalizeEmail(config.ownerEmail),
    editorEmails: activeEmails(editors),
    managementPartnerEmails: activeEmails(managementPartners),
  };
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizeEmails(people: Person[]): Person[] {
  return people.map((person) => ({ ...person, email: normalizeEmail(person.email) }));
}

export function activePeople(people: Person[]): Person[] {
  return people.filter((person) => person.active);
}

export function canOversee(role: Role): boolean {
  return role === "owner" || role === "management_partner";
}

function activeEmails(people: Person[]): string[] {
  return people.filter((person) => person.active && person.email).map((person) => person.email);
}
