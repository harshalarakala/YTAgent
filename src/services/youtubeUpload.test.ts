import { parseYouTubeVideoId } from "./youtubeUpload";

jest.mock("./firebaseConfig", () => ({ functions: {} }));
jest.mock("./dashboardService", () => ({ updateVideoFields: jest.fn() }));

const ID = "dQw4w9WgXcQ";

test.each([
  [`https://www.youtube.com/shorts/${ID}`, ID],
  [`https://youtube.com/shorts/${ID}/`, ID],
  [`https://www.youtube.com/watch?v=${ID}`, ID],
  [`https://www.youtube.com/watch?feature=share&v=${ID}`, ID],
  [`https://youtu.be/${ID}?si=abc123`, ID],
  [`https://youtu.be/${ID}/`, ID],
  [`HTTPS://YOUTU.BE/${ID}`, ID],
  [`https://m.youtube.com/watch?v=${ID}`, ID],
  [`youtube.com/shorts/${ID}`, ID],
  [ID, ID],
  [`https://www.youtube.com/embed/${ID}`, ID],
  [`https://www.youtube-nocookie.com/embed/${ID}`, ID],
  [`https://studio.youtube.com/video/${ID}/edit`, ID],
  [`https://www.youtube.com/live/${ID}`, ID],
  ["https://vimeo.com/123456", null],
  ["https://www.youtube.com/@rpmtrivia", null],
  ["https://studio.youtube.com/channel/UCpy_5Tst1P6vEIe7d80gxYw", null],
  ["", null],
  ["not a link", null],
])("%s", (input, expected) => {
  expect(parseYouTubeVideoId(input)).toBe(expected);
});
