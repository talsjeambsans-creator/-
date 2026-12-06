import {
  DramaDialogueLine,
  DramaVideoExportResult,
  DramaWordTiming,
  StudioProgressEvent,
  SubtitleSettings,
  VideoCanvasMode,
  VocalRemovalMode,
} from "../types";

export interface UploadedDramaVideoInfo {
  videoId: string;
  videoUrl: string;
  durationSeconds: number;
  width: number;
  height: number;
  hasAudio: boolean;
}

export interface TranslatedDramaLineDto {
  speakerId: string;
  speakerNameKh: string;
  speakerGender: "Female" | "Male";
  speakerToneKh?: string;
  recommendedVoiceId?: string;
  chineseText: string;
  khmerText: string;
  startSec: number;
  endSec: number;
}

export interface CastPreferenceDto {
  id: string;
  nameKh: string;
  gender: "Female" | "Male";
  voiceId: string;
}

export interface AnalyzedCastMemberDto {
  speakerId: string;
  speakerNameKh: string;
  gender: "Female" | "Male";
  toneKh: string;
  recommendedVoiceId: string;
  reasonKh: string;
}

export async function uploadDramaVideo(file: File): Promise<UploadedDramaVideoInfo> {
  const resp = await fetch("/api/drama/upload", {
    method: "POST",
    headers: {
      "Content-Type": file.type || "application/octet-stream",
      "X-Filename": encodeURIComponent(file.name || "drama.mp4"),
    },
    body: file,
  });

  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new Error(data?.error || "មិនអាចផ្ទុកឯកសារវីដេអូបានទេ។");
  }
  return data as UploadedDramaVideoInfo;
}

export async function translateDramaWithGemini(params: {
  videoId?: string;
  chineseScript?: string;
  castPreferences?: CastPreferenceDto[];
  femaleDefaultVoiceId?: string;
  maleDefaultVoiceId?: string;
}): Promise<TranslatedDramaLineDto[]> {
  const resp = await fetch("/api/drama/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new Error(data?.error || "មិនអាចបកប្រែរឿងភាគចិនបានទេ។");
  }
  return Array.isArray(data?.lines) ? (data.lines as TranslatedDramaLineDto[]) : [];
}

export async function analyzeDramaCastVoices(params: {
  lines: Array<{
    id: string;
    speakerId: string;
    speakerNameKh: string;
    chineseText?: string;
    khmerText: string;
  }>;
  cast?: CastPreferenceDto[];
  femaleDefaultVoiceId?: string;
  maleDefaultVoiceId?: string;
}): Promise<AnalyzedCastMemberDto[]> {
  const resp = await fetch("/api/drama/analyze-cast-voices", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new Error(
      data?.error || "មិនអាចវិភាគតួអង្គ និងជ្រើសរើសសំឡេងបានទេ។"
    );
  }
  return Array.isArray(data?.characters)
    ? (data.characters as AnalyzedCastMemberDto[])
    : [];
}

export async function synthesizeDramaLine(params: {
  text: string;
  voiceId: string;
  speed: number;
  startSec: number;
}): Promise<{
  voiceId: string;
  audioBase64: string;
  mimeType: string;
  durationSeconds: number;
  words: DramaWordTiming[];
}> {
  const resp = await fetch("/api/drama/synthesize-line", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new Error(data?.error || "មិនអាចបង្កើតសំឡេងខ្មែរសម្រាប់ប្រយោគនេះបានទេ។");
  }
  return data;
}

export interface BatchSynthLineResult {
  id: string;
  audioBase64: string;
  mimeType: string;
  durationSeconds: number;
  words: DramaWordTiming[];
}

export async function synthesizeAllDramaLines(params: {
  lines: Array<{ id: string; khmerText: string; voiceId: string; startSec: number }>;
  speed: number;
  onProgress?: (ev: StudioProgressEvent) => void;
}): Promise<BatchSynthLineResult[]> {
  const resp = await fetch("/api/drama/synthesize-all?stream=1", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      lines: params.lines,
      speed: params.speed,
    }),
  });

  const contentType = resp.headers.get("content-type") || "";
  if (!resp.ok && !contentType.includes("text/event-stream")) {
    const err = await resp.json().catch(() => null);
    throw new Error(err?.error || "មិនអាចបង្កើតសំឡេងខ្មែរទាំងអស់បានទេ។");
  }

  if (!contentType.includes("text/event-stream") || !resp.body) {
    const data = await resp.json();
    return (data?.lines || []) as BatchSynthLineResult[];
  }

  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalLines: BatchSynthLineResult[] | null = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundary = buffer.indexOf("\n\n");
    while (boundary !== -1) {
      const rawBlock = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      boundary = buffer.indexOf("\n\n");

      let eventName = "message";
      let dataLine = "";
      for (const line of rawBlock.split("\n")) {
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLine += line.slice(5).trim();
      }
      if (!dataLine) continue;
      const parsed = JSON.parse(dataLine);
      if (eventName === "progress" && params.onProgress) {
        params.onProgress(parsed as StudioProgressEvent);
      } else if (eventName === "error") {
        throw new Error(parsed?.error || "មានបញ្ហាក្នុងការបង្កើតសំឡេងខ្មែរ។");
      } else if (eventName === "complete") {
        finalLines = (parsed?.lines || []) as BatchSynthLineResult[];
      }
    }
  }

  if (!finalLines) {
    throw new Error("មិនទទួលបានលទ្ធផលសំឡេងពីម៉ាស៊ីនមេទេ។");
  }
  return finalLines;
}

export interface CleanDramaBgmResult {
  bgmId: string;
  bgmUrl: string;
  mode: VocalRemovalMode;
  hasAudio: boolean;
  isStereoMusic: boolean;
  isSilentAudio?: boolean;
  durationSeconds: number;
}

export async function extractCleanDramaBgm(params: {
  videoId?: string;
  sampleSceneId?: string;
  mode: Exclude<VocalRemovalMode, "off">;
  lines?: Array<{ startSec: number; endSec: number }>;
}): Promise<CleanDramaBgmResult> {
  const resp = await fetch("/api/drama/clean-bgm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new Error(
      data?.error || "មិនអាចបំបែកសាច់ភ្លេងចេញពីសំឡេងនិយាយដើមបានទេ។"
    );
  }
  return data as CleanDramaBgmResult;
}

export async function exportDubbedDramaVideo(params: {
  videoId?: string;
  sampleSceneId?: string;
  lines: DramaDialogueLine[];
  originalAudioVolume: number;
  vocalRemovalMode?: VocalRemovalMode;
  canvasMode?: VideoCanvasMode;
  subtitleSettings: SubtitleSettings;
  speed: number;
}): Promise<DramaVideoExportResult> {
  const resp = await fetch("/api/drama/export-video", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    throw new Error(data?.error || "មិនអាចនាំចេញវីដេអូ MP4 បានទេ។");
  }
  return data as DramaVideoExportResult;
}

export function triggerTextFileDownload(content: string, filename: string) {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export async function triggerDramaExportDownload(
  url: string,
  title: string,
  ext: "mp4" | "ass" | "srt" | "mp3"
): Promise<void> {
  const safeTitle =
    title
      .replace(/[\r\n"\\/:*?<>|]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80) || "khmer-dubbed-drama";
  const fullUrl = `${url}${url.includes("?") ? "&" : "?"}name=${encodeURIComponent(safeTitle)}`;
  const resp = await fetch(fullUrl);
  if (!resp.ok) {
    throw new Error("មិនអាចទាញយកឯកសារបានទេ។");
  }
  const blob = await resp.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = `${safeTitle}.${ext}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 15000);
}
