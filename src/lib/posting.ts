/** YouTube rejects a scheduled publish that is under 15 minutes away. */
export const SCHEDULE_LEAD_MS = 15 * 60 * 1000;

export function scheduleTooSoon(publishAt: string, now = Date.now()): boolean {
  const time = Date.parse(publishAt);
  return Number.isNaN(time) || time < now + SCHEDULE_LEAD_MS;
}
