import { Channel, invoke } from "@tauri-apps/api/core";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { revealItemInDir } from "@tauri-apps/plugin-opener";

export type FileStat = { size: number; mtimeMs: number };
export type WrittenFile = { path: string; size: number };

export type ImageEntry = {
  path: string;
  name: string;
  size: number;
  supported: boolean;
  width: number;
  height: number;
};
export type ImageFormat = "jpg" | "png" | "webp";

export type ImageJob = {
  jobId: string;
  files: string[];
  format: ImageFormat;
  quality: number;
  maxEdge: number;
  outputDir: string | null;
  suffix: string;
};

export type ImageProgress = {
  done: number;
  total: number;
  current: string;
  originalBytes: number;
  outputBytes: number;
  failed: number;
};

export type FileError = { file: string; message: string };
export type OutputFile = {
  source: string;
  output: string;
  before: number;
  after: number;
  beforeWidth: number;
  beforeHeight: number;
  afterWidth: number;
  afterHeight: number;
};

export type JobSummary = {
  total: number;
  succeeded: number;
  failed: number;
  originalBytes: number;
  outputBytes: number;
  durationMs: number;
  cancelled: boolean;
  outputs: OutputFile[];
  errors: FileError[];
};

export type AppCapabilities = { webpOutput: boolean };

export async function statFile(path: string): Promise<FileStat> {
  return invoke<FileStat>("stat_file", { path });
}

/** Đọc toàn bộ file thành bytes thô qua Raw IPC (ArrayBuffer). */
export async function readFile(path: string): Promise<Uint8Array> {
  const buf = await invoke<ArrayBuffer>("read_file", { path });
  return new Uint8Array(buf);
}

/**
 * Ghi file mà không bao giờ ghi đè (Rust tự thêm ` (2)`, ` (3)` nếu trùng tên).
 * Bytes đi qua Raw IPC, đường dẫn đi qua header `x-path` (encodeURIComponent).
 */
export async function writeFile(path: string, bytes: Uint8Array): Promise<WrittenFile> {
  const exact =
    bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength ? bytes : bytes.slice();
  return invoke<WrittenFile>("write_file", exact, {
    headers: { "x-path": encodeURIComponent(path) },
  });
}

export async function scanImages(path: string, recursive = true): Promise<ImageEntry[]> {
  return invoke<ImageEntry[]>("scan_images", { path, recursive });
}

export async function processImages(
  job: ImageJob,
  onProgress: (p: ImageProgress) => void,
): Promise<JobSummary> {
  const channel = new Channel<ImageProgress>();
  channel.onmessage = onProgress;
  return invoke<JobSummary>("process_images", { job, onProgress: channel });
}

export async function cancelJob(jobId: string): Promise<boolean> {
  return invoke<boolean>("cancel_job", { jobId });
}

export async function appCapabilities(): Promise<AppCapabilities> {
  return invoke<AppCapabilities>("app_capabilities");
}

export async function revealInDir(path: string): Promise<void> {
  await revealItemInDir(path);
}

type DialogFilter = { name: string; extensions: string[] };

export async function pickFiles(opts: {
  title?: string;
  filters?: DialogFilter[];
  multiple?: boolean;
}): Promise<string[]> {
  const res = (await openDialog({
    title: opts.title,
    multiple: opts.multiple ?? false,
    directory: false,
    filters: opts.filters,
  })) as string | string[] | null;
  if (!res) return [];
  return Array.isArray(res) ? res : [res];
}

export async function pickFolder(title?: string): Promise<string | null> {
  const res = (await openDialog({ title, directory: true, multiple: false })) as string | string[] | null;
  if (!res) return null;
  return Array.isArray(res) ? (res[0] ?? null) : res;
}

export async function pickSavePath(opts: {
  title?: string;
  defaultPath?: string;
  filters?: DialogFilter[];
}): Promise<string | null> {
  return (await saveDialog({
    title: opts.title,
    defaultPath: opts.defaultPath,
    filters: opts.filters,
  })) as string | null;
}
