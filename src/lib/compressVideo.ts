import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";

let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoadPromise: Promise<FFmpeg> | null = null;

async function getFFmpeg(): Promise<FFmpeg> {
  if (ffmpegInstance) return ffmpegInstance;
  if (ffmpegLoadPromise) return ffmpegLoadPromise;

  ffmpegLoadPromise = (async () => {
    const ffmpeg = new FFmpeg();
    const baseURL = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm";
    await ffmpeg.load({
      coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await toBlobURL(
        `${baseURL}/ffmpeg-core.wasm`,
        "application/wasm"
      ),
    });
    ffmpegInstance = ffmpeg;
    return ffmpeg;
  })();

  return ffmpegLoadPromise;
}

export interface CompressVideoOptions {
  maxWidth?: number;
  onProgress?: (percent: number) => void;
}

/**
 * Compresses/converts a browser video File to web-optimized H.264/AAC MP4
 * using FFmpeg.wasm. Falls back to the original file if FFmpeg fails to load.
 */
export async function compressVideoForUpload(
  file: File,
  options: CompressVideoOptions = {}
): Promise<File> {
  if (!file.type.startsWith("video/")) {
    return file;
  }

  const { maxWidth = 1280, onProgress } = options;

  try {
    const ffmpeg = await getFFmpeg();

    const progressHandler = ({ progress }: { progress: number }) => {
      if (onProgress) {
        onProgress(Math.min(100, Math.max(0, Math.round(progress * 100))));
      }
    };

    ffmpeg.on("progress", progressHandler);

    const ext = file.name.split(".").pop()?.toLowerCase() || "mp4";
    const inputName = `input_${Date.now()}.${ext}`;
    const outputName = `output_${Date.now()}.mp4`;

    await ffmpeg.writeFile(inputName, await fetchFile(file));

    await ffmpeg.exec([
      "-i",
      inputName,
      "-vf",
      `scale='min(${maxWidth},iw)':-2`,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "28",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-movflags",
      "+faststart",
      outputName,
    ]);

    const data = await ffmpeg.readFile(outputName);
    ffmpeg.off("progress", progressHandler);

    await ffmpeg.deleteFile(inputName).catch(() => {});
    await ffmpeg.deleteFile(outputName).catch(() => {});

    const uint8 =
      data instanceof Uint8Array ? new Uint8Array(data) : new TextEncoder().encode(data);
    const blob = new Blob([uint8], { type: "video/mp4" });

    // If the original was already an MP4 and smaller, keep the original
    if (file.type === "video/mp4" && blob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, "");
    return new File([blob], `${baseName}.mp4`, {
      type: "video/mp4",
      lastModified: Date.now(),
    });
  } catch (err) {
    console.warn("FFmpeg video compression skipped, using original file:", err);
    return file;
  }
}
