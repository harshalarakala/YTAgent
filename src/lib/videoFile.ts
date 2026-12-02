import { formatBytes } from "./format";

const TYPES_BY_EXTENSION: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
};

export const MAX_VIDEO_BYTES = 2 * 1024 ** 3;
export const VIDEO_ACCEPT = "video/*,.mp4,.m4v,.mov,.webm";

/** The video MIME type, from the extension when the browser leaves it blank (common for .mov on Windows). */
export function videoContentType(file: File): string | null {
  if (file.type.startsWith("video/")) return file.type;
  if (file.type) return null;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  return TYPES_BY_EXTENSION[extension] ?? null;
}

export function videoFileProblem(file: File): string | null {
  if (!videoContentType(file)) return "Drop a video file (MP4, MOV, M4V, or WebM)";
  if (file.size >= MAX_VIDEO_BYTES) return `That file is ${formatBytes(file.size)}. Final cuts must be under 2 GB.`;
  return null;
}
