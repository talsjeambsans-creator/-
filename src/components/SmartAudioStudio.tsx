import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Download,
  FileAudio,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KiriVoiceStyle, StudioAudioExportResult, StudioProgressEvent } from "../types";
import {
  base64ToBlobUrl,
  estimateSmartChunkCount,
  formatAudioDuration,
  formatFileSize,
  generateStudioAudioWithProgress,
  triggerAudioFileDownload,
} from "../utils/studioExport";

const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQQAAAAAAAAA";

interface StudioGeneratedEntry {
  id: string;
  title: string;
  textPreview: string;
  voiceNameKh: string;
  voiceNameEn: string;
  accentGradient: string;
  result: StudioAudioExportResult;
  blobUrl: string;
  createdAtLabel: string;
}

interface SmartAudioStudioProps {
  voices: KiriVoiceStyle[];
  selectedVoiceId: string;
  speed: number;
  onSelectVoice: (voiceId: string) => void;
  onChangeSpeed: (speed: number) => void;
  onSaveAsArticle?: (title: string, content: string) => void;
}

const SMART_STARTERS: Array<{ label: string; title: string; text: string }> = [
  {
    label: "សុភាសិតខ្មែរ",
    title: "សុភាសិតអប់រំចិត្ត",
    text: "ចំណេះវិជ្ជាគឺជាទ្រព្យសម្បត្តិដ៏មានតម្លៃបំផុត ដែលគ្មាននរណាម្នាក់អាចលួចប្លន់ពីយើងបានឡើយ។ ការអានសៀវភៅជារៀងរាល់ថ្ងៃ ជួយពង្រីកការយល់ដឹង និងបណ្តុះគំនិតភ្លឺថ្លាដល់អ្នកសិក្សាគ្រប់វ័យ។",
  },
  {
    label: "ប្រវត្តិអង្គរ",
    title: "សម្រស់ប្រាសាទអង្គរវត្ត",
    text: "ប្រាសាទអង្គរវត្តគឺជាស្នាដៃស្ថាបត្យកម្មដ៏អស្ចារ្យរបស់បុព្វបុរសខ្មែរ ដែលត្រូវបានកសាងឡើងក្នុងសតវត្សទី១២។ រាល់ពេលព្រឹកព្រលឹម ពន្លឺព្រះអាទិត្យចាំងចូលមកលើកំពូលប្រាសាទទាំងប្រាំ បង្កើតបានជាទិដ្ឋភាពដ៏ស្រស់ត្រកាលក្រៃលែង។",
  },
  {
    label: "ព័ត៌មានខ្លី",
    title: "សារព័ត៌មានសុខភាពប្រចាំថ្ងៃ",
    text: "ការទទួលទានទឹកស្អាតឱ្យបានគ្រប់គ្រាន់ និងការដើរហាត់ប្រាណយ៉ាងតិចសាមសិបនាទីក្នុងមួយថ្ងៃ ជួយពង្រឹងសុខភាពបេះដូង និងធ្វើឱ្យអារម្មណ៍ស្រស់ថ្លាពេញមួយថ្ងៃ។",
  },
];

export function SmartAudioStudio({
  voices,
  selectedVoiceId,
  speed,
  onSelectVoice,
  onChangeSpeed,
  onSaveAsArticle,
}: SmartAudioStudioProps) {
  const [title, setTitle] = useState<string>("សុភាសិតអប់រំចិត្ត");
  const [text, setText] = useState<string>(SMART_STARTERS[0].text);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [progress, setProgress] = useState<StudioProgressEvent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloadingFormat, setDownloadingFormat] = useState<"mp3" | "wav" | null>(null);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);

  const [history, setHistory] = useState<StudioGeneratedEntry[]>([]);
  const [activeEntryId, setActiveEntryId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobUrlsToRevokeRef = useRef<string[]>([]);

  const activeVoice = useMemo(
    () => voices.find((v) => v.id === selectedVoiceId) || voices[0],
    [voices, selectedVoiceId]
  );

  const activeEntry = useMemo(
    () => history.find((item) => item.id === activeEntryId) || history[0] || null,
    [history, activeEntryId]
  );

  const charCount = text.trim().length;
  const chunkCount = useMemo(() => estimateSmartChunkCount(text, 250), [text]);
  const estimatedSeconds = useMemo(() => {
    if (charCount === 0) return 0;
    // Approx 13 Khmer chars/sec adjusted by selected speed
    return Math.max(2, Math.round(charCount / (13 * speed)));
  }, [charCount, speed]);

  const getMasterAudio = useCallback((): HTMLAudioElement => {
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = "auto";
      audioRef.current = el;
    }
    return audioRef.current;
  }, []);

  const primeAudioForGesture = useCallback(() => {
    const audio = getMasterAudio();
    audio.onended = null;
    audio.ontimeupdate = null;
    audio.onloadedmetadata = null;
    audio.onerror = null;
    try {
      audio.pause();
      audio.src = SILENT_WAV_DATA_URI;
      const p = audio.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => {});
      }
    } catch {
      // Ignore silent prime error
    }
  }, [getMasterAudio]);

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute("src");
        audioRef.current.load();
        audioRef.current = null;
      }
      blobUrlsToRevokeRef.current.forEach((url) => URL.revokeObjectURL(url));
      blobUrlsToRevokeRef.current = [];
    };
  }, []);

  const playEntryAudio = useCallback(
    async (entry: StudioGeneratedEntry) => {
      const audio = getMasterAudio();
      setError(null);
      setActiveEntryId(entry.id);
      setCurrentTime(0);
      setDuration(entry.result.durationSeconds);

      audio.onloadedmetadata = () => {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setDuration(audio.duration);
        }
      };
      audio.ontimeupdate = () => {
        setCurrentTime(audio.currentTime);
      };
      audio.onended = () => {
        setIsPlaying(false);
        setCurrentTime(0);
      };
      audio.onerror = () => {
        setIsPlaying(false);
        setError("មានបញ្ហាក្នុងការចាក់ឯកសារសំឡេង។ សូមព្យាយាមម្តងទៀត។");
      };

      audio.src = entry.blobUrl;
      audio.currentTime = 0;
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
        setError(
          "កម្មវិធីរុករកបានទប់ស្កាត់ការចាក់សំឡេងដោយស្វ័យប្រវត្តិ។ សូមចុចប៊ូតុង «ស្តាប់» ម្តងទៀត។"
        );
      }
    },
    [getMasterAudio]
  );

  const handleTogglePlayPause = useCallback(async () => {
    if (!activeEntry) return;
    const audio = getMasterAudio();

    if (isPlaying && !audio.paused) {
      audio.pause();
      setIsPlaying(false);
      return;
    }

    if (audio.src === activeEntry.blobUrl && audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setIsPlaying(false);
        setError("សូមចុចប៊ូតុង «ស្តាប់» ម្តងទៀតដើម្បីចាក់សំឡេង។");
      }
      return;
    }

    await playEntryAudio(activeEntry);
  }, [activeEntry, getMasterAudio, isPlaying, playEntryAudio]);

  const handleSeek = useCallback(
    (newTime: number) => {
      const audio = getMasterAudio();
      if (!activeEntry) return;
      if (audio.src !== activeEntry.blobUrl) {
        audio.src = activeEntry.blobUrl;
      }
      audio.currentTime = newTime;
      setCurrentTime(newTime);
    },
    [activeEntry, getMasterAudio]
  );

  const handleGenerate = async (autoPlay = true) => {
    const cleanText = text.trim();
    if (!cleanText) {
      setError("សូមបញ្ចូលអត្ថបទភាសាខ្មែរជាមុនសិន។");
      return;
    }

    setError(null);
    setSavedNotice(false);
    setIsGenerating(true);
    setProgress({ currentChunk: 1, totalChunks: Math.max(1, chunkCount) });

    if (autoPlay) {
      primeAudioForGesture();
    }

    try {
      const result = await generateStudioAudioWithProgress({
        text: cleanText,
        voiceId: activeVoice?.id || selectedVoiceId,
        speed,
        previewFormat: "mp3",
        onProgress: (ev) => setProgress(ev),
      });

      const blobUrl = result.audioBase64
        ? base64ToBlobUrl(result.audioBase64, result.mimeType || "audio/mpeg")
        : result.streamUrl || `${result.downloadMp3Url}&inline=1`;
      if (result.audioBase64) {
        blobUrlsToRevokeRef.current.push(blobUrl);
      }

      const cleanTitle =
        title.trim() ||
        cleanText.split(/[។\n]/)[0].trim().slice(0, 42) ||
        "សំឡេងអានភាសាខ្មែរ";

      const newEntry: StudioGeneratedEntry = {
        id: `${result.audioId}-${Date.now()}`,
        title: cleanTitle,
        textPreview: cleanText.slice(0, 120) + (cleanText.length > 120 ? "..." : ""),
        voiceNameKh: activeVoice?.khmerName || "ម៉ាលី",
        voiceNameEn: activeVoice?.name || "Maly",
        accentGradient:
          activeVoice?.accentGradient ||
          "linear-gradient(135deg, #f4a462 0%, #8c8fd8 100%)",
        result,
        blobUrl,
        createdAtLabel: new Date().toLocaleTimeString("km-KH", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };

      setHistory((prev) => [newEntry, ...prev].slice(0, 6));
      setActiveEntryId(newEntry.id);
      setDuration(result.durationSeconds);
      setCurrentTime(0);

      if (autoPlay) {
        await playEntryAudio(newEntry);
      }
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "មិនអាចបង្កើតសំឡេងរួចរាល់បានទេ។ សូមព្យាយាមម្តងទៀត។"
      );
    } finally {
      setIsGenerating(false);
      setProgress(null);
    }
  };

  const handleDownload = async (entry: StudioGeneratedEntry, format: "mp3" | "wav") => {
    setError(null);
    setDownloadingFormat(format);
    try {
      const url =
        format === "wav" ? entry.result.downloadWavUrl : entry.result.downloadMp3Url;
      await triggerAudioFileDownload(url, entry.title, format);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "មិនអាចទាញយកឯកសារសំឡេងបានទេ។"
      );
    } finally {
      setDownloadingFormat(null);
    }
  };

  const progressPercent =
    progress && progress.totalChunks > 0
      ? Math.round((progress.currentChunk / progress.totalChunks) * 100)
      : 0;

  return (
    <section aria-labelledby="studio-heading" className="space-y-8">
      {/* Editorial Section Header */}
      <div className="space-y-2 border-b border-[#E5DFD3] pb-6 dark:border-[#2C2924]">
        <p className="text-xs font-medium text-[#78716C] dark:text-[#A8A29E]">
          ស្ទូឌីយោបង្កើតសំឡេងខ្មែរដ៏ឆ្លាតវៃ · VoxCPM2 &amp; KiriTTS
        </p>
        <h1
          id="studio-heading"
          className="font-khmer-serif text-2xl font-bold leading-snug text-[#1C1917] sm:text-3xl dark:text-[#F5F2EB]"
          style={{ textWrap: "balance" }}
        >
          បង្កើតសំឡេងរួចរាល់ ស្តាប់ និងទាញយក MP3 / WAV
        </h1>
        <p className="max-w-2xl text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
          បញ្ចូលអត្ថបទភាសាខ្មែររបស់អ្នក ប្រព័ន្ធនឹងបំបែកប្រយោគដោយស្វ័យប្រវត្តិ បង្កើតជាឯកសារសំឡេងតែមួយរួចរាល់សម្រាប់ចុចស្តាប់ផ្ទាល់ ឬទាញយកជាឯកសារ{" "}
          <span className="font-mono-tabular font-medium text-[#1C1917] dark:text-[#F5F2EB]">
            MP3
          </span>{" "}
          និង{" "}
          <span className="font-mono-tabular font-medium text-[#1C1917] dark:text-[#F5F2EB]">
            WAV
          </span>{" "}
          ដែលមានគុណភាពច្បាស់ល្អ។
        </p>
      </div>

      {/* Main 2-Column Studio Stage */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Left: Smart Text Composer & Voice/Speed Configuration */}
        <div className="space-y-5 rounded-xl border border-[#E5DFD3] bg-white p-5 sm:p-6 lg:col-span-7 dark:border-[#2C2924] dark:bg-[#1E1C19]">
          {/* Quick Starter Samples + Clear */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#57534E] dark:text-[#A8A29E]">
              គំរូអត្ថបទរហ័ស៖
            </span>
            <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[#F2EDE4] p-1 dark:bg-[#141311]">
              {SMART_STARTERS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    setTitle(sample.title);
                    setText(sample.text);
                    setError(null);
                  }}
                  className="min-h-[34px] cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium text-[#44403C] transition-colors hover:bg-white hover:text-[#1C1917] dark:text-[#D6D3D1] dark:hover:bg-[#2A2621] dark:hover:text-[#F5F2EB]"
                >
                  {sample.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setTitle("");
                  setText("");
                  setError(null);
                }}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium text-[#78716C] transition-colors hover:bg-white hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:bg-[#2A2621] dark:hover:text-[#F5F2EB]"
              >
                <RotateCcw className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>សម្អាត</span>
              </button>
            </div>
          </div>

          {/* File Title Input */}
          <div className="space-y-1.5">
            <label
              htmlFor="studio-title-input"
              className="block text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]"
            >
              ឈ្មោះឯកសារសំឡេង (សម្រាប់ទាញយក MP3 / WAV)
            </label>
            <input
              id="studio-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ឧ. រឿងនិទានអប់រំចិត្ត ឬសំឡេងអានមេរៀន..."
              className="min-h-[42px] w-full rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] px-3.5 py-2 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus-visible:outline-2 focus-visible:outline-[#1E3A8A] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB]"
            />
          </div>

          {/* Khmer Text Editor */}
          <div className="space-y-1.5">
            <label
              htmlFor="studio-text-input"
              className="block text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]"
            >
              អត្ថបទភាសាខ្មែរសម្រាប់បង្កើតសំឡេង
            </label>
            <textarea
              id="studio-text-input"
              rows={7}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="វាយ ឬបិទភ្ជាប់អត្ថបទភាសាខ្មែរនៅទីនេះ (គ្មានដែនកំណត់តួអក្សរ)..."
              className="w-full rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] p-3.5 text-base leading-relaxed text-[#1C1917] placeholder:text-[#A8A29E] focus-visible:outline-2 focus-visible:outline-[#1E3A8A] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB]"
            />

            {/* Unboxed Smart Text Analysis Readout */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#78716C] dark:text-[#A8A29E]">
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <span>
                  តួអក្សរ៖{" "}
                  <span className="font-mono-tabular font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                    {charCount.toLocaleString()}
                  </span>{" "}
                  <span>(គ្មានដែនកំណត់)</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  ការបំបែកឆ្លាតវៃ៖{" "}
                  <span className="font-mono-tabular font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                    {chunkCount} ផ្នែក
                  </span>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  រយៈពេលប៉ាន់ស្មាន៖{" "}
                  <span className="font-mono-tabular font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                    {formatAudioDuration(estimatedSeconds)}
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Voice & Speed Controls */}
          <div className="grid grid-cols-1 gap-4 border-t border-[#E5DFD3] pt-4 sm:grid-cols-2 dark:border-[#2C2924]">
            <div className="space-y-1.5">
              <label
                htmlFor="studio-voice-select"
                className="block text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]"
              >
                ជ្រើសរើសស្ទីលសំឡេង
              </label>
              <select
                id="studio-voice-select"
                value={selectedVoiceId}
                onChange={(e) => onSelectVoice(e.target.value)}
                className="min-h-[42px] w-full cursor-pointer rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] px-3 py-2 text-sm font-medium text-[#1C1917] focus-visible:outline-2 focus-visible:outline-[#1E3A8A] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB]"
              >
                {voices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.khmerName} ({v.name}) · {v.khmerGender}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-sm font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                <label htmlFor="studio-speed-range">ល្បឿនអានក្នុងឯកសារ</label>
                <span className="font-mono-tabular text-[#1E3A8A] dark:text-[#60A5FA]">
                  {speed.toFixed(2)}×
                </span>
              </div>
              <input
                id="studio-speed-range"
                type="range"
                min={0.5}
                max={2.0}
                step={0.05}
                value={speed}
                onChange={(e) => onChangeSpeed(parseFloat(e.target.value))}
                className="speed-slider mt-2 w-full bg-[#E5DFD3] dark:bg-[#36312B]"
              />
              <div className="flex items-center justify-between gap-1 pt-1">
                {[0.75, 1.0, 1.25, 1.5].map((preset) => {
                  const active = Math.abs(speed - preset) < 0.03;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => onChangeSpeed(preset)}
                      className={`min-h-[30px] flex-1 cursor-pointer rounded-md font-mono-tabular text-xs font-medium transition-colors ${
                        active
                          ? "bg-[#1E3A8A] text-white dark:bg-[#2563EB]"
                          : "bg-[#F2EDE4] text-[#44403C] hover:bg-[#E5DFD3] dark:bg-[#2A2621] dark:text-[#D6D3D1]"
                      }`}
                    >
                      {preset.toFixed(2)}×
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Primary Generate Button + Live Progress */}
          <div className="space-y-3 pt-1">
            <button
              type="button"
              disabled={isGenerating || charCount === 0}
              onClick={() => void handleGenerate(true)}
              className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2.5 whitespace-nowrap rounded-lg bg-[#1E3A8A] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>
                    {progress
                      ? `កំពុងបង្កើតសំឡេងផ្នែកទី ${progress.currentChunk} / ${progress.totalChunks}...`
                      : "កំពុងបង្កើតសំឡេងរួចរាល់..."}
                  </span>
                </>
              ) : (
                <>
                  <FileAudio className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>បង្កើតសំឡេងរួចរាល់ (MP3 &amp; WAV)</span>
                </>
              )}
            </button>

            {isGenerating && progress && (
              <div className="space-y-1.5">
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#E5DFD3] dark:bg-[#2C2924]">
                  <div
                    className="h-full bg-[#1E3A8A] transition-all duration-300 dark:bg-[#60A5FA]"
                    style={{ width: `${Math.max(8, progressPercent)}%` }}
                  />
                </div>
                <p className="text-xs text-[#78716C] dark:text-[#A8A29E]">
                  កំពុងសំយោគ និងភ្ជាប់ផ្នែកសំឡេងទាំង {progress.totalChunks} ជា MP3 និង WAV...
                </p>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] p-3.5 text-sm text-[#991B1B] dark:border-[#7F1D1D] dark:bg-[#450A0A]/60 dark:text-[#FCA5A5]"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <p>{error}</p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Finished Audio Player & MP3/WAV Downloads */}
        <aside className="space-y-5 lg:col-span-5">
          {activeEntry ? (
            <div className="space-y-5 rounded-xl border border-[#E5DFD3] bg-white p-5 sm:p-6 dark:border-[#2C2924] dark:bg-[#1E1C19]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    aria-hidden="true"
                    className="h-10 w-10 shrink-0 rounded-full border border-black/10"
                    style={{ background: activeEntry.accentGradient }}
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#15803D] dark:text-[#4ADE80]">
                      សំឡេងរួចរាល់សម្រាប់ស្តាប់ និងទាញយក
                    </p>
                    <h2 className="truncate font-khmer-serif text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                      {activeEntry.title}
                    </h2>
                  </div>
                </div>
              </div>

              {/* Unboxed File Specs */}
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#78716C] dark:text-[#A8A29E]">
                <span>សំឡេង៖ {activeEntry.voiceNameKh}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  ល្បឿន {activeEntry.result.speed.toFixed(2)}×
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  រយៈពេល {formatAudioDuration(duration || activeEntry.result.durationSeconds)}
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">
                  {activeEntry.result.chunkCount} ផ្នែក
                </span>
              </div>

              {/* Interactive Audio Player Controls */}
              <div className="space-y-3 rounded-lg bg-[#F2EDE4]/70 p-4 dark:bg-[#141311]">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleTogglePlayPause()}
                    className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-lg bg-[#1E3A8A] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span className="ml-2">ផ្អាក</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 fill-current shrink-0" aria-hidden="true" />
                        <span className="ml-2">ស្តាប់សំឡេង</span>
                      </>
                    )}
                  </button>

                  <div className="flex-1 space-y-1">
                    <input
                      aria-label="រំកិលទីតាំងសំឡេង"
                      type="range"
                      min={0}
                      max={Math.max(0.1, duration || activeEntry.result.durationSeconds || 1)}
                      step={0.1}
                      value={Math.min(
                        currentTime,
                        duration || activeEntry.result.durationSeconds || 1
                      )}
                      onChange={(e) => handleSeek(parseFloat(e.target.value))}
                      className="speed-slider w-full bg-[#D6CEBE] dark:bg-[#36312B]"
                    />
                    <div className="flex items-center justify-between font-mono-tabular text-[11px] text-[#57534E] dark:text-[#A8A29E]">
                      <span>{formatAudioDuration(currentTime)}</span>
                      <span>
                        {formatAudioDuration(duration || activeEntry.result.durationSeconds)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Download MP3 & WAV Buttons */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={downloadingFormat !== null}
                  onClick={() => void handleDownload(activeEntry, "mp3")}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60 dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
                >
                  {downloadingFormat === "mp3" ? (
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    ទាញយក MP3 ({formatFileSize(activeEntry.result.mp3SizeBytes)})
                  </span>
                </button>

                <button
                  type="button"
                  disabled={downloadingFormat !== null}
                  onClick={() => void handleDownload(activeEntry, "wav")}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] px-4 py-2.5 text-sm font-semibold text-[#1C1917] transition-colors hover:bg-[#F2EDE4] disabled:opacity-60 dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB] dark:hover:bg-[#2A2621]"
                >
                  {downloadingFormat === "wav" ? (
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    ទាញយក WAV ({formatFileSize(activeEntry.result.wavSizeBytes)})
                  </span>
                </button>
              </div>

              {onSaveAsArticle && text.trim() && (
                <div className="border-t border-[#E5DFD3] pt-3 dark:border-[#2C2924]">
                  <button
                    type="button"
                    onClick={() => {
                      onSaveAsArticle(activeEntry.title, text.trim());
                      setSavedNotice(true);
                    }}
                    className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 text-xs font-semibold text-[#1E3A8A] hover:underline dark:text-[#60A5FA]"
                  >
                    {savedNotice ? (
                      <>
                        <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>បានរក្សាទុកអត្ថបទនេះទៅក្នុងបណ្ណាល័យ និងចូលចិត្ត</span>
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>រក្សាទុកអត្ថបទនេះក្នុងបណ្ណាល័យផ្ទាល់ខ្លួន</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-[#E5DFD3] bg-[#F2EDE4]/50 p-6 text-center dark:border-[#2C2924] dark:bg-[#1E1C19]">
              <Volume2
                className="mx-auto h-9 w-9 text-[#1E3A8A] opacity-80 dark:text-[#60A5FA]"
                aria-hidden="true"
              />
              <h2 className="font-khmer-serif text-lg font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                រួចរាល់សម្រាប់បង្កើតសំឡេង
              </h2>
              <p className="text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
                ចុចប៊ូតុង «បង្កើតសំឡេងរួចរាល់» ដើម្បីសំយោគអត្ថបទរបស់អ្នក ស្តាប់សំឡេងច្បាស់ៗ និងទាញយកជាឯកសារ MP3 ឬ WAV ភ្លាមៗ។
              </p>
            </div>
          )}

          {/* Session History of Finished Audio Files */}
          {history.length > 0 && (
            <div className="space-y-3 rounded-xl border border-[#E5DFD3] bg-white p-5 dark:border-[#2C2924] dark:bg-[#1E1C19]">
              <h3 className="text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                ឯកសារសំឡេងដែលបានបង្កើតថ្មីៗ ({history.length})
              </h3>
              <div className="divide-y divide-[#E5DFD3] dark:divide-[#2C2924]">
                {history.map((item) => {
                  const selected = activeEntry?.id === item.id;
                  return (
                    <div
                      key={item.id}
                      className="flex items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                    >
                      <button
                        type="button"
                        onClick={() => void playEntryAudio(item)}
                        className="min-w-0 flex-1 cursor-pointer text-left"
                      >
                        <p
                          className={`truncate text-sm font-medium ${
                            selected
                              ? "text-[#1E3A8A] dark:text-[#60A5FA]"
                              : "text-[#1C1917] dark:text-[#F5F2EB]"
                          }`}
                        >
                          {item.title}
                        </p>
                        <p className="truncate text-xs text-[#78716C] dark:text-[#A8A29E]">
                          {item.voiceNameKh} ·{" "}
                          <span className="font-mono-tabular">
                            {formatAudioDuration(item.result.durationSeconds)}
                          </span>{" "}
                          · ម៉ោង {item.createdAtLabel}
                        </p>
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleDownload(item, "mp3")}
                          className="min-h-[34px] cursor-pointer rounded-md border border-[#E5DFD3] px-2.5 py-1 font-mono-tabular text-xs font-medium text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:text-[#F5F2EB] dark:hover:bg-[#2A2621]"
                        >
                          MP3
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownload(item, "wav")}
                          className="min-h-[34px] cursor-pointer rounded-md border border-[#E5DFD3] px-2.5 py-1 font-mono-tabular text-xs font-medium text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:text-[#F5F2EB] dark:hover:bg-[#2A2621]"
                        >
                          WAV
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
