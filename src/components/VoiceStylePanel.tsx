import { AlertCircle, Check, ExternalLink, RefreshCw, Square, Volume2 } from "lucide-react";
import { useMemo, useState } from "react";
import { KiriVoiceStyle } from "../types";

interface VoiceStylePanelProps {
  voices: KiriVoiceStyle[];
  selectedVoiceId: string;
  previewingVoiceId: string | null;
  syncedFromUrl: string;
  voxcpmRepoUrl: string;
  lastSyncedAt: string | null;
  syncMode: "live" | "fallback";
  kiriApiConfigured: boolean;
  isRefreshing: boolean;
  error?: string | null;
  onSelectVoice: (voiceId: string) => void;
  onPreviewVoice: (voice: KiriVoiceStyle) => void;
  onRefreshVoices: () => void;
}

type VoiceFilter = "all" | "voxcpm" | "khmer" | "female" | "male" | "english";

export function VoiceStylePanel({
  voices,
  selectedVoiceId,
  previewingVoiceId,
  syncedFromUrl,
  voxcpmRepoUrl,
  lastSyncedAt,
  syncMode,
  kiriApiConfigured,
  isRefreshing,
  error,
  onSelectVoice,
  onPreviewVoice,
  onRefreshVoices,
}: VoiceStylePanelProps) {
  const [filter, setFilter] = useState<VoiceFilter>("all");

  const formattedTime = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString("km-KH", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "";

  const voxcpmCount = useMemo(
    () => voices.filter((v) => v.isVoxCpmPreset).length,
    [voices]
  );
  const khmerCount = useMemo(
    () => voices.filter((v) => !v.isEnglish).length,
    [voices]
  );
  const englishCount = useMemo(
    () => voices.filter((v) => v.isEnglish).length,
    [voices]
  );

  const filteredVoices = useMemo(() => {
    return voices.filter((v) => {
      if (filter === "voxcpm") return Boolean(v.isVoxCpmPreset);
      if (filter === "khmer") return !v.isEnglish;
      if (filter === "english") return Boolean(v.isEnglish);
      if (filter === "female") return v.gender === "Female";
      if (filter === "male") return v.gender === "Male";
      return true;
    });
  }, [voices, filter]);

  const filterOptions: Array<{ id: VoiceFilter; label: string }> = [
    { id: "all", label: `ទាំងអស់ (${voices.length})` },
    { id: "voxcpm", label: `ស្ទីល VoxCPM2 (${voxcpmCount})` },
    { id: "khmer", label: `ភាសាខ្មែរ (${khmerCount})` },
    { id: "female", label: "សំឡេងស្រី" },
    { id: "male", label: "សំឡេងប្រុស" },
    { id: "english", label: `អង់គ្លេស (${englishCount})` },
  ];

  return (
    <section aria-labelledby="voice-styles-heading" className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[#E5DFD3] pb-5 sm:flex-row sm:items-end dark:border-[#2C2924]">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#78716C] dark:text-[#A8A29E]">
            ភ្ជាប់ដោយស្វ័យប្រវត្តិជាមួយ VoxCPM2 Khmer TTS &amp; KiriTTS Voices
          </p>
          <h2
            id="voice-styles-heading"
            className="font-khmer-serif text-2xl font-bold text-[#1C1917] sm:text-3xl dark:text-[#F5F2EB]"
          >
            សំឡេង និងស្ទីលអានទាំងអស់ ({voices.length})
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
            ប្រព័ន្ធប្រើប្រាស់ម៉ាស៊ីន <span className="font-medium text-[#1C1917] dark:text-[#F5F2EB]">VoxCPM2 Khmer TTS</span> (ពី{" "}
            <span className="font-mono-tabular text-xs">chomroeun123/voxcpm2-khmer-tts-</span>) ដោយឥតគិតថ្លៃ និងគ្មានដែនកំណត់ប្រចាំថ្ងៃ រួមបញ្ចូលទាំងស្ទីលដើមរបស់ VoxCPM2 និងសំឡេងគំរូពី KiriTTS សម្រាប់ Voice Cloning។
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <a
            href={voxcpmRepoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#E5DFD3] bg-white px-3.5 py-2 text-xs font-medium text-[#44403C] transition-colors hover:border-[#C7BFA9] hover:text-[#1C1917] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#D6D3D1] dark:hover:text-white"
          >
            <span>VoxCPM2 GitHub</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <a
            href={syncedFromUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[40px] items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-[#E5DFD3] bg-white px-3.5 py-2 text-xs font-medium text-[#44403C] transition-colors hover:border-[#C7BFA9] hover:text-[#1C1917] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#D6D3D1] dark:hover:text-white"
          >
            <span>KiriTTS</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <button
            type="button"
            onClick={onRefreshVoices}
            disabled={isRefreshing}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 whitespace-nowrap shrink-0 rounded-lg border border-[#E5DFD3] bg-[#F2EDE4] px-3.5 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#E8E0D3] disabled:opacity-60 dark:border-[#2C2924] dark:bg-[#25221E] dark:text-[#F5F2EB] dark:hover:bg-[#2F2B26]"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>ធ្វើបច្ចុប្បន្នភាព</span>
          </button>
        </div>
      </div>

      {/* Unboxed metadata sync summary */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#78716C] dark:text-[#A8A29E]">
        <span>
          ប្រភពភ្ជាប់៖{" "}
          <span className="font-medium text-[#1C1917] dark:text-[#F5F2EB]">
            {syncMode === "live"
              ? "ភ្ជាប់ស្វ័យប្រវត្តិពី GitHub VoxCPM2 & KiriTTS"
              : "បញ្ជីសំឡេង VoxCPM2 & KiriTTS"}
          </span>
        </span>
        {formattedTime && (
          <>
            <span aria-hidden="true">·</span>
            <span>
              ធ្វើបច្ចុប្បន្នភាពម៉ោង{" "}
              <span className="font-mono-tabular">{formattedTime}</span>
            </span>
          </>
        )}
        <span aria-hidden="true">·</span>
        <span>
          ម៉ាស៊ីនអានអត្ថបទ៖{" "}
          <span className="font-medium text-[#1C1917] dark:text-[#F5F2EB]">
            {kiriApiConfigured
              ? "api.kiritts.com + VoxCPM2"
              : "VoxCPM2 Khmer TTS (ឥតគិតថ្លៃ API)"}
          </span>
        </span>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#F2EDE4] p-1.5 dark:bg-[#1E1C19]">
        {filterOptions.map((opt) => {
          const active = filter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`min-h-[38px] cursor-pointer whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-white text-[#1C1917] shadow-sm dark:bg-[#2A2621] dark:text-[#F5F2EB]"
                  : "text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB]"
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] p-3.5 text-sm text-[#991B1B] dark:border-[#7F1D1D] dark:bg-[#450A0A]/60 dark:text-[#FCA5A5]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {filteredVoices.map((voice) => {
          const isSelected = voice.id === selectedVoiceId;
          const isPreviewing = previewingVoiceId === voice.id;

          return (
            <div
              key={voice.id}
              className={`flex flex-col justify-between rounded-xl border p-5 transition-colors ${
                isSelected
                  ? "border-[#1E3A8A] bg-white shadow-sm dark:border-[#60A5FA] dark:bg-[#1E1C19]"
                  : "border-[#E5DFD3] bg-white hover:border-[#C7BFA9] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:hover:border-[#44403C]"
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      aria-hidden="true"
                      className="h-10 w-10 shrink-0 rounded-full border border-black/10"
                      style={{ background: voice.accentGradient }}
                    />
                    <div className="min-w-0">
                      <h3 className="truncate text-lg font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                        {voice.khmerName}{" "}
                        <span className="text-sm font-normal text-[#78716C] dark:text-[#A8A29E]">
                          ({voice.name})
                        </span>
                      </h3>
                      <p className="text-xs text-[#78716C] dark:text-[#A8A29E]">
                        {voice.khmerGender} · {voice.roleKh}
                      </p>
                    </div>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-[#44403C] dark:text-[#D6D3D1]">
                  {voice.descriptionKh}
                </p>
              </div>

              <div className="mt-5 flex items-center gap-2.5 pt-4 border-t border-[#F2EDE4] dark:border-[#2C2924]">
                <button
                  type="button"
                  onClick={() => onSelectVoice(voice.id)}
                  className={`inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] ${
                    isSelected
                      ? "bg-[#1E3A8A] text-white dark:bg-[#2563EB]"
                      : "bg-[#F2EDE4] text-[#1C1917] hover:bg-[#E5DFD3] dark:bg-[#2A2621] dark:text-[#F5F2EB] dark:hover:bg-[#36312B]"
                  }`}
                >
                  {isSelected && <Check className="h-4 w-4 shrink-0" aria-hidden="true" />}
                  <span>{isSelected ? "កំពុងប្រើប្រាស់" : "ជ្រើសរើស"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onPreviewVoice(voice)}
                  aria-label={`សាកល្បងសំឡេង ${voice.khmerName}`}
                  className={`inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] ${
                    isPreviewing
                      ? "border-[#B45309] bg-[#FEF3C7] text-[#92400E] dark:border-[#D97706] dark:bg-[#451A03] dark:text-[#FDE68A]"
                      : "border-[#E5DFD3] bg-transparent text-[#44403C] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:text-[#D6D3D1] dark:hover:bg-[#2A2621]"
                  }`}
                >
                  {isPreviewing ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current shrink-0" aria-hidden="true" />
                      <span>បញ្ឈប់</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>សាកស្តាប់</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
