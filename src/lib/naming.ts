/** Eastern publish times. 9:35 AM and 9:46 PM, including daylight time. */
export const SLOT_ZONE = "America/New_York";
export const SCHEDULE_LEAD_MS = 15 * 60 * 1000;

export const POST_SLOTS = [
  { hour: 9, minute: 35 },
  { hour: 21, minute: 46 },
] as const;

/** The only RPM Trivia description written as prose. Recent shorts leave the description empty. */
export const STYLE_DESCRIPTION =
  "These are some of the wildest custom options ever offered by elite car brands. From solid gold accents to buying a whole extra matching sports car right from the factory, these upgrades cost a fortune without adding any actual performance.";

interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

export interface PublishSlot {
  publishAt: string;
  key: string;
}

export function zonedParts(date: Date, timeZone = SLOT_ZONE): ZonedParts {
  const map: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date)) {
    if (part.type !== "literal") map[part.type] = part.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
  };
}

/** A clock time in Eastern, as a UTC instant. */
export function zonedInstant(parts: ZonedParts, timeZone = SLOT_ZONE): Date {
  const desired = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0);
  let utc = desired;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const shown = zonedParts(new Date(utc), timeZone);
    const shownUtc = Date.UTC(shown.year, shown.month - 1, shown.day, shown.hour, shown.minute, 0);
    const delta = shownUtc - desired;
    if (delta === 0) break;
    utc -= delta;
  }
  return new Date(utc);
}

export function slotKey(date: Date): string {
  const parts = zonedParts(date);
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`;
}

export function slotOnDay(now: Date, hour: number, minute: number): PublishSlot {
  const today = zonedParts(now);
  const instant = zonedInstant({ ...today, hour, minute });
  return { publishAt: instant.toISOString(), key: slotKey(instant) };
}

/** Upcoming 9:35 AM and 9:46 PM ET slots that are at least 15 minutes away. */
export function upcomingSlots(now: Date, days = 14): PublishSlot[] {
  const start = zonedParts(now);
  const slots: PublishSlot[] = [];
  for (let offset = 0; offset < days; offset += 1) {
    const day = new Date(Date.UTC(start.year, start.month - 1, start.day + offset));
    for (const slot of POST_SLOTS) {
      const instant = zonedInstant({
        year: day.getUTCFullYear(),
        month: day.getUTCMonth() + 1,
        day: day.getUTCDate(),
        hour: slot.hour,
        minute: slot.minute,
      });
      if (instant.getTime() < now.getTime() + SCHEDULE_LEAD_MS) continue;
      slots.push({ publishAt: instant.toISOString(), key: slotKey(instant) });
    }
  }
  return slots;
}

export function nextOpenSlot(now: Date, taken: Iterable<string>): PublishSlot | null {
  const used = new Set(taken);
  return upcomingSlots(now).find((slot) => !used.has(slot.key)) ?? null;
}

export function parseCopy(raw: string): { title: string; description: string } | null {
  const text = raw.trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let value: unknown;
  try {
    value = JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!value || typeof value !== "object") return null;
  const record = value as { title?: unknown; description?: unknown };
  const title = cleanTitle(record.title);
  const description = cleanDescription(record.description);
  if (!title || !description || /your queries/i.test(description)) return null;
  return { title, description };
}

export function cleanTitle(value: unknown): string {
  return String(value ?? "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

export function cleanDescription(value: unknown): string {
  return String(value ?? "")
    .replace(/[<>]/g, "")
    .trim()
    .slice(0, 5000);
}
