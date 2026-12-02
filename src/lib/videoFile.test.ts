import { MAX_VIDEO_BYTES, videoFileProblem } from "./videoFile";

function file(name: string, type: string, size: number): File {
  const sample = new File([new Uint8Array(16)], name, { type });
  Object.defineProperty(sample, "size", { value: size });
  return sample;
}

test("an editor final cut is a video file, and a link or a picture is rejected", () => {
  expect(videoFileProblem(file("cut.mp4", "video/mp4", 80_000_000))).toBeNull();
  expect(videoFileProblem(file("cut.mov", "", 80_000_000))).toBeNull();
  expect(videoFileProblem(file("cut.webm", "video/webm", 1000))).toBeNull();
  expect(videoFileProblem(file("notes.txt", "text/plain", 100))).toMatch(/video file/i);
  expect(videoFileProblem(file("cover.jpg", "image/jpeg", 100))).toMatch(/video file/i);
  expect(videoFileProblem(file("huge.mp4", "video/mp4", MAX_VIDEO_BYTES))).toMatch(/under 2 GB/);
});
