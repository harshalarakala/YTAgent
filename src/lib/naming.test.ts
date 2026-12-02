import { nextOpenSlot, parseCopy, slotKey, slotOnDay } from "./naming";

test("the next open time is 9:35 AM or 9:46 PM Eastern, at least 15 minutes away", () => {
  const afternoon = new Date("2026-12-02T21:00:00.000Z");
  const next = nextOpenSlot(afternoon, []);
  expect(next?.key).toBe("2026-12-02T21:46");
  expect(next?.publishAt).toBe("2026-12-03T02:46:00.000Z");

  const taken = nextOpenSlot(afternoon, ["2026-12-02T21:46"]);
  expect(taken?.key).toBe("2026-12-03T09:35");
  expect(taken?.publishAt).toBe("2026-12-03T14:35:00.000Z");

  const almostNight = new Date("2026-12-03T02:40:00.000Z");
  expect(nextOpenSlot(almostNight, [])?.key).toBe("2026-12-03T09:35");
});

test("a summer slot uses Eastern daylight time", () => {
  const slot = slotOnDay(new Date("2026-07-15T12:00:00.000Z"), 9, 35);
  expect(slot.key).toBe("2026-07-15T09:35");
  expect(slot.publishAt).toBe("2026-07-15T13:35:00.000Z");
  expect(slotKey(new Date(slot.publishAt))).toBe(slot.key);
});

test("a model reply becomes a title and a two-part description", () => {
  const copy = parseCopy('Sure\n```json\n{"title":"He DROVE a TANK to WORK!","description":"A man commuted in a surplus tank. The city had to let him through."}\n```');
  expect(copy).toEqual({
    title: "He DROVE a TANK to WORK!",
    description: "A man commuted in a surplus tank. The city had to let him through.",
  });
  expect(parseCopy('{"title":"Hi","description":"Your Queries:- tank"}')).toBeNull();
  expect(parseCopy("not json")).toBeNull();
});
