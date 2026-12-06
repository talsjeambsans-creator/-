import {
  AlertCircle,
  ArrowLeft,
  Download,
  Heart,
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Volume2,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  FontSizeOption,
  FontStyleOption,
  KhmerArticle,
  KiriVoiceStyle,
  StudioAudioExportResult,
  StudioProgressEvent,
} from "../types";
import {
  formatAudioDuration,
  formatFileSize,
  generateStudioAudioWithProgress,
  triggerAudioFileDownload,
} from "../utils/studioExport";
import { SpeedAndComfortControls } from "./SpeedAndComfortControls";

interface ArticleReaderViewProps {
  article: KhmerArticle;
  sentences: string[];
  isFavorite: boolean;
  voices: KiriVoiceStyle[];
  selectedVoiceId: string;
  speed: number;
  fontSize: FontSizeOption;
  fontStyle: FontStyleOption;
  darkMode: boolean;
  isPlaying: boolean;
  isLoading: boolean;
  isBrowserSpeechActive?: boolean;
  currentSentenceIndex: number;
  error: string | null;
  onBack: () => void;
  onToggleFavorite: (articleId: string) => void;
  onDeleteCustom?: (articleId: string) => void;
  onSelectVoice: (voiceId: string) => void;
  onChangeSpeed: (speed: number) => void;
  onChangeFontSize: (size: FontSizeOption) => void;
  onChangeFontStyle: (style: FontStyleOption) => void;
  onToggleDarkMode: () => void;
  onTogglePlayPause: () => void;
  onPlaySentence: (index: number) => void;
  onPlayBrowserSpeech?: (index: number) => void;
  onPrevSentence: () => void;
  onNextSentence: () => void;
  onStop: () => void;
  onOpenVoiceCatalog: () => void;
}

export function ArticleReaderView({
  article,
  sentences,
  isFavorite,
  voices,
  selectedVoiceId,
  speed,
  fontSize,
  fontStyle,
  darkMode,
  isPlaying,
  isLoading,
  isBrowserSpeechActive = false,
  currentSentenceIndex,
  error,
  onBack,
  onToggleFavorite,
  onDeleteCustom,
  onSelectVoice,
  onChangeSpeed,
  onChangeFontSize,
  onChangeFontStyle,
  onToggleDarkMode,
  onTogglePlayPause,
  onPlaySentence,
  onPlayBrowserSpeech,
  onPrevSentence,
  onNextSentence,
  onStop,
  onOpenVoiceCatalog,
}: ArticleReaderViewProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [exportState, setExportState] = useState<{
    key: string;
    result: StudioAudioExportResult;
  } | null>(null);
  const [exportProgress, setExportProgress] = useState<StudioProgressEvent | null>(null);
  const [exportingFormat, setExportingFormat] = useState<"mp3" | "wav" | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  const activeVoice =
    voices.find((v) => v.id === selectedVoiceId) || voices[0];
  const currentExportKey = `${article.id}::${selectedVoiceId}::${speed.toFixed(2)}`;
  const readyExport = exportState?.key === currentExportKey ? exportState.result : null;

  useEffect(() => {
    setExportError(null);
  }, [currentExportKey]);

  const handleExportArticle = async (format: "mp3" | "wav") => {
    setExportError(null);
    setExportingFormat(format);
    try {
      let result = readyExport;
      if (!result) {
        result = await generateStudioAudioWithProgress({
          text: article.content,
          voiceId: selectedVoiceId,
          speed,
          previewFormat: format,
          onProgress: (ev) => setExportProgress(ev),
        });
        setExportState({ key: currentExportKey, result });
      }
      const downloadUrl =
        format === "wav" ? result.downloadWavUrl : result.downloadMp3Url;
      await triggerAudioFileDownload(downloadUrl, article.title, format);
    } catch (err: unknown) {
      setExportError(
        err instanceof Error
          ? err.message
          : "មិនអាចបង្កើតឯកសារសំឡេង MP3 / WAV បានទេ។"
      );
    } finally {
      setExportingFormat(null);
      setExportProgress(null);
    }
  };

  const progressPercent =
    sentences.length > 0
      ? Math.round(((currentSentenceIndex + (isPlaying ? 1 : 0)) / sentences.length) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Top Action Bar inside Reader */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DFD3] pb-4 dark:border-[#2C2924]">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg px-2 py-1.5 text-sm font-medium text-[#57534E] transition-colors hover:bg-[#F2EDE4] hover:text-[#1C1917] focus-visible:outline-2 focus-visible:outline-[#1E3A8A] dark:text-[#A8A29E] dark:hover:bg-[#2A2621] dark:hover:text-[#F5F2EB]"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>ត្រឡប់ទៅបណ្ណាល័យ</span>
        </button>

        <div className="flex items-center gap-2.5">
          {article.isCustom && onDeleteCustom && (
            <button
              type="button"
              onClick={() => onDeleteCustom(article.id)}
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E5DFD3] px-3.5 py-2 text-xs font-medium text-[#B91C1C] transition-colors hover:bg-[#FEE2E2] dark:border-[#2C2924] dark:text-[#FCA5A5] dark:hover:bg-[#450A0A]"
            >
              <Trash2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>លុបអត្ថបទ</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleFavorite(article.id)}
            className={`inline-flex min-h-[42px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#B45309] ${
              isFavorite
                ? "border-[#D97706] bg-[#FEF3C7] text-[#92400E] dark:border-[#B45309] dark:bg-[#451A03] dark:text-[#FDE68A]"
                : "border-[#E5DFD3] bg-white text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#F5F2EB] dark:hover:bg-[#2A2621]"
            }`}
          >
            <Heart
              className={`h-4 w-4 shrink-0 ${isFavorite ? "fill-current" : ""}`}
              aria-hidden="true"
            />
            <span>
              {isFavorite ? "បានរក្សាទុកក្នុងចូលចិត្ត" : "រក្សាទុកអត្ថបទចូលចិត្ត"}
            </span>
          </button>
        </div>
      </div>

      {/* Main Two-Column Reader Stage */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Left: Primary Editorial Reading Column */}
        <article className="space-y-6 lg:col-span-8">
          <header className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#78716C] dark:text-[#A8A29E]">
              <span className="font-semibold text-[#1E3A8A] dark:text-[#60A5FA]">
                {article.category}
              </span>
              <span aria-hidden="true">·</span>
              <span>{article.audienceKh}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{article.readingMinutes} នាទី</span>
              <span aria-hidden="true">·</span>
              <span>ប្រភព៖ {article.authorOrSource}</span>
            </div>

            <h1 className="font-khmer-serif text-2xl font-bold leading-snug text-[#1C1917] sm:text-4xl dark:text-[#F5F2EB]" style={{ textWrap: "balance" }}>
              {article.title}
            </h1>

            <p className="text-base leading-relaxed text-[#57534E] sm:text-lg dark:text-[#A8A29E]">
              {article.subtitle}
            </p>
          </header>

          {/* Compact Primary Audio Player Bar right above text for effortless access */}
          <div className="rounded-xl border border-[#E5DFD3] bg-[#F2EDE4]/70 p-4 space-y-3 dark:border-[#2C2924] dark:bg-[#1E1C19]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={onTogglePlayPause}
                  className="inline-flex min-h-[46px] cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
                >
                  {isLoading ? (
                    <Loader2 className="h-5 w-5 animate-spin shrink-0" aria-hidden="true" />
                  ) : isPlaying ? (
                    <Pause className="h-5 w-5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Play className="h-5 w-5 fill-current shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {isLoading
                      ? "កំពុងរៀបចំសំឡេង..."
                      : isPlaying
                        ? "ផ្អាកការអាន"
                        : "ស្តាប់សំឡេងអាន"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onPrevSentence}
                  disabled={currentSentenceIndex <= 0}
                  aria-label="ប្រយោគមុន"
                  className="inline-flex min-h-[46px] min-w-[46px] cursor-pointer items-center justify-center rounded-lg border border-[#E5DFD3] bg-white text-[#1C1917] transition-colors hover:bg-[#FBF9F5] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#2C2924] dark:bg-[#2A2621] dark:text-[#F5F2EB]"
                >
                  <SkipBack className="h-4 w-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onNextSentence}
                  disabled={currentSentenceIndex >= sentences.length - 1}
                  aria-label="ប្រយោគបន្ទាប់"
                  className="inline-flex min-h-[46px] min-w-[46px] cursor-pointer items-center justify-center rounded-lg border border-[#E5DFD3] bg-white text-[#1C1917] transition-colors hover:bg-[#FBF9F5] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#2C2924] dark:bg-[#2A2621] dark:text-[#F5F2EB]"
                >
                  <SkipForward className="h-4 w-4" aria-hidden="true" />
                </button>

                {(isPlaying || isLoading || currentSentenceIndex > 0) && (
                  <button
                    type="button"
                    onClick={onStop}
                    aria-label="បញ្ឈប់ការអាន"
                    className="inline-flex min-h-[46px] min-w-[46px] cursor-pointer items-center justify-center rounded-lg border border-[#E5DFD3] bg-white text-[#57534E] transition-colors hover:bg-[#FBF9F5] hover:text-[#1C1917] dark:border-[#2C2924] dark:bg-[#2A2621] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB]"
                  >
                    <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Active KiriTTS voice quick switcher */}
              <div className="flex items-center gap-2">
                <Volume2
                  className="h-4 w-4 shrink-0 text-[#57534E] dark:text-[#A8A29E]"
                  aria-hidden="true"
                />
                <label htmlFor="reader-voice-select" className="sr-only">
                  ជ្រើសរើសស្ទីលសំឡេង KiriTTS
                </label>
                <select
                  id="reader-voice-select"
                  value={selectedVoiceId}
                  onChange={(e) => onSelectVoice(e.target.value)}
                  className="min-h-[42px] cursor-pointer rounded-lg border border-[#E5DFD3] bg-white px-3 py-1.5 text-sm font-medium text-[#1C1917] focus-visible:outline-2 focus-visible:outline-[#1E3A8A] dark:border-[#2C2924] dark:bg-[#2A2621] dark:text-[#F5F2EB]"
                >
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.khmerName} ({v.name}) · {v.khmerGender}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Thin progress bar + unboxed status readout */}
            <div className="space-y-1.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5DFD3] dark:bg-[#2C2924]">
                <div
                  className="h-full bg-[#1E3A8A] transition-all duration-200 dark:bg-[#60A5FA]"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E] dark:text-[#A8A29E]">
                <span>
                  ប្រយោគទី{" "}
                  <span className="font-mono-tabular font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                    {sentences.length > 0 ? currentSentenceIndex + 1 : 0} / {sentences.length}
                  </span>
                  {isBrowserSpeechActive ? (
                    <span> · សំឡេងក្នុងឧបករណ៍</span>
                  ) : (
                    activeVoice && (
                      <>
                        {" "}
                        · សំឡេង៖{" "}
                        <button
                          type="button"
                          onClick={onOpenVoiceCatalog}
                          className="cursor-pointer underline decoration-dotted underline-offset-4 hover:text-[#1E3A8A] dark:hover:text-[#60A5FA]"
                        >
                          {activeVoice.khmerName} (KiriTTS)
                        </button>
                      </>
                    )
                  )}
                </span>

                <span className="font-mono-tabular">
                  ល្បឿន {speed.toFixed(2)}×
                </span>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] p-3.5 text-sm text-[#991B1B] dark:border-[#7F1D1D] dark:bg-[#450A0A]/60 dark:text-[#FCA5A5]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="flex-1 space-y-2">
                  <p className="leading-relaxed">{error}</p>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => onPlaySentence(currentSentenceIndex)}
                      className="cursor-pointer text-xs font-semibold underline underline-offset-4"
                    >
                      ព្យាយាមម្តងទៀត
                    </button>
                    {onPlayBrowserSpeech &&
                      typeof window !== "undefined" &&
                      "speechSynthesis" in window && (
                        <button
                          type="button"
                          onClick={() => onPlayBrowserSpeech(currentSentenceIndex)}
                          className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-md bg-[#991B1B] px-3 py-1 text-xs font-semibold text-white hover:bg-[#7F1D1D] dark:bg-[#FCA5A5] dark:text-[#450A0A] dark:hover:bg-[#FECACA]"
                        >
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>ស្តាប់តាមសំឡេងឧបករណ៍</span>
                        </button>
                      )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {article.imageUrl && !imgFailed && (
            <figure className="overflow-hidden rounded-xl border border-[#E5DFD3] bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#2A2621]">
              <img
                src={article.imageUrl}
                alt={article.title}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="max-h-[380px] w-full object-cover"
              />
              {article.imageCaption && (
                <figcaption className="border-t border-[#E5DFD3] bg-white px-4 py-2.5 text-xs text-[#57534E] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#A8A29E]">
                  {article.imageCaption}
                </figcaption>
              )}
            </figure>
          )}

          {/* Reading Prose Canvas with Tap-to-Listen Sentence Highlighting */}
          <div className="rounded-xl border border-[#E5DFD3] bg-white p-6 sm:p-8 dark:border-[#2C2924] dark:bg-[#1E1C19]">
            <p className="mb-4 text-xs text-[#78716C] dark:text-[#A8A29E]">
              គន្លឹះ៖ ចុចលើប្រយោគណាមួយខាងក្រោម ដើម្បីចាប់ផ្តើមស្តាប់សំឡេងអានពីត្រង់ចំណុចនោះភ្លាមៗ។
            </p>

            <div
              className={`max-w-[70ch] space-y-2 leading-[1.9] ${
                fontStyle === "serif" ? "font-khmer-serif" : "font-khmer-sans"
              }`}
              style={{ fontSize: `${fontSize}px` }}
            >
              {sentences.map((sentence, idx) => {
                const isCurrent = idx === currentSentenceIndex;
                const isActiveSpoken = isCurrent && (isPlaying || isLoading);

                return (
                  <button
                    key={`${idx}-${sentence.slice(0, 12)}`}
                    type="button"
                    onClick={() => onPlaySentence(idx)}
                    className={`block w-full cursor-pointer rounded-lg px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#1E3A8A] ${
                      isActiveSpoken
                        ? "bg-[#FEF3C7] text-[#1C1917] dark:bg-[#3A2E1A] dark:text-[#FEF3C7]"
                        : isCurrent
                          ? "bg-[#F2EDE4]/80 text-[#1C1917] dark:bg-[#2A2621] dark:text-[#F5F2EB]"
                          : "text-[#1C1917] hover:bg-[#FBF9F5] dark:text-[#E7E5E4] dark:hover:bg-[#25221E]"
                    }`}
                  >
                    {sentence}
                  </button>
                );
              })}
            </div>
          </div>
        </article>

        {/* Right: Speed & Reading Comfort Deck */}
        <aside
          aria-label="ការកំណត់ល្បឿន និងភាពងាយស្រួលក្នុងការអាន"
          className="space-y-4 lg:sticky lg:top-20 lg:col-span-4"
        >
          <SpeedAndComfortControls
            speed={speed}
            fontSize={fontSize}
            fontStyle={fontStyle}
            darkMode={darkMode}
            onChangeSpeed={onChangeSpeed}
            onChangeFontSize={onChangeFontSize}
            onChangeFontStyle={onChangeFontStyle}
            onToggleDarkMode={onToggleDarkMode}
          />

          {/* Compact Voice Persona Reference */}
          {activeVoice && (
            <div className="rounded-xl border border-[#E5DFD3] bg-[#F2EDE4]/50 p-4 space-y-2 dark:border-[#2C2924] dark:bg-[#1E1C19]">
              <div className="flex items-center gap-3">
                <span
                  aria-hidden="true"
                  className="h-8 w-8 shrink-0 rounded-full border border-black/10"
                  style={{ background: activeVoice.accentGradient }}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                    ស្ទីលសំឡេង៖ {activeVoice.khmerName} ({activeVoice.name})
                  </p>
                  <p className="text-xs text-[#78716C] dark:text-[#A8A29E]">
                    {activeVoice.khmerGender} · {activeVoice.roleKh}
                  </p>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
                {activeVoice.descriptionKh}
              </p>
              <button
                type="button"
                onClick={onOpenVoiceCatalog}
                className="cursor-pointer text-xs font-semibold text-[#1E3A8A] hover:underline dark:text-[#60A5FA]"
              >
                ប្តូរ ឬស្តាប់សំឡេង KiriTTS ផ្សេងទៀត →
              </button>
            </div>
          )}

          {/* Smart Full-Article MP3 / WAV Export */}
          <div className="rounded-xl border border-[#E5DFD3] bg-white p-4 space-y-3 dark:border-[#2C2924] dark:bg-[#1E1C19]">
            <div className="space-y-1">
              <h2 className="text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                ទាញយកសំឡេងអត្ថបទពេញ (MP3 / WAV)
              </h2>
              <p className="text-xs leading-relaxed text-[#78716C] dark:text-[#A8A29E]">
                បង្កើតជាឯកសារសំឡេងរួចរាល់តាមសំឡេង{" "}
                <span className="font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                  {activeVoice?.khmerName || "ម៉ាលី"}
                </span>{" "}
                ក្នុងល្បឿន{" "}
                <span className="font-mono-tabular font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                  {speed.toFixed(2)}×
                </span>
                ។
              </p>
            </div>

            {readyExport && (
              <p className="text-xs text-[#15803D] dark:text-[#4ADE80]">
                រួចរាល់ ({formatAudioDuration(readyExport.durationSeconds)}) · MP3{" "}
                <span className="font-mono-tabular">
                  {formatFileSize(readyExport.mp3SizeBytes)}
                </span>{" "}
                · WAV{" "}
                <span className="font-mono-tabular">
                  {formatFileSize(readyExport.wavSizeBytes)}
                </span>
              </p>
            )}

            {exportingFormat && exportProgress && (
              <div className="space-y-1">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5DFD3] dark:bg-[#2C2924]">
                  <div
                    className="h-full bg-[#1E3A8A] transition-all duration-300 dark:bg-[#60A5FA]"
                    style={{
                      width: `${Math.max(
                        10,
                        Math.round((exportProgress.currentChunk / Math.max(1, exportProgress.totalChunks)) * 100)
                      )}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-[#78716C] dark:text-[#A8A29E]">
                  កំពុងរៀបចំផ្នែកទី {exportProgress.currentChunk} / {exportProgress.totalChunks}...
                </p>
              </div>
            )}

            {exportError && (
              <p className="text-xs text-[#991B1B] dark:text-[#FCA5A5]">{exportError}</p>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={() => void handleExportArticle("mp3")}
                className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1E3A8A] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60 dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
              >
                {exportingFormat === "mp3" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>ទាញយក MP3</span>
              </button>

              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={() => void handleExportArticle("wav")}
                className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] px-3 py-2 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#F2EDE4] disabled:opacity-60 dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB] dark:hover:bg-[#2A2621]"
              >
                {exportingFormat === "wav" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>ទាញយក WAV</span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
