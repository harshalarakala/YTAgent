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
  return {
    ...config,
    ownerEmail: config.ownerEmail.trim().toLowerCase(),
    editorEmails: activeEmails(config.editors),
    managementPartnerEmails: activeEmails(config.managementPartners),
  };
}

export function activePeople(people: Person[]): Person[] {
  return people.filter((person) => person.active);
}

export function canOversee(role: Role): boolean {
  return role === "owner" || role === "management_partner";
}

function activeEmails(people: Person[]): string[] {
  return people
    .filter((person) => person.active && person.email.trim())
    .map((person) => person.email.trim().toLowerCase());
}
