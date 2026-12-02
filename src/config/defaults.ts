import { DashboardConfig, Person } from "../types";

export const OWNER_EMAIL = "harshal.arakala@gmail.com";

const editors: Person[] = [
  { id: "editor-1", name: "Editor 1", email: "", active: true },
  { id: "editor-2", name: "Editor 2", email: "", active: true },
];

const partners: Person[] = [
  { id: "partner-1", name: "Partner 1", email: "", active: true },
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
  partners,
  ownerEmail: OWNER_EMAIL,
  editorEmails: [],
  partnerEmails: [],
};

export function withDerivedEmails(config: DashboardConfig): DashboardConfig {
  const editorEmails = config.editors
    .filter((person) => person.active && person.email.trim())
    .map((person) => person.email.trim().toLowerCase());
  const partnerEmails = config.partners
    .filter((person) => person.active && person.email.trim())
    .map((person) => person.email.trim().toLowerCase());

  return {
    ...config,
    ownerEmail: config.ownerEmail.trim().toLowerCase(),
    editorEmails,
    partnerEmails,
  };
}

export function activePeople(people: Person[]): Person[] {
  return people.filter((person) => person.active);
}
