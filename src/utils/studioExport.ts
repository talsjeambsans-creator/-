import { StudioAudioExportResult, StudioProgressEvent } from "../types";

export function base64ToBlobUrl(base64: string, mimeType: string): string {
  const byteCharacters = atob(base64);
  const byteNumbers = new Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNumbers);
  const blob = new Blob([byteArray], { type: mimeType });
  return URL.createObjectURL(blob);
}

export function formatAudioDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const whole = Math.round(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function estimateSmartChunkCount(text: string, maxChars = 250): number {
  const cleaned = text.replace(/\r\n/g, "\n").replace(/[ \t]+/g, " ").trim();
  if (!cleaned) return 0;
  const segments = cleaned
    .split(/(?<=[។៕?!])|(?<=\.)\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  let count = 0;
  let currentLen = 0;
  for (const seg of segments) {
    if (seg.length > maxChars) {
      if (currentLen > 0) {
        count += 1;
        currentLen = 0;
      }
      count += Math.ceil(seg.length / maxChars);
    } else if (currentLen > 0 && currentLen + 1 + seg.length > maxChars) {
      count += 1;
      currentLen = seg.length;
    } else {
      currentLen = currentLen > 0 ? currentLen + 1 + seg.length : seg.length;
    }
  }
  if (currentLen > 0) count += 1;
  return Math.max(1, count);
}

export async function generateStudioAudioWithProgress(options: {
  text: string;
  voiceId: string;
  speed: number;
  previewFormat?: "mp3" | "wav";
  onProgress?: (event: StudioProgressEvent) => void;
  signal?: AbortSignal;
}): Promise<StudioAudioExportResult> {
  const response = await fetch("/api/tts/studio?stream=1", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: options.text,
      voiceId: options.voiceId,
      speed: options.speed,
      previewFormat: options.previewFormat ?? "mp3",
    }),
    signal: options.signal,
  });

  const contentType = response.headers.get("content-type") || "";
  if (!response.ok && !contentType.includes("text/event-stream")) {
    const errData = await response.json().catch(() => null);
    throw new Error(errData?.error || "មិនអាចបង្កើតឯកសារសំឡេងបានទេ។");
  }

  if (!contentType.includes("text/event-stream") || !response.body) {
    const data = (await response.json()) as StudioAudioExportResult;
    return data;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalResult: StudioAudioExportResult | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundaryIdx = buffer.indexOf("\n\n");
    while (boundaryIdx !== -1) {
      const rawBlock = buffer.slice(0, boundaryIdx);
      buffer = buffer.slice(boundaryIdx + 2);
      boundaryIdx = buffer.indexOf("\n\n");

      let eventName = "message";
      let dataLine = "";
      for (const line of rawBlock.split("\n")) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith("data:")) {
          dataLine += line.slice(5).trim();
        }
      }

      if (!dataLine) continue;
      const parsed = JSON.parse(dataLine);

      if (eventName === "progress" && options.onProgress) {
        options.onProgress(parsed as StudioProgressEvent);
      } else if (eventName === "error") {
        throw new Error(parsed?.error || "មិនអាចបង្កើតឯកសារសំឡេងបានទេ។");
      } else if (eventName === "complete") {
        finalResult = parsed as StudioAudioExportResult;
      }
    }
  }

  if (!finalResult) {
    throw new Error("មិនទទួលបានឯកសារសំឡេងពីម៉ាស៊ីនមេទេ។");
  }
  return finalResult;
}

export async function triggerAudioFileDownload(
  downloadUrl: string,
  filenameBase: string,
  format: "mp3" | "wav"
): Promise<void> {
  const safeBase =
    filenameBase
      .replace(/[\r\n"\\/:*?<>|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80) || "reaksmey-khmer-audio";
  const urlWithTitle = `${downloadUrl}${downloadUrl.includes("?") ? "&" : "?"}name=${encodeURIComponent(safeBase)}`;

  const resp = await fetch(urlWithTitle);
  if (!resp.ok) {
    throw new Error("មិនអាចទាញយកឯកសារសំឡេងបានទេ។");
  }
  const blob = await resp.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = `${safeBase}.${format}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
}
