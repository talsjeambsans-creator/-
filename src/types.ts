export interface KhmerArticle {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  audienceKh: string;
  readingMinutes: number;
  authorOrSource: string;
  imageUrl?: string;
  imageCaption?: string;
  content: string;
  isCustom?: boolean;
  createdAt: string;
}

export interface KiriVoiceStyle {
  id: string;
  kiriId?: number;
  name: string;
  khmerName: string;
  gender: "Female" | "Male";
  khmerGender: string;
  roleKh: string;
  descriptionKh: string;
  sampleKh: string;
  accentGradient: string;
  previewAudioUrl?: string;
  isEnglish?: boolean;
  isDefault?: boolean;
  isCustomClone?: boolean;
  isVoxCpmPreset?: boolean;
  cfgValue?: number;
  sourceUrl: string;
}

export interface KiriVoiceCatalogResponse {
  voices: KiriVoiceStyle[];
  syncedFromUrl: string;
  voxcpmRepoUrl: string;
  lastSyncedAt: string;
  syncMode: "live" | "fallback";
  kiriApiConfigured: boolean;
}

export type FontSizeOption = 18 | 22 | 26 | 32;
export type FontStyleOption = "sans" | "serif";

export interface ReaderPreferences {
  voiceId: string;
  speed: number;
  fontSize: FontSizeOption;
  fontStyle: FontStyleOption;
  darkMode: boolean;
}

export interface StudioAudioExportResult {
  audioId: string;
  voiceId: string;
  speed: number;
  chunkCount: number;
  durationSeconds: number;
  mp3SizeBytes: number;
  wavSizeBytes: number;
  audioBase64: string;
  mimeType: string;
  streamUrl?: string;
  downloadMp3Url: string;
  downloadWavUrl: string;
  cached: boolean;
}

export interface StudioProgressEvent {
  currentChunk: number;
  totalChunks: number;
}

export interface DramaWordTiming {
  word: string;
  startSec: number;
  endSec: number;
}

export interface DramaCastMember {
  id: string;
  nameKh: string;
  gender: "Female" | "Male";
  voiceId: string;
  toneKh?: string;
  reasonKh?: string;
}

export interface DramaDialogueLine {
  id: string;
  speakerId: string;
  speakerNameKh: string;
  voiceId: string;
  chineseText: string;
  khmerText: string;
  startSec: number;
  endSec: number;
  audioBase64?: string;
  audioMimeType?: string;
  audioDurationSec?: number;
  words: DramaWordTiming[];
}

export type SubtitleStylePreset =
  | "gold_pop"
  | "cinema_white"
  | "jade_glow"
  | "imperial_crimson";

export type SubtitleAnimationMode = "pop" | "karaoke" | "reveal";

export type SubtitleBackdropStyle =
  | "dark_glass"
  | "solid_black"
  | "midnight_indigo"
  | "imperial_crimson"
  | "amber_gold";

export interface SubtitleSettings {
  preset: SubtitleStylePreset;
  animation: SubtitleAnimationMode;
  fontSize: number;
  position: "bottom" | "lower_third" | "center";
  showSpeakerName: boolean;
  showChineseSub: boolean;
  fontStyle: FontStyleOption;
  showBackdrop: boolean;
  backdropStyle: SubtitleBackdropStyle;
  maxWordsOnScreen: 4 | 6 | 12;
}

export interface DramaSampleScene {
  id: string;
  titleKh: string;
  titleZh: string;
  genreKh: string;
  durationSec: number;
  backdropUrl: string;
  cast: DramaCastMember[];
  lines: DramaDialogueLine[];
}

export interface DramaVideoExportResult {
  exportId: string;
  fileSizeBytes: number;
  durationSeconds: number;
  width?: number;
  height?: number;
  downloadMp4Url: string;
  downloadAssUrl: string;
  downloadSrtUrl: string;
  downloadAudioUrl: string;
}

export type VocalRemovalMode = "off" | "balanced" | "strict";

export type VideoCanvasMode = "auto" | "16:9" | "9:16" | "1:1" | "4:5" | "4:3";


