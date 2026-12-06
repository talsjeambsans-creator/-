import { BookOpen, FileAudio, Film, Heart, Play, Search, SlidersHorizontal, Volume2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArticleCard } from "./components/ArticleCard";
import { ArticleReaderView } from "./components/ArticleReaderView";
import { ChineseDramaDubStudio } from "./components/ChineseDramaDubStudio";
import { CustomArticleModal } from "./components/CustomArticleModal";
import { SmartAudioStudio } from "./components/SmartAudioStudio";
import { AppSection, TopBar } from "./components/TopBar";
import { VoiceStylePanel } from "./components/VoiceStylePanel";
import { CURATED_KHMER_ARTICLES, splitKhmerSentences } from "./data/articles";
import { useKhmerAudioPlayer } from "./hooks/useKhmerAudioPlayer";
import {
  FontSizeOption,
  FontStyleOption,
  KhmerArticle,
  KiriVoiceCatalogResponse,
  KiriVoiceStyle,
  ReaderPreferences,
} from "./types";

const STORAGE_FAVORITES_KEY = "reaksmey_favorites_v1";
const STORAGE_CUSTOM_ARTICLES_KEY = "reaksmey_custom_articles_v1";
const STORAGE_PREFS_KEY = "reaksmey_prefs_v1";

const DEFAULT_PREFERENCES: ReaderPreferences = {
  voiceId: "maly",
  speed: 1.0,
  fontSize: 22,
  fontStyle: "sans",
  darkMode: false,
};

const FALLBACK_VOICES: KiriVoiceStyle[] = [
  {
    id: "maly",
    name: "Maly",
    khmerName: "ម៉ាលី",
    gender: "Female",
    khmerGender: "សំឡេងស្រី",
    roleKh: "ទន់ភ្លន់ និងច្បាស់លាស់",
    descriptionKh:
      "សំឡេងស្រទន់ មានទឹកដម និងបញ្ចេញសំឡេងអក្សរខ្មែរច្បាស់ៗ ស័ក្តិសមសម្រាប់អានរឿងនិទាន និងអត្ថបទប្រចាំថ្ងៃ។",
    sampleKh:
      "សួស្តី! នាងខ្ញុំឈ្មោះ ម៉ាលី។ សូមរីករាយជាមួយការស្តាប់អត្ថបទភាសាខ្មែរប្រកបដោយភាពច្បាស់លាស់។",
    accentGradient: "linear-gradient(135deg, #f4a462 0%, #8c8fd8 100%)",
    sourceUrl: "https://www.kiritts.com/?locale=en",
  },
];

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [section, setSection] = useState<AppSection>("library");
  const [customArticles, setCustomArticles] = useState<KhmerArticle[]>(() =>
    safeReadJson<KhmerArticle[]>(STORAGE_CUSTOM_ARTICLES_KEY, [])
  );
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    safeReadJson<string[]>(STORAGE_FAVORITES_KEY, ["khmer-proverbs-wisdom"])
  );
  const [preferences, setPreferences] = useState<ReaderPreferences>(() => ({
    ...DEFAULT_PREFERENCES,
    ...safeReadJson<Partial<ReaderPreferences>>(STORAGE_PREFS_KEY, {}),
  }));

  const [voices, setVoices] = useState<KiriVoiceStyle[]>(FALLBACK_VOICES);
  const [syncedFromUrl, setSyncedFromUrl] = useState<string>(
    "https://www.kiritts.com/dashboard"
  );
  const [voxcpmRepoUrl, setVoxcpmRepoUrl] = useState<string>(
    "https://github.com/chomroeun123/voxcpm2-khmer-tts-"
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncMode, setSyncMode] = useState<"live" | "fallback">("live");
  const [kiriApiConfigured, setKiriApiConfigured] = useState<boolean>(false);
  const [isRefreshingVoices, setIsRefreshingVoices] = useState<boolean>(false);

  const [activeArticleId, setActiveArticleId] = useState<string>(
    CURATED_KHMER_ARTICLES[0].id
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ទាំងអស់");
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  // Sync Tailwind v4 dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle("dark", preferences.darkMode);
  }, [preferences.darkMode]);

  // Persist local state cleanly
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_FAVORITES_KEY, JSON.stringify(favoriteIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [favoriteIds]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_CUSTOM_ARTICLES_KEY,
        JSON.stringify(customArticles)
      );
    } catch {
      // Ignore storage quota issues
    }
  }, [customArticles]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PREFS_KEY, JSON.stringify(preferences));
    } catch {
      // Ignore storage quota issues
    }
  }, [preferences]);

  // Automatically sync voice styles from https://www.kiritts.com/?locale=en
  const fetchKiriVoices = useCallback(async (forceRefresh = false) => {
    setIsRefreshingVoices(true);
    try {
      const url = forceRefresh
        ? "/api/voices/kiritts?refresh=1"
        : "/api/voices/kiritts";
      const response = await fetch(url);
      if (!response.ok) throw new Error("Voice sync request failed");
      const data = (await response.json()) as KiriVoiceCatalogResponse;
      if (Array.isArray(data.voices) && data.voices.length > 0) {
        setVoices(data.voices);
        setSyncedFromUrl(data.syncedFromUrl);
        if (data.voxcpmRepoUrl) {
          setVoxcpmRepoUrl(data.voxcpmRepoUrl);
        }
        setLastSyncedAt(data.lastSyncedAt);
        setSyncMode(data.syncMode);
        setKiriApiConfigured(Boolean(data.kiriApiConfigured));
        setPreferences((prev) => {
          const valid = data.voices.some((v) => v.id === prev.voiceId);
          return valid ? prev : { ...prev, voiceId: data.voices[0].id };
        });
      }
    } catch {
      setSyncMode("fallback");
    } finally {
      setIsRefreshingVoices(false);
    }
  }, []);

  useEffect(() => {
    void fetchKiriVoices(false);
  }, [fetchKiriVoices]);

  const allArticles = useMemo(
    () => [...customArticles, ...CURATED_KHMER_ARTICLES],
    [customArticles]
  );

  const activeArticle = useMemo(
    () =>
      allArticles.find((a) => a.id === activeArticleId) || allArticles[0],
    [allArticles, activeArticleId]
  );

  const activeSentences = useMemo(
    () => splitKhmerSentences(activeArticle?.content || ""),
    [activeArticle]
  );

  const audioPlayer = useKhmerAudioPlayer({
    sentences: activeSentences,
    voiceId: preferences.voiceId,
    speed: preferences.speed,
  });

  const categories = useMemo(() => {
    const unique = Array.from(new Set(allArticles.map((a) => a.category)));
    return ["ទាំងអស់", ...unique];
  }, [allArticles]);

  const filteredArticles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allArticles.filter((article) => {
      const matchesCategory =
        selectedCategory === "ទាំងអស់" || article.category === selectedCategory;
      const matchesQuery =
        !q ||
        article.title.toLowerCase().includes(q) ||
        article.subtitle.toLowerCase().includes(q) ||
        article.content.toLowerCase().includes(q);
      return matchesCategory && matchesQuery;
    });
  }, [allArticles, searchQuery, selectedCategory]);

  const favoriteArticles = useMemo(
    () => allArticles.filter((a) => favoriteIds.includes(a.id)),
    [allArticles, favoriteIds]
  );

  const handleToggleFavorite = useCallback((articleId: string) => {
    setFavoriteIds((prev) =>
      prev.includes(articleId)
        ? prev.filter((id) => id !== articleId)
        : [articleId, ...prev]
    );
  }, []);

  const handleOpenArticle = useCallback((article: KhmerArticle) => {
    setActiveArticleId(article.id);
    setSection("reader");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);

  const pendingAutoPlayArticleIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (
      pendingAutoPlayArticleIdRef.current &&
      activeArticle?.id === pendingAutoPlayArticleIdRef.current
    ) {
      pendingAutoPlayArticleIdRef.current = null;
      void audioPlayer.playFrom(0);
    }
  }, [activeArticle, activeSentences, audioPlayer]);

  const handleListenFeatured = useCallback(() => {
    const featured = allArticles[0];
    if (!featured) return;
    setSection("reader");
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (featured.id === activeArticle?.id) {
      void audioPlayer.playFrom(0);
    } else {
      audioPlayer.unlockAudioForGesture();
      pendingAutoPlayArticleIdRef.current = featured.id;
      setActiveArticleId(featured.id);
    }
  }, [activeArticle?.id, allArticles, audioPlayer]);

  const handleSaveCustomArticle = useCallback(
    (newArticle: KhmerArticle, markFavorite: boolean) => {
      setCustomArticles((prev) => [newArticle, ...prev]);
      if (markFavorite) {
        setFavoriteIds((prev) =>
          prev.includes(newArticle.id) ? prev : [newArticle.id, ...prev]
        );
      }
      setActiveArticleId(newArticle.id);
      setSection("reader");
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    []
  );

  const handleDeleteCustomArticle = useCallback(
    (articleId: string) => {
      setCustomArticles((prev) => prev.filter((a) => a.id !== articleId));
      setFavoriteIds((prev) => prev.filter((id) => id !== articleId));
      if (activeArticleId === articleId) {
        setActiveArticleId(CURATED_KHMER_ARTICLES[0].id);
        setSection("library");
      }
    },
    [activeArticleId]
  );

  const handleSelectVoice = useCallback(
    (voiceId: string) => {
      setPreferences((prev) => ({ ...prev, voiceId }));
      audioPlayer.switchVoiceDuringPlayback(voiceId);
    },
    [audioPlayer]
  );

  const activeVoice =
    voices.find((v) => v.id === preferences.voiceId) || voices[0];

  return (
    <div className="flex min-h-screen flex-col bg-[#FBF9F5] text-[#1C1917] dark:bg-[#141311] dark:text-[#F5F2EB]">
      <TopBar
        activeSection={section}
        favoriteCount={favoriteArticles.length}
        onNavigate={(next) => {
          setSection(next);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
        onOpenNewArticle={() => setIsModalOpen(true)}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
        {section === "library" && (
          <div className="space-y-12">
            {/* Editorial 2-Column Hero */}
            <section
              aria-labelledby="hero-heading"
              className="grid grid-cols-1 items-stretch gap-8 rounded-2xl border border-[#E5DFD3] bg-white p-6 sm:p-8 lg:grid-cols-12 dark:border-[#2C2924] dark:bg-[#1E1C19]"
            >
              <div className="flex flex-col justify-between space-y-6 lg:col-span-7">
                <div className="space-y-4">
                  <p className="text-xs font-medium text-[#78716C] dark:text-[#A8A29E]">
                    កម្មវិធីអាន និងស្តាប់អត្ថបទភាសាខ្មែរសម្រាប់គ្រប់វ័យ
                  </p>

                  <h1
                    id="hero-heading"
                    className="font-khmer-serif text-3xl font-bold leading-snug text-[#1C1917] sm:text-4xl dark:text-[#F5F2EB]"
                    style={{ textWrap: "balance" }}
                  >
                    អានអត្ថបទខ្មែរដោយរីករាយ និងស្តាប់សំឡេងច្បាស់លាស់តាមល្បឿនផ្ទាល់ខ្លួន
                  </h1>

                  <p className="max-w-xl text-base leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
                    រចនាឡើងយ៉ាងសាមញ្ញ និងងាយស្រួលប្រើប្រាស់សម្រាប់កុមារ សិស្សានុសិស្ស និងមនុស្សចាស់។ ដំណើរការអានសំឡេងខ្មែរដោយស្វ័យប្រវត្តិតាមរយៈ VoxCPM2 Khmer TTS រួមជាមួយស្ទីលសំឡេងពី KiriTTS អាចរក្សាទុកអត្ថបទចូលចិត្ត និងកំណត់ល្បឿនអានពី{" "}
                    <span className="font-mono-tabular font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                      0.50×
                    </span>{" "}
                    ដល់{" "}
                    <span className="font-mono-tabular font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                      2.00×
                    </span>
                    ។
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={handleListenFeatured}
                      className="inline-flex min-h-[48px] cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-lg bg-[#1E3A8A] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
                    >
                      <Play className="h-4 w-4 fill-current shrink-0" aria-hidden="true" />
                      <span>ចាប់ផ្តើមអាន និងស្តាប់</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSection("studio")}
                      className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] px-4 py-3 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB] dark:hover:bg-[#2A2621]"
                    >
                      <FileAudio className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>បង្កើតសំឡេង MP3 / WAV</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSection("drama")}
                      className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] px-4 py-3 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB] dark:hover:bg-[#2A2621]"
                    >
                      <Film className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>បញ្ចូលសំឡេងរឿងចិន</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSection("voices")}
                      className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] px-4 py-3 text-sm font-medium text-[#1C1917] transition-colors hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB] dark:hover:bg-[#2A2621]"
                    >
                      <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        សំឡេងបច្ចុប្បន្ន៖ {activeVoice?.khmerName || "ម៉ាលី"}
                      </span>
                    </button>
                  </div>

                  {/* Quick inline speed & voice summary */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#78716C] dark:text-[#A8A29E]">
                    <span>
                      ស្ទីលសំឡេង VoxCPM2 & KiriTTS៖{" "}
                      <span className="font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                        {voices.length} សំឡេង
                      </span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      ល្បឿនបច្ចុប្បន្ន៖{" "}
                      <span className="font-mono-tabular font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                        {preferences.speed.toFixed(2)}×
                      </span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      អត្ថបទចូលចិត្ត៖{" "}
                      <span className="font-mono-tabular font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                        {favoriteArticles.length}
                      </span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-[#E5DFD3] bg-[#F2EDE4] lg:col-span-5 dark:border-[#2C2924] dark:bg-[#2A2621]">
                <img
                  src="/src/assets/images/khmer_reading_sanctuary_1796497248208.jpg"
                  alt="បរិយាកាសអានសៀវភៅភាសាខ្មែរដ៏ស្ងប់ស្ងាត់"
                  referrerPolicy="no-referrer"
                  className="h-64 w-full object-cover lg:h-full"
                />
              </div>
            </section>

            {/* Quick Reading Comfort Bar right in Library */}
            <section
              aria-label="ការកំណត់ល្បឿន និងស្ទីលសំឡេងរហ័ស"
              className="flex flex-col justify-between gap-4 rounded-xl border border-[#E5DFD3] bg-[#F2EDE4]/60 p-4 sm:flex-row sm:items-center dark:border-[#2C2924] dark:bg-[#1E1C19]"
            >
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                  <SlidersHorizontal className="h-4 w-4 text-[#1E3A8A] dark:text-[#60A5FA]" aria-hidden="true" />
                  <span>កំណត់ល្បឿនអាន៖</span>
                  <span className="font-mono-tabular text-[#1E3A8A] dark:text-[#60A5FA]">
                    {preferences.speed.toFixed(2)}×
                  </span>
                </div>

                <input
                  aria-label="កំណត់ល្បឿនអាន"
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  value={preferences.speed}
                  onChange={(e) =>
                    setPreferences((prev) => ({
                      ...prev,
                      speed: parseFloat(e.target.value),
                    }))
                  }
                  className="speed-slider w-44 sm:w-52 bg-[#E5DFD3] dark:bg-[#36312B]"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {[0.75, 1.0, 1.25, 1.5].map((preset) => {
                  const active = Math.abs(preferences.speed - preset) < 0.03;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() =>
                        setPreferences((prev) => ({ ...prev, speed: preset }))
                      }
                      className={`min-h-[38px] cursor-pointer whitespace-nowrap rounded-lg px-3 py-1.5 font-mono-tabular text-xs font-medium transition-colors ${
                        active
                          ? "bg-[#1E3A8A] text-white dark:bg-[#2563EB]"
                          : "bg-white text-[#44403C] hover:bg-[#E8E0D3] dark:bg-[#2A2621] dark:text-[#D6D3D1]"
                      }`}
                    >
                      {preset.toFixed(2)}×
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Library Search & Category Filter */}
            <section aria-labelledby="library-heading" className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <h2
                    id="library-heading"
                    className="font-khmer-serif text-2xl font-bold text-[#1C1917] dark:text-[#F5F2EB]"
                  >
                    បណ្ណាល័យអត្ថបទភាសាខ្មែរ
                  </h2>
                  <p className="mt-1 text-sm text-[#57534E] dark:text-[#A8A29E]">
                    ជ្រើសរើសអត្ថបទខាងក្រោមដើម្បីអាន ឬស្តាប់សំឡេងច្បាស់ៗ។
                  </p>
                </div>

                <div className="relative w-full sm:w-72">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#78716C]"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="ស្វែងរកចំណងជើង ឬខ្លឹមសារ..."
                    aria-label="ស្វែងរកអត្ថបទ"
                    className="min-h-[42px] w-full rounded-lg border border-[#E5DFD3] bg-white py-2 pr-3.5 pl-10 text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus-visible:outline-2 focus-visible:outline-[#1E3A8A] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#F5F2EB]"
                  />
                </div>
              </div>

              {/* Interactive Category Filter Segmented Controls */}
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-[#F2EDE4] p-1.5 dark:bg-[#1E1C19]">
                {categories.map((cat) => {
                  const active = selectedCategory === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`min-h-[38px] cursor-pointer whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? "bg-white text-[#1C1917] shadow-sm dark:bg-[#2A2621] dark:text-[#F5F2EB]"
                          : "text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB]"
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>

              {filteredArticles.length === 0 ? (
                <div className="rounded-xl border border-[#E5DFD3] bg-white p-10 text-center space-y-3 dark:border-[#2C2924] dark:bg-[#1E1C19]">
                  <BookOpen
                    className="mx-auto h-8 w-8 text-[#A8A29E]"
                    aria-hidden="true"
                  />
                  <p className="text-base font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                    រកមិនឃើញអត្ថបទដែលត្រូវនឹងការស្វែងរកទេ
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedCategory("ទាំងអស់");
                    }}
                    className="cursor-pointer text-sm font-semibold text-[#1E3A8A] hover:underline dark:text-[#60A5FA]"
                  >
                    បង្ហាញអត្ថបទទាំងអស់វិញ
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {filteredArticles.map((article) => (
                    <ArticleCard
                      key={article.id}
                      article={article}
                      isFavorite={favoriteIds.includes(article.id)}
                      onOpenArticle={handleOpenArticle}
                      onToggleFavorite={handleToggleFavorite}
                      onDeleteCustom={
                        article.isCustom ? handleDeleteCustomArticle : undefined
                      }
                    />
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {section === "studio" && (
          <SmartAudioStudio
            voices={voices}
            selectedVoiceId={preferences.voiceId}
            speed={preferences.speed}
            onSelectVoice={handleSelectVoice}
            onChangeSpeed={(speed) =>
              setPreferences((prev) => ({ ...prev, speed }))
            }
            onSaveAsArticle={(articleTitle, articleContent) => {
              const id = `studio-${Date.now()}`;
              const newArticle: KhmerArticle = {
                id,
                title: articleTitle,
                subtitle: articleContent.slice(0, 90) + (articleContent.length > 90 ? "..." : ""),
                category: "ផ្ទាល់ខ្លួន",
                audienceKh: "អ្នកប្រើប្រាស់គ្រប់វ័យ",
                readingMinutes: Math.max(1, Math.ceil(articleContent.length / 650)),
                authorOrSource: "បង្កើតពីស្ទូឌីយោ",
                content: articleContent,
                isCustom: true,
                createdAt: new Date().toISOString(),
              };
              setCustomArticles((prev) => [newArticle, ...prev]);
              setFavoriteIds((prev) => (prev.includes(id) ? prev : [id, ...prev]));
            }}
          />
        )}

        {section === "drama" && (
          <ChineseDramaDubStudio
            voices={voices}
            defaultVoiceId={preferences.voiceId}
          />
        )}

        {section === "favorites" && (
          <section aria-labelledby="favorites-heading" className="space-y-6">
            <div className="flex flex-col justify-between gap-4 border-b border-[#E5DFD3] pb-5 sm:flex-row sm:items-end dark:border-[#2C2924]">
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#78716C] dark:text-[#A8A29E]">
                  បណ្តុំអត្ថបទផ្ទាល់ខ្លួន
                </p>
                <h1
                  id="favorites-heading"
                  className="font-khmer-serif text-2xl font-bold text-[#1C1917] sm:text-3xl dark:text-[#F5F2EB]"
                >
                  អត្ថបទដែលអ្នកចូលចិត្ត
                </h1>
                <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
                  អត្ថបទទាំងអស់ដែលអ្នកបានរក្សាទុក ត្រូវបានរក្សាទុកដោយសុវត្ថិភាពសម្រាប់ការបើកអាន និងស្តាប់ឡើងវិញគ្រប់ពេល។
                </p>
              </div>

              <span className="font-mono-tabular text-sm font-medium text-[#57534E] dark:text-[#A8A29E]">
                សរុប {favoriteArticles.length} អត្ថបទ
              </span>
            </div>

            {favoriteArticles.length === 0 ? (
              <div className="rounded-xl border border-[#E5DFD3] bg-white p-12 text-center space-y-4 dark:border-[#2C2924] dark:bg-[#1E1C19]">
                <Heart
                  className="mx-auto h-10 w-10 text-[#B45309] opacity-80"
                  aria-hidden="true"
                />
                <div className="space-y-1.5">
                  <h2 className="font-khmer-serif text-xl font-bold text-[#1C1917] dark:text-[#F5F2EB]">
                    មិនទាន់មានអត្ថបទចូលចិត្តនៅឡើយទេ
                  </h2>
                  <p className="mx-auto max-w-md text-sm text-[#57534E] dark:text-[#A8A29E]">
                    សូមចុចប៊ូតុង «រក្សាទុក» នៅលើអត្ថបទណាមួយក្នុងបណ្ណាល័យ ឬបញ្ចូលអត្ថបទថ្មីរបស់អ្នកផ្ទាល់។
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setSection("library")}
                    className="min-h-[42px] cursor-pointer rounded-lg bg-[#1E3A8A] px-5 py-2 text-sm font-semibold text-white hover:bg-[#1E40AF]"
                  >
                    ទៅកាន់បណ្ណាល័យ
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(true)}
                    className="min-h-[42px] cursor-pointer rounded-lg border border-[#E5DFD3] bg-transparent px-4 py-2 text-sm font-medium text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:text-[#F5F2EB] dark:hover:bg-[#2A2621]"
                  >
                    បញ្ចូលអត្ថបទថ្មី
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {favoriteArticles.map((article) => (
                  <ArticleCard
                    key={article.id}
                    article={article}
                    isFavorite={true}
                    onOpenArticle={handleOpenArticle}
                    onToggleFavorite={handleToggleFavorite}
                    onDeleteCustom={
                      article.isCustom ? handleDeleteCustomArticle : undefined
                    }
                  />
                ))}
              </div>
            )}
          </section>
        )}

        {section === "voices" && (
          <VoiceStylePanel
            voices={voices}
            selectedVoiceId={preferences.voiceId}
            previewingVoiceId={audioPlayer.previewingVoiceId}
            syncedFromUrl={syncedFromUrl}
            voxcpmRepoUrl={voxcpmRepoUrl}
            lastSyncedAt={lastSyncedAt}
            syncMode={syncMode}
            kiriApiConfigured={kiriApiConfigured}
            isRefreshing={isRefreshingVoices}
            error={audioPlayer.error}
            onSelectVoice={handleSelectVoice}
            onPreviewVoice={(v) => void audioPlayer.previewVoice(v)}
            onRefreshVoices={() => void fetchKiriVoices(true)}
          />
        )}

        {section === "reader" && activeArticle && (
          <ArticleReaderView
            article={activeArticle}
            sentences={activeSentences}
            isFavorite={favoriteIds.includes(activeArticle.id)}
            voices={voices}
            selectedVoiceId={preferences.voiceId}
            speed={preferences.speed}
            fontSize={preferences.fontSize}
            fontStyle={preferences.fontStyle}
            darkMode={preferences.darkMode}
            isPlaying={audioPlayer.isPlaying}
            isLoading={audioPlayer.isLoading}
            isBrowserSpeechActive={audioPlayer.isBrowserSpeechActive}
            currentSentenceIndex={audioPlayer.currentSentenceIndex}
            error={audioPlayer.error}
            onBack={() => setSection("library")}
            onToggleFavorite={handleToggleFavorite}
            onDeleteCustom={
              activeArticle.isCustom ? handleDeleteCustomArticle : undefined
            }
            onSelectVoice={handleSelectVoice}
            onChangeSpeed={(speed) =>
              setPreferences((prev) => ({ ...prev, speed }))
            }
            onChangeFontSize={(fontSize: FontSizeOption) =>
              setPreferences((prev) => ({ ...prev, fontSize }))
            }
            onChangeFontStyle={(fontStyle: FontStyleOption) =>
              setPreferences((prev) => ({ ...prev, fontStyle }))
            }
            onToggleDarkMode={() =>
              setPreferences((prev) => ({ ...prev, darkMode: !prev.darkMode }))
            }
            onTogglePlayPause={audioPlayer.togglePlayPause}
            onPlaySentence={(idx) => void audioPlayer.playFrom(idx)}
            onPlayBrowserSpeech={(idx) => audioPlayer.playViaBrowserSpeech(idx)}
            onPrevSentence={audioPlayer.prevSentence}
            onNextSentence={audioPlayer.nextSentence}
            onStop={audioPlayer.stop}
            onOpenVoiceCatalog={() => setSection("voices")}
          />
        )}
      </main>

      <footer className="border-t border-[#E5DFD3] bg-[#F2EDE4]/40 py-6 dark:border-[#2C2924] dark:bg-[#141311]">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-4 text-xs text-[#78716C] sm:flex-row sm:px-6 dark:text-[#A8A29E]">
          <p>រស្មីអាន — កម្មវិធីអាន និងស្តាប់អត្ថបទភាសាខ្មែរសម្រាប់គ្រប់វ័យ</p>
          <div className="flex items-center gap-4">
            <a
              href={voxcpmRepoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#1C1917] hover:underline dark:hover:text-[#F5F2EB]"
            >
              VoxCPM2 Khmer TTS
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="https://www.kiritts.com/dashboard"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#1C1917] hover:underline dark:hover:text-[#F5F2EB]"
            >
              ស្ទីលសំឡេងយោងតាម KiriTTS
            </a>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() =>
                setPreferences((prev) => ({ ...prev, darkMode: !prev.darkMode }))
              }
              className="cursor-pointer hover:text-[#1C1917] hover:underline dark:hover:text-[#F5F2EB]"
            >
              {preferences.darkMode ? "របៀបពន្លឺថ្ងៃ" : "របៀបអានពេលយប់"}
            </button>
          </div>
        </div>
      </footer>

      <CustomArticleModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSaveArticle={handleSaveCustomArticle}
      />
    </div>
  );
}
