import {
  AlertCircle,
  Check,
  Download,
  Film,
  Languages,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Subtitles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CHINESE_DRAMA_SAMPLE_SCENES } from "../data/dramaSamples";
import {
  DramaCastMember,
  DramaDialogueLine,
  DramaSampleScene,
  DramaVideoExportResult,
  KiriVoiceStyle,
  StudioProgressEvent,
  SubtitleAnimationMode,
  SubtitleBackdropStyle,
  SubtitleSettings,
  SubtitleStylePreset,
  VideoCanvasMode,
  VocalRemovalMode,
} from "../types";
import {
  analyzeDramaCastVoices,
  exportDubbedDramaVideo,
  extractCleanDramaBgm,
  synthesizeAllDramaLines,
  synthesizeDramaLine,
  translateDramaWithGemini,
  triggerDramaExportDownload,
  triggerTextFileDownload,
  uploadDramaVideo,
} from "../utils/dramaApi";
import {
  buildAssPopSubtitles,
  buildSrtSubtitles,
  computeWordTimings,
  describeVideoAspect,
  paginateWordsForScreen,
  rebaseWordTimings,
  resolveTargetVideoCanvas,
} from "../utils/khmerWordTiming";
import { base64ToBlobUrl, formatFileSize } from "../utils/studioExport";

interface ChineseDramaDubStudioProps {
  voices: KiriVoiceStyle[];
  defaultVoiceId: string;
}

type StudioPanelTab = "dialogue" | "translate" | "subtitle";

const DEFAULT_SUBTITLE_SETTINGS: SubtitleSettings = {
  preset: "gold_pop",
  animation: "pop",
  fontSize: 30,
  position: "bottom",
  showSpeakerName: true,
  showChineseSub: false,
  fontStyle: "sans",
  showBackdrop: true,
  backdropStyle: "dark_glass",
  maxWordsOnScreen: 4,
};

const SUBTITLE_PRESETS: Array<{
  id: SubtitleStylePreset;
  labelKh: string;
  activeColorClass: string;
  swatchHex: string;
}> = [
  {
    id: "gold_pop",
    labelKh: "មាសរឿងភាគ",
    activeColorClass: "text-[#FACC15]",
    swatchHex: "#FACC15",
  },
  {
    id: "cinema_white",
    labelKh: "សបុរាណ",
    activeColorClass: "text-white",
    swatchHex: "#FFFFFF",
  },
  {
    id: "jade_glow",
    labelKh: "បៃតងត្បូង",
    activeColorClass: "text-[#34D399]",
    swatchHex: "#34D399",
  },
  {
    id: "imperial_crimson",
    labelKh: "ក្រហមរាជវាំង",
    activeColorClass: "text-[#FB7185]",
    swatchHex: "#FB7185",
  },
];

const BACKDROP_STYLES: Array<{
  id: SubtitleBackdropStyle;
  labelKh: string;
  boxClass: string;
  swatchClass: string;
}> = [
  {
    id: "dark_glass",
    labelKh: "ខ្មៅស្រអាប់",
    boxClass: "bg-black/60 backdrop-blur-xs border border-white/10",
    swatchClass: "bg-black/70",
  },
  {
    id: "solid_black",
    labelKh: "ខ្មៅច្បាស់",
    boxClass: "bg-black/90 border border-white/15",
    swatchClass: "bg-black",
  },
  {
    id: "midnight_indigo",
    labelKh: "ខៀវរាត្រី",
    boxClass: "bg-[#0F172A]/85 backdrop-blur-xs border border-[#93C5FD]/25",
    swatchClass: "bg-[#0F172A]",
  },
  {
    id: "imperial_crimson",
    labelKh: "ក្រហមរាជវាំង",
    boxClass: "bg-[#450A0A]/85 backdrop-blur-xs border border-[#FCA5A5]/25",
    swatchClass: "bg-[#450A0A]",
  },
  {
    id: "amber_gold",
    labelKh: "មាសចាស់",
    boxClass: "bg-[#451A03]/85 backdrop-blur-xs border border-[#FCD34D]/25",
    swatchClass: "bg-[#451A03]",
  },
];

const SCREEN_LENGTH_OPTIONS: Array<{ value: 4 | 6 | 12; labelKh: string }> = [
  { value: 4, labelKh: "ខ្លី (៣–៤ ពាក្យ)" },
  { value: 6, labelKh: "មធ្យម (៥–៦ ពាក្យ)" },
  { value: 12, labelKh: "ប្រយោគពេញ" },
];

const ANIMATION_MODES: Array<{ id: SubtitleAnimationMode; labelKh: string }> = [
  { id: "pop", labelKh: "លោតតាមពាក្យ" },
  { id: "karaoke", labelKh: "ភ្លឺរត់តាមពាក្យ" },
  { id: "reveal", labelKh: "លេចចេញម្តងមួយពាក្យ" },
];

const VIDEO_CANVAS_OPTIONS: Array<{
  id: VideoCanvasMode;
  shortLabelKh: string;
  labelKh: string;
}> = [
  { id: "auto", shortLabelKh: "ស្វ័យប្រវត្តិ (ដើម)", labelKh: "តាមវីដេអូដើម (ស្វ័យប្រវត្តិ)" },
  { id: "16:9", shortLabelKh: "16:9 ផ្តេក", labelKh: "16:9 · ផ្តេក" },
  { id: "9:16", shortLabelKh: "9:16 បញ្ឈរ", labelKh: "9:16 · បញ្ឈរ" },
  { id: "1:1", shortLabelKh: "1:1 ការ៉េ", labelKh: "1:1 · ការ៉េ" },
  { id: "4:5", shortLabelKh: "4:5 បញ្ឈរខ្លី", labelKh: "4:5 · បញ្ឈរខ្លី" },
  { id: "4:3", shortLabelKh: "4:3 បុរាណ", labelKh: "4:3 · បុរាណ" },
];

const SAMPLE_CHINESE_SRT_STARTER = `1
00:00:00,500 --> 00:00:04,500
你为什么一直瞒着我这件事？

2
00:00:05,000 --> 00:00:09,200
我不是故意隐瞒，只是不想让你为我担心。

3
00:00:09,800 --> 00:00:14,500
无论发生什么，我们都应该一起面对。`;

function formatTimecode(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return "00:00.0";
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return `${String(mins).padStart(2, "0")}:${rem.toFixed(1).padStart(4, "0")}`;
}

function pickDefaultVoiceForGender(
  voices: KiriVoiceStyle[],
  gender: "Female" | "Male",
  fallbackId: string
): string {
  const preferredOrder =
    gender === "Female"
      ? ["maly", "nita", "neary", "phanin", "soklin", "bosba"]
      : ["bora", "dara", "chanda", "arun", "sophon", "oudom"];

  for (const candidate of preferredOrder) {
    if (voices.some((v) => v.id === candidate)) return candidate;
  }
  const byGender = voices.find((v) => v.gender === gender && !v.isEnglish);
  return byGender?.id || fallbackId || voices[0]?.id || "maly";
}

export function ChineseDramaDubStudio({
  voices,
  defaultVoiceId,
}: ChineseDramaDubStudioProps) {
  const [selectedSample, setSelectedSample] = useState<DramaSampleScene>(
    CHINESE_DRAMA_SAMPLE_SCENES[0]
  );
  const [uploadedVideo, setUploadedVideo] = useState<{
    videoId: string;
    videoUrl: string;
    fileName: string;
    durationSec: number;
    hasAudio: boolean;
  } | null>(null);

  const [projectTitle, setProjectTitle] = useState<string>(
    CHINESE_DRAMA_SAMPLE_SCENES[0].titleKh
  );
  const [cast, setCast] = useState<DramaCastMember[]>(
    CHINESE_DRAMA_SAMPLE_SCENES[0].cast
  );
  const [lines, setLines] = useState<DramaDialogueLine[]>(
    CHINESE_DRAMA_SAMPLE_SCENES[0].lines
  );

  const [activeTab, setActiveTab] = useState<StudioPanelTab>("dialogue");
  const [subtitleSettings, setSubtitleSettings] = useState<SubtitleSettings>(
    DEFAULT_SUBTITLE_SETTINGS
  );

  // Video & Audio playback states
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [videoDuration, setVideoDuration] = useState<number>(
    CHINESE_DRAMA_SAMPLE_SCENES[0].durationSec
  );
  const [sourceVideoSize, setSourceVideoSize] = useState<{
    width: number;
    height: number;
  }>({ width: 1280, height: 720 });
  const [canvasMode, setCanvasMode] = useState<VideoCanvasMode>("auto");
  const [stageShortSidePx, setStageShortSidePx] = useState<number>(400);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [originalAudioVolume, setOriginalAudioVolume] = useState<number>(0.45);
  const [vocalRemovalMode, setVocalRemovalMode] = useState<VocalRemovalMode>("balanced");
  const [dubAudioVolume, setDubAudioVolume] = useState<number>(1.0);

  // Male / Female default voice preferences & character analysis states
  const [femaleDefaultVoiceId, setFemaleDefaultVoiceId] = useState<string>(() =>
    pickDefaultVoiceForGender(voices, "Female", defaultVoiceId)
  );
  const [maleDefaultVoiceId, setMaleDefaultVoiceId] = useState<string>(() =>
    pickDefaultVoiceForGender(voices, "Male", defaultVoiceId)
  );
  const [useConfiguredCastForAi, setUseConfiguredCastForAi] = useState<boolean>(true);
  const [isAnalyzingCast, setIsAnalyzingCast] = useState<boolean>(false);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);

  // Clean BGM extraction state
  const [bgmTrack, setBgmTrack] = useState<{
    bgmUrl: string;
    isStereoMusic: boolean;
    isSilentAudio?: boolean;
  } | null>(null);
  const [isExtractingBgm, setIsExtractingBgm] = useState<boolean>(false);

  // Operations state
  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [chineseScriptInput, setChineseScriptInput] = useState<string>(
    SAMPLE_CHINESE_SRT_STARTER
  );
  const [synthesizingLineId, setSynthesizingLineId] = useState<string | null>(null);
  const [isBatchSynthesizing, setIsBatchSynthesizing] = useState<boolean>(false);
  const [batchProgress, setBatchProgress] = useState<StudioProgressEvent | null>(null);
  const [isExportingVideo, setIsExportingVideo] = useState<boolean>(false);
  const [exportResult, setExportResult] = useState<DramaVideoExportResult | null>(null);
  const [downloadingExt, setDownloadingExt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const stageFrameRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dubAudioRef = useRef<HTMLAudioElement | null>(null);
  const bgmAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const lineBlobMapRef = useRef<Map<string, string>>(new Map());
  const activeAudioLineIdRef = useRef<string | null>(null);
  const blobUrlsToRevokeRef = useRef<string[]>([]);

  const activeVideoSrc = uploadedVideo
    ? uploadedVideo.videoUrl
    : `/api/drama/sample-video/${selectedSample.id}`;

  const posterSrc = uploadedVideo ? undefined : selectedSample.backdropUrl;

  const sourceAspect = useMemo(
    () => describeVideoAspect(sourceVideoSize.width, sourceVideoSize.height),
    [sourceVideoSize]
  );

  const targetCanvas = useMemo(
    () =>
      resolveTargetVideoCanvas(
        sourceVideoSize.width,
        sourceVideoSize.height,
        canvasMode
      ),
    [sourceVideoSize, canvasMode]
  );

  const previewFontSizePx = useMemo(() => {
    const scale = Math.max(0.6, Math.min(1.18, stageShortSidePx / 400));
    const portraitFactor = targetCanvas.isPortrait ? 0.88 : 1;
    return Math.max(15, Math.round(subtitleSettings.fontSize * scale * portraitFactor));
  }, [stageShortSidePx, subtitleSettings.fontSize, targetCanvas.isPortrait]);

  // Track rendered video stage size so subtitle typography stays balanced across portrait/landscape ratios
  useEffect(() => {
    const el = stageFrameRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const shortSide = Math.min(rect.width, rect.height);
      if (Number.isFinite(shortSide) && shortSide > 40) {
        setStageShortSidePx(shortSide);
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [targetCanvas.width, targetCanvas.height]);

  const dubbedCount = useMemo(
    () => lines.filter((l) => Boolean(l.audioBase64)).length,
    [lines]
  );

  const khmerFemaleVoices = useMemo(
    () => voices.filter((v) => !v.isEnglish && v.gender === "Female"),
    [voices]
  );
  const khmerMaleVoices = useMemo(
    () => voices.filter((v) => !v.isEnglish && v.gender === "Male"),
    [voices]
  );

  // Sync Male/Female base defaults once the full voice catalog finishes loading
  useEffect(() => {
    if (
      khmerFemaleVoices.length > 0 &&
      !khmerFemaleVoices.some((v) => v.id === femaleDefaultVoiceId)
    ) {
      setFemaleDefaultVoiceId(
        pickDefaultVoiceForGender(voices, "Female", defaultVoiceId)
      );
    }
    if (
      khmerMaleVoices.length > 0 &&
      !khmerMaleVoices.some((v) => v.id === maleDefaultVoiceId)
    ) {
      setMaleDefaultVoiceId(
        pickDefaultVoiceForGender(voices, "Male", defaultVoiceId)
      );
    }
  }, [
    voices,
    khmerFemaleVoices,
    khmerMaleVoices,
    femaleDefaultVoiceId,
    maleDefaultVoiceId,
    defaultVoiceId,
  ]);

  const useCleanBgmPreview = Boolean(
    uploadedVideo?.hasAudio &&
      vocalRemovalMode !== "off" &&
      bgmTrack?.bgmUrl &&
      !bgmTrack.isSilentAudio
  );

  // Clean up blob URLs and audio elements on unmount
  useEffect(() => {
    return () => {
      if (dubAudioRef.current) {
        dubAudioRef.current.pause();
        dubAudioRef.current.removeAttribute("src");
        dubAudioRef.current = null;
      }
      if (bgmAudioRef.current) {
        bgmAudioRef.current.pause();
        bgmAudioRef.current.removeAttribute("src");
        bgmAudioRef.current = null;
      }
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current.removeAttribute("src");
        previewAudioRef.current = null;
      }
      blobUrlsToRevokeRef.current.forEach((u) => URL.revokeObjectURL(u));
      blobUrlsToRevokeRef.current = [];
      lineBlobMapRef.current.clear();
    };
  }, []);

  const lineCueSignature = useMemo(
    () =>
      lines
        .map((l) => `${l.startSec.toFixed(1)}-${l.endSec.toFixed(1)}`)
        .join(","),
    [lines]
  );

  // Automatically extract clean BGM-only track for uploaded videos when vocal removal is enabled
  useEffect(() => {
    if (!uploadedVideo?.videoId || !uploadedVideo.hasAudio || vocalRemovalMode === "off") {
      setBgmTrack(null);
      setIsExtractingBgm(false);
      if (bgmAudioRef.current && !bgmAudioRef.current.paused) {
        bgmAudioRef.current.pause();
      }
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setIsExtractingBgm(true);
      try {
        const res = await extractCleanDramaBgm({
          videoId: uploadedVideo.videoId,
          mode: vocalRemovalMode,
          lines: lines.map((l) => ({ startSec: l.startSec, endSec: l.endSec })),
        });
        if (!cancelled) {
          setBgmTrack({
            bgmUrl: res.bgmUrl,
            isStereoMusic: res.isStereoMusic,
            isSilentAudio: res.isSilentAudio,
          });
        }
      } catch {
        if (!cancelled) {
          setBgmTrack(null);
        }
      } finally {
        if (!cancelled) {
          setIsExtractingBgm(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [uploadedVideo?.videoId, uploadedVideo?.hasAudio, vocalRemovalMode, lineCueSignature]);

  // Attach extracted clean BGM URL to bgmAudioRef
  useEffect(() => {
    if (!bgmTrack?.bgmUrl || vocalRemovalMode === "off") {
      if (bgmAudioRef.current) {
        bgmAudioRef.current.pause();
        bgmAudioRef.current.removeAttribute("src");
      }
      return;
    }
    if (!bgmAudioRef.current) {
      const el = new Audio();
      el.preload = "auto";
      bgmAudioRef.current = el;
    }
    if (bgmAudioRef.current.src !== new URL(bgmTrack.bgmUrl, window.location.origin).href) {
      bgmAudioRef.current.src = bgmTrack.bgmUrl;
      bgmAudioRef.current.load();
    }
  }, [bgmTrack?.bgmUrl, vocalRemovalMode]);

  // Build / refresh audio blob URLs whenever line audioBase64 updates
  useEffect(() => {
    for (const line of lines) {
      const cacheKey = `${line.id}::${line.audioBase64?.slice(0, 32) || ""}`;
      if (line.audioBase64 && !lineBlobMapRef.current.has(cacheKey)) {
        const url = base64ToBlobUrl(
          line.audioBase64,
          line.audioMimeType || "audio/mpeg"
        );
        blobUrlsToRevokeRef.current.push(url);
        lineBlobMapRef.current.set(cacheKey, url);
      }
    }
  }, [lines]);

  const getDubAudioElement = useCallback((): HTMLAudioElement => {
    if (!dubAudioRef.current) {
      const el = new Audio();
      el.preload = "auto";
      dubAudioRef.current = el;
    }
    return dubAudioRef.current;
  }, []);

  const getLineBlobUrl = useCallback((line: DramaDialogueLine): string | null => {
    if (!line.audioBase64) return null;
    const cacheKey = `${line.id}::${line.audioBase64.slice(0, 32)}`;
    return lineBlobMapRef.current.get(cacheKey) || null;
  }, []);

  // Keep video volume, clean BGM audio & playbackRate synced
  useEffect(() => {
    const vid = videoRef.current;
    if (vid) {
      if (useCleanBgmPreview) {
        vid.volume = 0;
        vid.muted = true;
      } else {
        vid.volume = originalAudioVolume;
        vid.muted = originalAudioVolume <= 0.01;
      }
      vid.playbackRate = playbackSpeed;
    }
    const bgm = bgmAudioRef.current;
    if (bgm) {
      bgm.volume = originalAudioVolume;
      bgm.muted = !useCleanBgmPreview || originalAudioVolume <= 0.01;
      bgm.playbackRate = playbackSpeed;
    }
    const dub = dubAudioRef.current;
    if (dub) {
      dub.volume = dubAudioVolume;
      dub.playbackRate = playbackSpeed;
    }
  }, [originalAudioVolume, dubAudioVolume, playbackSpeed, useCleanBgmPreview]);

  // Synchronize clean BGM track playback with video currentTime
  const syncBgmAudioToTime = useCallback(
    (timeSec: number, playing: boolean) => {
      const bgm = bgmAudioRef.current;
      if (!bgm) return;
      bgm.volume = originalAudioVolume;
      bgm.playbackRate = playbackSpeed;

      if (!useCleanBgmPreview || !playing || originalAudioVolume <= 0.01) {
        if (!bgm.paused) bgm.pause();
        return;
      }

      if (Math.abs(bgm.currentTime - timeSec) > 0.25) {
        bgm.currentTime = Math.max(0, timeSec);
      }
      if (bgm.paused) {
        const p = bgm.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
    },
    [originalAudioVolume, playbackSpeed, useCleanBgmPreview]
  );

  // Synchronize dubbed Khmer audio playback with video currentTime
  const syncDubAudioToTime = useCallback(
    (timeSec: number, playing: boolean) => {
      const dub = getDubAudioElement();
      dub.volume = dubAudioVolume;
      dub.playbackRate = playbackSpeed;

      if (!playing) {
        if (!dub.paused) dub.pause();
        return;
      }

      const activeLine = lines.find((line) => {
        const effectiveEnd = Math.max(
          line.endSec,
          line.startSec + (line.audioDurationSec || 0)
        );
        return timeSec >= line.startSec && timeSec <= effectiveEnd;
      });

      if (!activeLine || !activeLine.audioBase64) {
        if (!dub.paused) dub.pause();
        activeAudioLineIdRef.current = null;
        return;
      }

      const blobUrl = getLineBlobUrl(activeLine);
      if (!blobUrl) return;

      const offsetSec = Math.max(0, timeSec - activeLine.startSec);
      const lineAudioDur = activeLine.audioDurationSec || activeLine.endSec - activeLine.startSec;
      if (offsetSec >= Math.max(0.2, lineAudioDur - 0.05)) {
        if (!dub.paused) dub.pause();
        return;
      }

      if (activeAudioLineIdRef.current !== activeLine.id || dub.src !== blobUrl) {
        activeAudioLineIdRef.current = activeLine.id;
        dub.src = blobUrl;
        dub.currentTime = offsetSec;
        const p = dub.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } else if (dub.paused) {
        if (Math.abs(dub.currentTime - offsetSec) > 0.25) {
          dub.currentTime = offsetSec;
        }
        const p = dub.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } else if (Math.abs(dub.currentTime - offsetSec) > 0.45) {
        dub.currentTime = offsetSec;
      }
    },
    [dubAudioVolume, getDubAudioElement, getLineBlobUrl, lines, playbackSpeed]
  );

  // High-frequency animation loop during playback for ultra-responsive word popping & audio sync
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;

    const tick = () => {
      const vid = videoRef.current;
      if (vid) {
        const t = vid.currentTime;
        const activePlay = !vid.paused && !vid.ended;
        setCurrentTime(t);
        syncDubAudioToTime(t, activePlay);
        syncBgmAudioToTime(t, activePlay);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, syncDubAudioToTime, syncBgmAudioToTime]);

  const handleSelectSampleScene = (scene: DramaSampleScene) => {
    const vid = videoRef.current;
    if (vid && !vid.paused) vid.pause();
    const dub = dubAudioRef.current;
    if (dub && !dub.paused) dub.pause();
    const bgm = bgmAudioRef.current;
    if (bgm && !bgm.paused) bgm.pause();
    activeAudioLineIdRef.current = null;

    setIsPlaying(false);
    setCurrentTime(0);
    setUploadedVideo(null);
    setBgmTrack(null);
    setSourceVideoSize({ width: 1280, height: 720 });
    setCanvasMode("auto");
    setSelectedSample(scene);
    setProjectTitle(scene.titleKh);
    setCast(scene.cast);
    setLines(scene.lines);
    setVideoDuration(scene.durationSec);
    setExportResult(null);
    setError(null);
    setStatusNotice(null);
  };

  const handleTogglePlayPause = async () => {
    const vid = videoRef.current;
    if (!vid) return;
    setError(null);

    if (!vid.paused) {
      vid.pause();
      setIsPlaying(false);
      syncDubAudioToTime(vid.currentTime, false);
      syncBgmAudioToTime(vid.currentTime, false);
      return;
    }

    // Prime audio elements on user click
    const dub = getDubAudioElement();
    dub.volume = dubAudioVolume;
    try {
      await vid.play();
      setIsPlaying(true);
      syncDubAudioToTime(vid.currentTime, true);
      syncBgmAudioToTime(vid.currentTime, true);
    } catch {
      setIsPlaying(false);
      setError("មិនអាចចាក់វីដេអូបានទេ។ សូមព្យាយាមចុចម្តងទៀត។");
    }
  };

  const handleSeekTo = (targetSec: number) => {
    const clamped = Math.max(0, Math.min(videoDuration || 20, targetSec));
    const vid = videoRef.current;
    if (vid) {
      vid.currentTime = clamped;
    }
    setCurrentTime(clamped);
    activeAudioLineIdRef.current = null;
    syncDubAudioToTime(clamped, isPlaying);
    syncBgmAudioToTime(clamped, isPlaying);
  };

  const handleToggleVocalRemoval = () => {
    setExportResult(null);
    setVocalRemovalMode((prev) => {
      const next: VocalRemovalMode = prev === "off" ? "balanced" : "off";
      if (next !== "off" && originalAudioVolume <= 0.15) {
        setOriginalAudioVolume(0.45);
      }
      return next;
    });
  };

  const handleUploadFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    setError(null);
    setStatusNotice(null);
    setExportResult(null);
    setIsUploading(true);

    try {
      const info = await uploadDramaVideo(file);
      const vid = videoRef.current;
      if (vid && !vid.paused) vid.pause();
      setIsPlaying(false);
      setCurrentTime(0);

      const baseTitle = file.name.replace(/\.[^.]+$/, "") || "រឿងភាគចិនបញ្ចូលសំឡេងខ្មែរ";
      const detectedWidth = info.width > 0 ? info.width : 1280;
      const detectedHeight = info.height > 0 ? info.height : 720;
      const detectedAspect = describeVideoAspect(detectedWidth, detectedHeight);

      setUploadedVideo({
        videoId: info.videoId,
        videoUrl: info.videoUrl,
        fileName: file.name,
        durationSec: info.durationSeconds,
        hasAudio: info.hasAudio,
      });
      setSourceVideoSize({ width: detectedWidth, height: detectedHeight });
      setCanvasMode("auto");
      setProjectTitle(baseTitle);
      setVideoDuration(info.durationSeconds);

      const femaleVoice = pickDefaultVoiceForGender(voices, "Female", defaultVoiceId);
      const maleVoice = pickDefaultVoiceForGender(voices, "Male", defaultVoiceId);
      setCast([
        { id: "female_lead", nameKh: "តួស្រី", gender: "Female", voiceId: femaleVoice },
        { id: "male_lead", nameKh: "តួប្រុស", gender: "Male", voiceId: maleVoice },
      ]);
      setLines([
        {
          id: `line-${Date.now()}`,
          speakerId: "female_lead",
          speakerNameKh: "តួស្រី",
          voiceId: femaleVoice,
          chineseText: "",
          khmerText: "សួស្តី! ចុច «បកប្រែដោយ AI» ដើម្បីទាញយកបន្ទាត់និយាយពីវីដេអូនេះដោយស្វ័យប្រវត្តិ។",
          startSec: 0.4,
          endSec: Math.min(4.8, info.durationSeconds),
          words: computeWordTimings(
            "សួស្តី! ចុច «បកប្រែដោយ AI» ដើម្បីទាញយកបន្ទាត់និយាយពីវីដេអូនេះដោយស្វ័យប្រវត្តិ។",
            0.4,
            Math.min(4.4, info.durationSeconds)
          ),
        },
      ]);
      setActiveTab("translate");
      setStatusNotice(
        `បានផ្ទុកវីដេអូ «${file.name}» រួចរាល់ (${formatTimecode(info.durationSeconds)} · ទម្រង់ដើម ${detectedAspect.ratioLabel} ${detectedAspect.orientationKh})។`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "មិនអាចផ្ទុកវីដេអូបានទេ។");
    } finally {
      setIsUploading(false);
    }
  };

  const handleAiTranslate = async (mode: "video" | "script") => {
    setError(null);
    setStatusNotice(null);
    setExportResult(null);
    setIsTranslating(true);

    try {
      const payload = {
        ...(mode === "video" && uploadedVideo
          ? { videoId: uploadedVideo.videoId }
          : { chineseScript: chineseScriptInput }),
        castPreferences: useConfiguredCastForAi ? cast : undefined,
        femaleDefaultVoiceId,
        maleDefaultVoiceId,
      };

      const translated = await translateDramaWithGemini(payload);
      if (translated.length === 0) {
        throw new Error("មិនអាចរកឃើញបន្ទាត់សន្ទនាសម្រាប់បកប្រែទេ។");
      }

      const castMap = new Map<string, DramaCastMember>();
      const newLines: DramaDialogueLine[] = translated.map((item, idx) => {
        const spId = item.speakerId || `speaker_${idx % 2}`;
        if (!castMap.has(spId)) {
          const matchedConfigured = useConfiguredCastForAi
            ? cast.find((c) => c.id === spId)
            : undefined;
          const fallbackGenderVoice =
            item.speakerGender === "Female" ? femaleDefaultVoiceId : maleDefaultVoiceId;
          const voiceId =
            matchedConfigured?.voiceId ||
            item.recommendedVoiceId ||
            fallbackGenderVoice ||
            pickDefaultVoiceForGender(voices, item.speakerGender, defaultVoiceId);

          castMap.set(spId, {
            id: spId,
            nameKh: matchedConfigured?.nameKh || item.speakerNameKh,
            gender: matchedConfigured?.gender || item.speakerGender,
            voiceId,
            toneKh: item.speakerToneKh || undefined,
          });
        }
        const member = castMap.get(spId)!;
        return {
          id: `ai-${Date.now()}-${idx}`,
          speakerId: member.id,
          speakerNameKh: member.nameKh,
          voiceId: member.voiceId,
          chineseText: item.chineseText,
          khmerText: item.khmerText,
          startSec: item.startSec,
          endSec: item.endSec,
          words: computeWordTimings(
            item.khmerText,
            item.startSec,
            Math.max(0.6, item.endSec - item.startSec)
          ),
        };
      });

      setCast(Array.from(castMap.values()));
      setLines(newLines);
      setActiveTab("dialogue");
      setStatusNotice(
        `បានបកប្រែ និងវិភាគតួអង្គ ${castMap.size} នាក់ (${newLines.length} បន្ទាត់)! ចុច «បង្កើតសំឡេងខ្មែរទាំងអស់» ដើម្បីបញ្ចូលសំឡេង។`
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "មិនអាចបកប្រែដោយ AI បានទេ។");
    } finally {
      setIsTranslating(false);
    }
  };

  const handleSynthesizeSingleLine = async (line: DramaDialogueLine, playAfter = true) => {
    if (!line.khmerText.trim()) return;
    setError(null);
    setSynthesizingLineId(line.id);

    try {
      const res = await synthesizeDramaLine({
        text: line.khmerText,
        voiceId: line.voiceId,
        speed: playbackSpeed,
        startSec: line.startSec,
      });

      const updatedEnd = Math.max(line.endSec, Number((line.startSec + res.durationSeconds).toFixed(2)));
      setLines((prev) =>
        prev.map((item) =>
          item.id === line.id
            ? {
                ...item,
                audioBase64: res.audioBase64,
                audioMimeType: res.mimeType,
                audioDurationSec: res.durationSeconds,
                endSec: updatedEnd,
                words: res.words,
              }
            : item
        )
      );
      setExportResult(null);

      if (playAfter) {
        const vid = videoRef.current;
        if (vid) {
          vid.currentTime = line.startSec;
          setCurrentTime(line.startSec);
          if (vid.paused) {
            await vid.play().catch(() => {});
            setIsPlaying(true);
          }
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "មិនអាចបង្កើតសំឡេងខ្មែរបានទេ។");
    } finally {
      setSynthesizingLineId(null);
    }
  };

  const handleSynthesizeAllLines = async () => {
    const validLines = lines.filter((l) => l.khmerText.trim().length > 0);
    if (validLines.length === 0) return;

    setError(null);
    setStatusNotice(null);
    setExportResult(null);
    setIsBatchSynthesizing(true);
    setBatchProgress({ currentChunk: 0, totalChunks: validLines.length });

    try {
      const results = await synthesizeAllDramaLines({
        lines: validLines.map((l) => ({
          id: l.id,
          khmerText: l.khmerText,
          voiceId: l.voiceId,
          startSec: l.startSec,
        })),
        speed: playbackSpeed,
        onProgress: (ev) => setBatchProgress(ev),
      });

      const map = new Map(results.map((r) => [r.id, r]));
      setLines((prev) =>
        prev.map((line) => {
          const r = map.get(line.id);
          if (!r) return line;
          const updatedEnd = Math.max(
            line.endSec,
            Number((line.startSec + r.durationSeconds).toFixed(2))
          );
          return {
            ...line,
            audioBase64: r.audioBase64,
            audioMimeType: r.mimeType,
            audioDurationSec: r.durationSeconds,
            endSec: updatedEnd,
            words: r.words,
          };
        })
      );

      setStatusNotice(
        `បានបញ្ចូលសំឡេងខ្មែររួចរាល់ទាំង ${results.length} បន្ទាត់! ចុច Play ដើម្បីទស្សនាជាមួយអក្សរលោត។`
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "មិនអាចបង្កើតសំឡេងខ្មែរទាំងអស់បានទេ។ សូមព្យាយាមម្តងទៀត។"
      );
    } finally {
      setIsBatchSynthesizing(false);
      setBatchProgress(null);
    }
  };

  const handleExportVideo = async () => {
    setError(null);
    setStatusNotice(null);
    setIsExportingVideo(true);

    try {
      const result = await exportDubbedDramaVideo({
        videoId: uploadedVideo?.videoId,
        sampleSceneId: uploadedVideo ? undefined : selectedSample.id,
        lines,
        originalAudioVolume,
        vocalRemovalMode,
        canvasMode,
        subtitleSettings,
        speed: playbackSpeed,
      });
      setExportResult(result);
      setStatusNotice(
        "បានបង្កើតវីដេអូ MP4 បញ្ចូលសំឡេងខ្មែរ និងអក្សរលោតរួចរាល់សម្រាប់ទាញយក!"
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "មិនអាចបង្កើតឯកសារវីដេអូ MP4 បានទេ។ សូមព្យាយាមម្តងទៀត។"
      );
    } finally {
      setIsExportingVideo(false);
    }
  };

  const handlePreviewVoiceId = async (voiceId: string) => {
    const voice = voices.find((v) => v.id === voiceId);
    if (!voice) return;

    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.removeAttribute("src");
    }

    if (previewingVoiceId === voiceId) {
      setPreviewingVoiceId(null);
      return;
    }

    setError(null);
    setPreviewingVoiceId(voiceId);

    try {
      const audio = previewAudioRef.current || new Audio();
      previewAudioRef.current = audio;

      if (voice.previewAudioUrl) {
        audio.src = `/api/voices/preview?id=${encodeURIComponent(voice.id)}`;
      } else {
        const resp = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: voice.sampleKh || `សួស្តី! នេះគឺជាសំឡេង ${voice.khmerName}។`,
            voiceId: voice.id,
          }),
        });
        const data = await resp.json().catch(() => null);
        if (!resp.ok || !data?.audioBase64) {
          throw new Error(data?.error || "មិនអាចស្តាប់សំឡេងសាកល្បងបានទេ។");
        }
        const blobUrl = base64ToBlobUrl(data.audioBase64, data.mimeType || "audio/mpeg");
        blobUrlsToRevokeRef.current.push(blobUrl);
        audio.src = blobUrl;
      }

      audio.onended = () => setPreviewingVoiceId(null);
      audio.onerror = () => setPreviewingVoiceId(null);
      await audio.play();
    } catch (err: unknown) {
      setPreviewingVoiceId(null);
      setError(err instanceof Error ? err.message : "មិនអាចចាក់សំឡេងសាកល្បងបានទេ។");
    }
  };

  const handleCastVoiceChange = (speakerId: string, newVoiceId: string) => {
    setCast((prev) =>
      prev.map((m) => (m.id === speakerId ? { ...m, voiceId: newVoiceId } : m))
    );
    setLines((prev) =>
      prev.map((l) =>
        l.speakerId === speakerId
          ? { ...l, voiceId: newVoiceId, audioBase64: undefined, audioDurationSec: undefined }
          : l
      )
    );
    setExportResult(null);
  };

  const handleCastNameChange = (speakerId: string, newNameKh: string) => {
    setCast((prev) =>
      prev.map((m) => (m.id === speakerId ? { ...m, nameKh: newNameKh } : m))
    );
    setLines((prev) =>
      prev.map((l) =>
        l.speakerId === speakerId ? { ...l, speakerNameKh: newNameKh } : l
      )
    );
    setExportResult(null);
  };

  const handleCastGenderChange = (speakerId: string, newGender: "Female" | "Male") => {
    const preferredVoice =
      newGender === "Female" ? femaleDefaultVoiceId : maleDefaultVoiceId;
    const pool = voices.filter((v) => !v.isEnglish && v.gender === newGender);
    const chosenVoice =
      pool.find((v) => v.id === preferredVoice)?.id ||
      pool[0]?.id ||
      pickDefaultVoiceForGender(voices, newGender, defaultVoiceId);

    setCast((prev) =>
      prev.map((m) =>
        m.id === speakerId
          ? { ...m, gender: newGender, voiceId: chosenVoice }
          : m
      )
    );
    setLines((prev) =>
      prev.map((l) =>
        l.speakerId === speakerId
          ? {
              ...l,
              voiceId: chosenVoice,
              audioBase64: undefined,
              audioDurationSec: undefined,
            }
          : l
      )
    );
    setExportResult(null);
  };

  const handleAddCastMember = () => {
    const nextGender: "Female" | "Male" =
      cast.filter((c) => c.gender === "Female").length <=
      cast.filter((c) => c.gender === "Male").length
        ? "Female"
        : "Male";
    const pool = voices.filter((v) => !v.isEnglish && v.gender === nextGender);
    const usedIds = new Set(cast.map((c) => c.voiceId));
    const defaultForGender =
      nextGender === "Female" ? femaleDefaultVoiceId : maleDefaultVoiceId;
    const pickedVoice =
      pool.find((v) => !usedIds.has(v.id))?.id ||
      pool.find((v) => v.id === defaultForGender)?.id ||
      pool[0]?.id ||
      defaultVoiceId;

    const newId = `char_${Date.now()}`;
    const countSameGender = cast.filter((c) => c.gender === nextGender).length + 1;
    const defaultLabel =
      nextGender === "Female"
        ? `តួស្រីទី ${countSameGender}`
        : `តួប្រុសទី ${countSameGender}`;

    setCast((prev) => [
      ...prev,
      {
        id: newId,
        nameKh: defaultLabel,
        gender: nextGender,
        voiceId: pickedVoice,
      },
    ]);
  };

  const handleDeleteCastMember = (speakerId: string) => {
    if (cast.length <= 1) return;
    const remaining = cast.filter((c) => c.id !== speakerId);
    const fallback = remaining[0];
    setCast(remaining);
    setLines((prev) =>
      prev.map((l) =>
        l.speakerId === speakerId
          ? {
              ...l,
              speakerId: fallback.id,
              speakerNameKh: fallback.nameKh,
              voiceId: fallback.voiceId,
              audioBase64: undefined,
              audioDurationSec: undefined,
            }
          : l
      )
    );
    setExportResult(null);
  };

  const handleApplyDefaultGenderVoice = (gender: "Female" | "Male", newVoiceId: string) => {
    if (gender === "Female") setFemaleDefaultVoiceId(newVoiceId);
    else setMaleDefaultVoiceId(newVoiceId);

    const affectedSpeakerIds = new Set(
      cast.filter((c) => c.gender === gender).map((c) => c.id)
    );
    setCast((prev) =>
      prev.map((c) => (c.gender === gender ? { ...c, voiceId: newVoiceId } : c))
    );
    setLines((prev) =>
      prev.map((l) =>
        affectedSpeakerIds.has(l.speakerId)
          ? {
              ...l,
              voiceId: newVoiceId,
              audioBase64: undefined,
              audioDurationSec: undefined,
            }
          : l
      )
    );
    setExportResult(null);
  };

  const handleAnalyzeCastVoices = async () => {
    if (lines.length === 0) return;
    setError(null);
    setStatusNotice(null);
    setIsAnalyzingCast(true);

    try {
      const analyzed = await analyzeDramaCastVoices({
        lines: lines.map((l) => ({
          id: l.id,
          speakerId: l.speakerId,
          speakerNameKh: l.speakerNameKh,
          chineseText: l.chineseText,
          khmerText: l.khmerText,
        })),
        cast,
        femaleDefaultVoiceId,
        maleDefaultVoiceId,
      });

      if (analyzed.length === 0) {
        throw new Error("មិនអាចវិភាគតួអង្គបានទេ។");
      }

      const analyzedMap = new Map(analyzed.map((a) => [a.speakerId, a]));

      setCast((prev) => {
        const updated = prev.map((m) => {
          const hit = analyzedMap.get(m.id);
          if (!hit) return m;
          return {
            ...m,
            nameKh: hit.speakerNameKh || m.nameKh,
            gender: hit.gender,
            voiceId: hit.recommendedVoiceId,
            toneKh: hit.toneKh,
            reasonKh: hit.reasonKh,
          };
        });
        for (const a of analyzed) {
          if (!updated.some((u) => u.id === a.speakerId)) {
            updated.push({
              id: a.speakerId,
              nameKh: a.speakerNameKh,
              gender: a.gender,
              voiceId: a.recommendedVoiceId,
              toneKh: a.toneKh,
              reasonKh: a.reasonKh,
            });
          }
        }
        return updated;
      });

      setLines((prev) =>
        prev.map((l) => {
          const hit = analyzedMap.get(l.speakerId);
          if (!hit) return l;
          return {
            ...l,
            speakerNameKh: hit.speakerNameKh || l.speakerNameKh,
            voiceId: hit.recommendedVoiceId,
            audioBase64: undefined,
            audioDurationSec: undefined,
          };
        })
      );

      setExportResult(null);
      setStatusNotice(
        `បានវិភាគតួអង្គ និងជ្រើសរើសសំឡេងខ្មែរត្រូវភេទ ប្រុស/ស្រី រួចរាល់សម្រាប់តួអង្គទាំង ${analyzed.length} នាក់!`
      );
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "មិនអាចវិភាគតួអង្គ និងជ្រើសរើសសំឡេងបានទេ។"
      );
    } finally {
      setIsAnalyzingCast(false);
    }
  };

  const handleUpdateLine = (
    lineId: string,
    patch: Partial<DramaDialogueLine>
  ) => {
    setExportResult(null);
    setLines((prev) =>
      prev.map((line) => {
        if (line.id !== lineId) return line;
        const next = { ...line, ...patch };
        if (patch.khmerText !== undefined) {
          next.audioBase64 = undefined;
          next.audioDurationSec = undefined;
          next.words = computeWordTimings(
            patch.khmerText,
            next.startSec,
            Math.max(0.5, next.endSec - next.startSec)
          );
        } else if (patch.startSec !== undefined || patch.endSec !== undefined) {
          const validEnd = Math.max(next.startSec + 0.5, next.endSec);
          next.endSec = Number(validEnd.toFixed(2));
          next.words = rebaseWordTimings(next.words, next.startSec, next.endSec);
        }
        if (patch.speakerId !== undefined) {
          const member = cast.find((c) => c.id === patch.speakerId);
          if (member) {
            next.speakerNameKh = member.nameKh;
            next.voiceId = member.voiceId;
          }
        }
        return next;
      })
    );
  };

  const handleAddDialogueLine = () => {
    const lastEnd = lines.reduce((m, l) => Math.max(m, l.endSec), 0);
    const startSec = Number(Math.min(Math.max(0, videoDuration - 2), lastEnd + 0.4).toFixed(2));
    const endSec = Number((startSec + 3.5).toFixed(2));
    const defaultSpeaker = cast[0] || {
      id: "female_lead",
      nameKh: "តួស្រី",
      gender: "Female" as const,
      voiceId: defaultVoiceId,
    };
    const defaultText = "បន្ថែមពាក្យសន្ទនាភាសាខ្មែរនៅទីនេះ។";
    setLines((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        speakerId: defaultSpeaker.id,
        speakerNameKh: defaultSpeaker.nameKh,
        voiceId: defaultSpeaker.voiceId,
        chineseText: "",
        khmerText: defaultText,
        startSec,
        endSec,
        words: computeWordTimings(defaultText, startSec, endSec - startSec),
      },
    ]);
    setExportResult(null);
  };

  const handleDeleteLine = (lineId: string) => {
    setLines((prev) => prev.filter((l) => l.id !== lineId));
    setExportResult(null);
  };

  // Active subtitle line & short screen phrase slice at current video playback time
  const activeSubtitleLine = useMemo(() => {
    return (
      lines.find((line) => {
        const end = Math.max(line.endSec, line.startSec + (line.audioDurationSec || 0));
        return currentTime >= line.startSec && currentTime <= end;
      }) || null
    );
  }, [currentTime, lines]);

  const activeScreenWords = useMemo(() => {
    if (!activeSubtitleLine) return [];
    const maxWords = subtitleSettings.maxWordsOnScreen || 4;
    const maxChars = targetCanvas.isPortrait
      ? maxWords <= 4
        ? 20
        : maxWords <= 6
          ? 30
          : 84
      : maxWords <= 4
        ? 26
        : maxWords <= 6
          ? 38
          : 120;
    const pages = paginateWordsForScreen(
      activeSubtitleLine.words,
      maxWords,
      maxChars
    );
    if (pages.length <= 1) return activeSubtitleLine.words;

    for (let i = 0; i < pages.length; i++) {
      const page = pages[i];
      const nextPage = pages[i + 1];
      const pageEnd = nextPage ? nextPage[0].startSec : Infinity;
      if (currentTime < pageEnd) {
        return page;
      }
    }
    return pages[pages.length - 1];
  }, [activeSubtitleLine, currentTime, subtitleSettings.maxWordsOnScreen, targetCanvas.isPortrait]);

  const activePresetMeta =
    SUBTITLE_PRESETS.find((p) => p.id === subtitleSettings.preset) ||
    SUBTITLE_PRESETS[0];

  const activeBackdropMeta =
    BACKDROP_STYLES.find((b) => b.id === subtitleSettings.backdropStyle) ||
    BACKDROP_STYLES[0];

  const subtitleVerticalClass =
    subtitleSettings.position === "center"
      ? "top-1/2 -translate-y-1/2"
      : subtitleSettings.position === "lower_third"
        ? "bottom-14 sm:bottom-16"
        : "bottom-4 sm:bottom-6";

  return (
    <section aria-labelledby="drama-studio-heading" className="space-y-8">
      {/* Editorial Header & Sample/Upload Selector */}
      <div className="space-y-5 border-b border-[#E5DFD3] pb-6 dark:border-[#2C2924]">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#78716C] dark:text-[#A8A29E]">
              ស្ទូឌីយោបញ្ចូលសំឡេងរឿងភាគចិន · Gemini AI + KiriTTS &amp; VoxCPM2
            </p>
            <h1
              id="drama-studio-heading"
              className="font-khmer-serif text-2xl font-bold leading-snug text-[#1C1917] sm:text-3xl dark:text-[#F5F2EB]"
              style={{ textWrap: "balance" }}
            >
              បញ្ចូលសំឡេងខ្មែររឿងភាគចិន និងអក្សរលោតក្នុងវីដេអូតាមពាក្យនិយាយ
            </h1>
            <p className="max-w-3xl text-sm leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
              ជ្រើសរើសឈុតរឿងភាគចិនគំរូ ឬផ្ទុកវីដេអូរឿងភាគចិនរបស់អ្នក បកប្រែដោយ Gemini AI ចាប់គូសំឡេងខ្មែរតាមតួអង្គនីមួយៗ និងមើលអក្សរលោតក្នុងវីដេអូតាមពាក្យនិយាយពិតៗ មុនពេលទាញយកជាវីដេអូ{" "}
              <span className="font-mono-tabular font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                MP4
              </span>{" "}
              ឬឯកសារអក្សរ{" "}
              <span className="font-mono-tabular font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                ASS / SRT
              </span>
              ។
            </p>
          </div>

          <div className="shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="video/mp4,video/quicktime,video/webm,video/x-matroska,video/*"
              onChange={(e) => void handleUploadFile(e)}
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
            >
              {isUploading ? (
                <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Upload className="h-4 w-4 shrink-0" aria-hidden="true" />
              )}
              <span>
                {isUploading ? "កំពុងផ្ទុកវីដេអូ..." : "បញ្ចូលវីដេអូរឿងភាគចិន (.MP4)"}
              </span>
            </button>
          </div>
        </div>

        {/* Built-in Chinese Drama Sample Scene Strip */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {CHINESE_DRAMA_SAMPLE_SCENES.map((scene) => {
            const isSelected = !uploadedVideo && selectedSample.id === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                onClick={() => handleSelectSampleScene(scene)}
                className={`group flex cursor-pointer items-center gap-3.5 rounded-xl border p-2.5 text-left transition-colors ${
                  isSelected
                    ? "border-[#1E3A8A] bg-white shadow-sm dark:border-[#60A5FA] dark:bg-[#1E1C19]"
                    : "border-[#E5DFD3] bg-[#F2EDE4]/50 hover:bg-white dark:border-[#2C2924] dark:bg-[#1E1C19]/60 dark:hover:bg-[#1E1C19]"
                }`}
              >
                <div className="h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-[#1C1917]">
                  <img
                    src={scene.backdropUrl}
                    alt={scene.titleKh}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                    {scene.titleKh}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[#78716C] dark:text-[#A8A29E]">
                    {scene.genreKh} · {scene.lines.length} បន្ទាត់
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main 2-Column Cinema & Dubbing Workspace */}
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Left: Cinema Video Viewport + Word-by-Word Popping Subtitles */}
        <div className="space-y-4 lg:col-span-7">
          <div className="overflow-hidden rounded-2xl border border-[#E5DFD3] bg-[#0F0E0D] shadow-sm dark:border-[#2C2924]">
            {/* Adaptive Video Stage (automatically matches original aspect ratio: 16:9, 9:16, 1:1, etc.) */}
            <div className="flex w-full items-center justify-center bg-black">
              <div
                ref={stageFrameRef}
                className="relative w-full overflow-hidden bg-black transition-[max-width,aspect-ratio] duration-200"
                style={{
                  aspectRatio: `${targetCanvas.width} / ${targetCanvas.height}`,
                  maxWidth: `min(100%, calc(66vh * ${(targetCanvas.width / targetCanvas.height).toFixed(4)}))`,
                }}
              >
                <video
                  ref={videoRef}
                  key={activeVideoSrc}
                  src={activeVideoSrc}
                  poster={posterSrc}
                  playsInline
                  preload="auto"
                  onLoadedMetadata={(e) => {
                    const dur = e.currentTarget.duration;
                    if (Number.isFinite(dur) && dur > 0) {
                      setVideoDuration(dur);
                    }
                    const vw = e.currentTarget.videoWidth;
                    const vh = e.currentTarget.videoHeight;
                    if (vw > 0 && vh > 0) {
                      setSourceVideoSize((prev) =>
                        prev.width === vw && prev.height === vh
                          ? prev
                          : { width: vw, height: vh }
                      );
                    }
                    if (useCleanBgmPreview) {
                      e.currentTarget.volume = 0;
                      e.currentTarget.muted = true;
                    } else {
                      e.currentTarget.volume = originalAudioVolume;
                      e.currentTarget.muted = originalAudioVolume <= 0.01;
                    }
                  }}
                  onTimeUpdate={(e) => {
                    if (!isPlaying) {
                      setCurrentTime(e.currentTarget.currentTime);
                    }
                  }}
                  onEnded={() => {
                    setIsPlaying(false);
                    syncDubAudioToTime(0, false);
                    syncBgmAudioToTime(0, false);
                  }}
                  onClick={() => void handleTogglePlayPause()}
                  className="h-full w-full cursor-pointer object-contain"
                />

                {/* Subtle bottom gradient scrim for subtitle legibility across bright frames */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/75 via-black/25 to-transparent"
                />

                {/* Word-by-Word Popping Khmer Subtitle Overlay Inside Video */}
                {activeSubtitleLine && (
                  <div
                    aria-live="polite"
                    className={`pointer-events-none absolute inset-x-3 flex flex-col items-center text-center transition-all duration-150 sm:inset-x-6 ${subtitleVerticalClass}`}
                  >
                    {subtitleSettings.showSpeakerName && activeSubtitleLine.speakerNameKh && (
                      <span
                        className={`mb-1.5 px-2.5 py-0.5 text-xs font-semibold tracking-wide text-[#FDE68A] ${
                          subtitleSettings.showBackdrop
                            ? "rounded-md bg-black/70 backdrop-blur-xs"
                            : ""
                        }`}
                        style={
                          !subtitleSettings.showBackdrop
                            ? { textShadow: "0 2px 6px rgba(0,0,0,0.98)" }
                            : undefined
                        }
                      >
                        {activeSubtitleLine.speakerNameKh}
                      </span>
                    )}

                    <div
                      className={`flex max-w-[90%] flex-wrap items-baseline justify-center gap-x-2 gap-y-1 rounded-xl px-3.5 py-1.5 transition-colors duration-150 ${
                        subtitleSettings.showBackdrop
                          ? activeBackdropMeta.boxClass
                          : "bg-transparent"
                      } ${
                        subtitleSettings.fontStyle === "serif"
                          ? "font-khmer-serif"
                          : "font-khmer-sans"
                      }`}
                      style={{
                        fontSize: `${previewFontSizePx}px`,
                        lineHeight: 1.4,
                        textShadow: subtitleSettings.showBackdrop
                          ? "0 2px 10px rgba(0,0,0,0.95)"
                          : "0 2px 4px rgba(0,0,0,0.98), 0 0 12px rgba(0,0,0,0.95), -1px -1px 0 rgba(0,0,0,0.9), 1px -1px 0 rgba(0,0,0,0.9), -1px 1px 0 rgba(0,0,0,0.9), 1px 1px 0 rgba(0,0,0,0.9)",
                      }}
                    >
                    {activeScreenWords.map((w, idx) => {
                      const isActiveWord =
                        currentTime >= w.startSec && currentTime <= w.endSec;
                      const isSpokenWord = currentTime > w.endSec;
                      const isFutureWord = currentTime < w.startSec;

                      let wordClass = "text-white/85";
                      let transformStyle = "scale(1) translateY(0px)";
                      let opacityVal = 1;

                      if (subtitleSettings.animation === "pop") {
                        if (isActiveWord) {
                          wordClass = `${activePresetMeta.activeColorClass} font-bold`;
                          transformStyle = "scale(1.18) translateY(-4px)";
                        } else if (isSpokenWord) {
                          wordClass = "text-white font-semibold";
                        } else {
                          wordClass = "text-white/75 font-medium";
                        }
                      } else if (subtitleSettings.animation === "karaoke") {
                        if (isActiveWord || isSpokenWord) {
                          wordClass = `${activePresetMeta.activeColorClass} font-bold`;
                          if (isActiveWord) {
                            transformStyle = "scale(1.08) translateY(-1px)";
                          }
                        } else {
                          wordClass = "text-white/70 font-medium";
                        }
                      } else {
                        // Word-by-word reveal
                        if (isFutureWord) {
                          opacityVal = 0.08;
                          transformStyle = "scale(0.88) translateY(6px)";
                        } else if (isActiveWord) {
                          wordClass = `${activePresetMeta.activeColorClass} font-bold`;
                          transformStyle = "scale(1.14) translateY(-3px)";
                        } else {
                          wordClass = "text-white font-semibold";
                        }
                      }

                      return (
                        <span
                          key={`${activeSubtitleLine.id}-w-${idx}`}
                          className={`inline-block transition-all duration-150 ease-out will-change-transform ${wordClass}`}
                          style={{
                            transform: transformStyle,
                            opacity: opacityVal,
                          }}
                        >
                          {w.word}
                        </span>
                      );
                    })}
                  </div>

                  {subtitleSettings.showChineseSub && activeSubtitleLine.chineseText && (
                    <p
                      className="mt-1.5 rounded-md bg-black/55 px-3 py-0.5 text-xs text-white/90 sm:text-sm"
                      style={{ textShadow: "0 1px 4px rgba(0,0,0,0.9)" }}
                    >
                      {activeSubtitleLine.chineseText}
                    </p>
                  )}
                </div>
              )}

                {/* Center Play Affordance when paused at start */}
                {!isPlaying && currentTime < 0.15 && (
                  <button
                    type="button"
                    aria-label="ចាក់វីដេអូ"
                    onClick={() => void handleTogglePlayPause()}
                    className="absolute top-1/2 left-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/90 text-[#1E3A8A] shadow-lg transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <Play className="ml-1 h-7 w-7 fill-current" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {/* Video Transport & Dialogue Timeline Bar */}
            <div className="space-y-3 border-t border-[#2C2924] bg-[#181614] p-4 text-[#F5F2EB]">
              {/* Scrubber with Dialogue Cue Markers */}
              <div className="space-y-1.5">
                <div className="relative flex h-6 items-center">
                  {/* Dialogue segment indicators behind range track */}
                  <div className="pointer-events-none absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-[#2C2924]">
                    {lines.map((line) => {
                      const total = Math.max(1, videoDuration);
                      const leftPct = Math.min(100, (line.startSec / total) * 100);
                      const end = Math.max(
                        line.endSec,
                        line.startSec + (line.audioDurationSec || 0)
                      );
                      const widthPct = Math.max(
                        1.5,
                        Math.min(100 - leftPct, ((end - line.startSec) / total) * 100)
                      );
                      return (
                        <span
                          key={`marker-${line.id}`}
                          className={`absolute top-0 bottom-0 rounded-full ${
                            line.audioBase64 ? "bg-[#FACC15]/75" : "bg-[#60A5FA]/45"
                          }`}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        />
                      );
                    })}
                  </div>
                  <input
                    aria-label="រំកិលពេលវេលាវីដេអូ"
                    type="range"
                    min={0}
                    max={Math.max(1, videoDuration)}
                    step={0.05}
                    value={Math.min(currentTime, videoDuration || 1)}
                    onChange={(e) => handleSeekTo(parseFloat(e.target.value))}
                    className="speed-slider relative z-10 w-full bg-transparent"
                  />
                </div>

                <div className="flex items-center justify-between font-mono-tabular text-xs text-[#A8A29E]">
                  <span>{formatTimecode(currentTime)}</span>
                  <span>{formatTimecode(videoDuration)}</span>
                </div>
              </div>

              {/* Primary Playback + Dub Mix Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleTogglePlayPause()}
                    className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#3B82F6]"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>ផ្អាក</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 fill-current shrink-0" aria-hidden="true" />
                        <span>ចាក់វីដេអូ</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleSeekTo(0)}
                    aria-label="ត្រឡប់ទៅដើម"
                    className="inline-flex min-h-[42px] min-w-[42px] cursor-pointer items-center justify-center rounded-lg border border-[#2C2924] bg-[#24211D] text-[#E7E5E4] transition-colors hover:bg-[#2F2B26]"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <select
                    aria-label="ល្បឿនវីដេអូ"
                    value={playbackSpeed}
                    onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
                    className="min-h-[42px] cursor-pointer rounded-lg border border-[#2C2924] bg-[#24211D] px-2.5 py-1.5 font-mono-tabular text-xs font-medium text-[#F5F2EB]"
                  >
                    {[0.75, 0.9, 1.0, 1.15, 1.25].map((sp) => (
                      <option key={sp} value={sp}>
                        {sp.toFixed(2)}×
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="ទំហំផ្ទាំងវីដេអូ"
                    value={canvasMode}
                    onChange={(e) => {
                      setExportResult(null);
                      setCanvasMode(e.target.value as VideoCanvasMode);
                    }}
                    className="min-h-[42px] cursor-pointer rounded-lg border border-[#2C2924] bg-[#24211D] px-2.5 py-1.5 text-xs font-medium text-[#F5F2EB]"
                  >
                    <option value="auto">
                      ផ្ទាំង៖ ស្វ័យប្រវត្តិ ({sourceAspect.ratioLabel})
                    </option>
                    {VIDEO_CANVAS_OPTIONS.filter((o) => o.id !== "auto").map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        ផ្ទាំង៖ {opt.shortLabelKh}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() =>
                      setSubtitleSettings((prev) => ({
                        ...prev,
                        showBackdrop: !prev.showBackdrop,
                      }))
                    }
                    className={`inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      subtitleSettings.showBackdrop
                        ? "border-[#60A5FA]/50 bg-[#1E3A8A]/70 text-white"
                        : "border-[#2C2924] bg-[#24211D] text-[#A8A29E] hover:text-white"
                    }`}
                  >
                    <Subtitles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      ផ្ទាំងក្រោយអក្សរ៖ {subtitleSettings.showBackdrop ? "បើក" : "បិទ"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleVocalRemoval}
                    className={`inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      vocalRemovalMode !== "off"
                        ? "border-[#10B981]/50 bg-[#065F46]/70 text-white"
                        : "border-[#2C2924] bg-[#24211D] text-[#A8A29E] hover:text-white"
                    }`}
                  >
                    {isExtractingBgm ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <Music className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {isExtractingBgm
                        ? "កំពុងដកសំឡេងនិយាយ..."
                        : vocalRemovalMode !== "off"
                          ? "ទុកតែសាច់ភ្លេង (បិទនិយាយ)"
                          : "បិទសំឡេងនិយាយ ទុកតែភ្លេង"}
                    </span>
                  </button>
                </div>

                {/* Audio Balance Sliders */}
                <div className="flex flex-wrap items-center gap-4 text-xs text-[#D6D3D1]">
                  <label className="flex items-center gap-2">
                    {originalAudioVolume <= 0.01 ? (
                      <VolumeX className="h-3.5 w-3.5 text-[#A8A29E]" aria-hidden="true" />
                    ) : vocalRemovalMode !== "off" ? (
                      <Music className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5 text-[#A8A29E]" aria-hidden="true" />
                    )}
                    <span className="whitespace-nowrap">
                      {vocalRemovalMode !== "off" ? "សាច់ភ្លេងដើម" : "សំឡេងចិន"}
                    </span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={originalAudioVolume}
                      onChange={(e) => setOriginalAudioVolume(parseFloat(e.target.value))}
                      className="w-16 accent-[#34D399]"
                    />
                    <span className="w-8 font-mono-tabular text-[11px] text-[#A8A29E]">
                      {Math.round(originalAudioVolume * 100)}%
                    </span>
                  </label>

                  <label className="flex items-center gap-2">
                    <Mic className="h-3.5 w-3.5 text-[#FACC15]" aria-hidden="true" />
                    <span className="whitespace-nowrap">សំឡេងខ្មែរ</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={dubAudioVolume}
                      onChange={(e) => setDubAudioVolume(parseFloat(e.target.value))}
                      className="w-16 accent-[#FACC15]"
                    />
                    <span className="w-8 font-mono-tabular text-[11px] text-[#A8A29E]">
                      {Math.round(dubAudioVolume * 100)}%
                    </span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Unboxed Scene Summary + Quick Dub Status */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5DFD3] bg-white px-4 py-3 text-xs text-[#57534E] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#A8A29E]">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                {projectTitle}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                បន្ទាត់សន្ទនា៖{" "}
                <span className="font-mono-tabular font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                  {lines.length}
                </span>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                បានបញ្ចូលសំឡេងខ្មែរ៖{" "}
                <span className="font-mono-tabular font-semibold text-[#1E3A8A] dark:text-[#60A5FA]">
                  {dubbedCount}/{lines.length}
                </span>
              </span>
            </div>

            <button
              type="button"
              disabled={isBatchSynthesizing || lines.length === 0}
              onClick={() => void handleSynthesizeAllLines()}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1E3A8A] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60 dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
            >
              {isBatchSynthesizing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
              ) : (
                <Mic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                {isBatchSynthesizing && batchProgress
                  ? `កំពុងបង្កើតសំឡេង ${batchProgress.currentChunk}/${batchProgress.totalChunks}...`
                  : "បង្កើតសំឡេងខ្មែរទាំងអស់"}
              </span>
            </button>
          </div>

          {statusNotice && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3.5 text-sm text-[#166534] dark:border-[#14532D] dark:bg-[#052E16]/60 dark:text-[#86EFAC]">
              <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{statusNotice}</p>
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

        {/* Right: Tabbed Dubbing Script, Gemini AI Translation, & Subtitle/MP4 Export */}
        <aside className="space-y-4 lg:col-span-5">
          {/* Segmented Tab Switcher */}
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#F2EDE4] p-1 dark:bg-[#1E1C19]">
            <button
              type="button"
              onClick={() => setActiveTab("dialogue")}
              className={`inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                activeTab === "dialogue"
                  ? "bg-white text-[#1C1917] shadow-sm dark:bg-[#2A2621] dark:text-[#F5F2EB]"
                  : "text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB]"
              }`}
            >
              <Users className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>តួអង្គ &amp; ប្រយោគ</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("translate")}
              className={`inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                activeTab === "translate"
                  ? "bg-white text-[#1C1917] shadow-sm dark:bg-[#2A2621] dark:text-[#F5F2EB]"
                  : "text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB]"
              }`}
            >
              <Languages className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>បកប្រែដោយ AI</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("subtitle")}
              className={`inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
                activeTab === "subtitle"
                  ? "bg-white text-[#1C1917] shadow-sm dark:bg-[#2A2621] dark:text-[#F5F2EB]"
                  : "text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB]"
              }`}
            >
              <Subtitles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>អក្សរលោត &amp; MP4</span>
            </button>
          </div>

          {/* TAB 1: Character Cast & Editable Timeline Lines */}
          {activeTab === "dialogue" && (
            <div className="space-y-4">
              {/* Male/Female Default Voices + Per-Character Cast Assignment & AI Voice Analysis */}
              <div className="space-y-4 rounded-xl border border-[#E5DFD3] bg-white p-4 dark:border-[#2C2924] dark:bg-[#1E1C19]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                    កំណត់តួអង្គ ប្រុស/ស្រី និងសំឡេងខ្មែរ
                  </h2>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isAnalyzingCast || lines.length === 0}
                      onClick={() => void handleAnalyzeCastVoices()}
                      className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#1E3A8A] px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60 dark:bg-[#2563EB]"
                    >
                      {isAnalyzingCast ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      )}
                      <span>
                        {isAnalyzingCast ? "កំពុងវិភាគ..." : "វិភាគសំឡេងតាមតួអង្គ"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleAddCastMember}
                      className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] px-2.5 py-1 text-xs font-medium text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB] dark:hover:bg-[#2A2621]"
                    >
                      <UserPlus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>បន្ថែមតួអង្គ</span>
                    </button>
                  </div>
                </div>

                {/* Default Female / Male Gender Voice Pair */}
                <div className="grid grid-cols-1 gap-2.5 rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] p-3 sm:grid-cols-2 dark:border-[#2C2924] dark:bg-[#141311]">
                  <div className="space-y-1">
                    <span className="block text-[11px] font-semibold text-[#9D174D] dark:text-[#F472B6]">
                      សំឡេងគោល · តួស្រី (Female)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label="សំឡេងគោលសម្រាប់តួស្រី"
                        value={femaleDefaultVoiceId}
                        onChange={(e) =>
                          handleApplyDefaultGenderVoice("Female", e.target.value)
                        }
                        className="min-h-[34px] min-w-0 flex-1 cursor-pointer rounded-md border border-[#E5DFD3] bg-white px-2 py-1 text-xs font-medium text-[#1C1917] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#F5F2EB]"
                      >
                        {khmerFemaleVoices.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.khmerName} · {v.roleKh}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        aria-label="ស្តាប់សំឡេងតួស្រីគោល"
                        onClick={() => void handlePreviewVoiceId(femaleDefaultVoiceId)}
                        className="inline-flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-md border border-[#E5DFD3] bg-white text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#F5F2EB]"
                      >
                        {previewingVoiceId === femaleDefaultVoiceId ? (
                          <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="block text-[11px] font-semibold text-[#1E3A8A] dark:text-[#60A5FA]">
                      សំឡេងគោល · តួប្រុស (Male)
                    </span>
                    <div className="flex items-center gap-1.5">
                      <select
                        aria-label="សំឡេងគោលសម្រាប់តួប្រុស"
                        value={maleDefaultVoiceId}
                        onChange={(e) =>
                          handleApplyDefaultGenderVoice("Male", e.target.value)
                        }
                        className="min-h-[34px] min-w-0 flex-1 cursor-pointer rounded-md border border-[#E5DFD3] bg-white px-2 py-1 text-xs font-medium text-[#1C1917] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#F5F2EB]"
                      >
                        {khmerMaleVoices.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.khmerName} · {v.roleKh}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        aria-label="ស្តាប់សំឡេងតួប្រុសគោល"
                        onClick={() => void handlePreviewVoiceId(maleDefaultVoiceId)}
                        className="inline-flex h-[34px] w-[34px] shrink-0 cursor-pointer items-center justify-center rounded-md border border-[#E5DFD3] bg-white text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#F5F2EB]"
                      >
                        {previewingVoiceId === maleDefaultVoiceId ? (
                          <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Individual Character Cards */}
                <div className="space-y-2.5">
                  {cast.map((member) => {
                    const matchedVoices =
                      member.gender === "Female" ? khmerFemaleVoices : khmerMaleVoices;
                    const otherVoices =
                      member.gender === "Female" ? khmerMaleVoices : khmerFemaleVoices;

                    return (
                      <div
                        key={member.id}
                        className="space-y-2 rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] p-3 dark:border-[#2C2924] dark:bg-[#141311]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <input
                            type="text"
                            aria-label="ឈ្មោះតួអង្គ"
                            value={member.nameKh}
                            onChange={(e) =>
                              handleCastNameChange(member.id, e.target.value)
                            }
                            className="min-h-[34px] min-w-[120px] flex-1 rounded-md border border-[#E5DFD3] bg-white px-2.5 py-1 text-xs font-semibold text-[#1C1917] focus-visible:outline-2 focus-visible:outline-[#1E3A8A] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#F5F2EB]"
                          />

                          <div className="flex items-center gap-1.5">
                            {/* Male / Female Segmented Toggle */}
                            <div className="grid grid-cols-2 rounded-md border border-[#E5DFD3] bg-white p-0.5 dark:border-[#2C2924] dark:bg-[#1E1C19]">
                              <button
                                type="button"
                                onClick={() =>
                                  handleCastGenderChange(member.id, "Female")
                                }
                                className={`min-h-[28px] cursor-pointer rounded px-2.5 text-[11px] font-semibold transition-colors ${
                                  member.gender === "Female"
                                    ? "bg-[#9D174D] text-white dark:bg-[#BE185D]"
                                    : "text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E]"
                                }`}
                              >
                                ស្រី
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCastGenderChange(member.id, "Male")
                                }
                                className={`min-h-[28px] cursor-pointer rounded px-2.5 text-[11px] font-semibold transition-colors ${
                                  member.gender === "Male"
                                    ? "bg-[#1E3A8A] text-white dark:bg-[#2563EB]"
                                    : "text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E]"
                                }`}
                              >
                                ប្រុស
                              </button>
                            </div>

                            {cast.length > 1 && (
                              <button
                                type="button"
                                aria-label={`លុបតួអង្គ ${member.nameKh}`}
                                onClick={() => handleDeleteCastMember(member.id)}
                                className="inline-flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-md text-[#78716C] hover:bg-[#FEE2E2] hover:text-[#B91C1C] dark:text-[#A8A29E] dark:hover:bg-[#450A0A]"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <select
                            aria-label={`ជ្រើសសំឡេងសម្រាប់ ${member.nameKh}`}
                            value={member.voiceId}
                            onChange={(e) =>
                              handleCastVoiceChange(member.id, e.target.value)
                            }
                            className="min-h-[36px] min-w-0 flex-1 cursor-pointer rounded-md border border-[#E5DFD3] bg-white px-2.5 py-1 text-xs font-medium text-[#1C1917] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#F5F2EB]"
                          >
                            <optgroup
                              label={
                                member.gender === "Female"
                                  ? "សំឡេងស្រី (ត្រូវភេទតួអង្គ)"
                                  : "សំឡេងប្រុស (ត្រូវភេទតួអង្គ)"
                              }
                            >
                              {matchedVoices.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.khmerName} ({v.khmerGender}) — {v.roleKh}
                                </option>
                              ))}
                            </optgroup>
                            <optgroup
                              label={
                                member.gender === "Female"
                                  ? "សំឡេងប្រុសផ្សេងទៀត"
                                  : "សំឡេងស្រីផ្សេងទៀត"
                              }
                            >
                              {otherVoices.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.khmerName} ({v.khmerGender})
                                </option>
                              ))}
                            </optgroup>
                          </select>

                          <button
                            type="button"
                            aria-label={`ស្តាប់សំឡេងសាកល្បងសម្រាប់ ${member.nameKh}`}
                            onClick={() => void handlePreviewVoiceId(member.voiceId)}
                            className="inline-flex h-[36px] shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[#E5DFD3] bg-white px-2.5 text-[11px] font-medium text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#F5F2EB]"
                          >
                            {previewingVoiceId === member.voiceId ? (
                              <>
                                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                                <span>ឈប់</span>
                              </>
                            ) : (
                              <>
                                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>ស្តាប់</span>
                              </>
                            )}
                          </button>
                        </div>

                        {(member.toneKh || member.reasonKh) && (
                          <p className="text-[11px] leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
                            វិភាគតួអង្គ៖{" "}
                            <span className="font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                              {member.toneKh}
                            </span>
                            {member.reasonKh ? ` — ${member.reasonKh}` : ""}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Dialogue Lines List */}
              <div className="space-y-3 rounded-xl border border-[#E5DFD3] bg-white p-4 dark:border-[#2C2924] dark:bg-[#1E1C19]">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                    បញ្ជីពាក្យនិយាយ និងពេលវេលា ({lines.length})
                  </h2>
                  <button
                    type="button"
                    onClick={handleAddDialogueLine}
                    className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] px-2.5 py-1 text-xs font-medium text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB] dark:hover:bg-[#2A2621]"
                  >
                    <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>បន្ថែមប្រយោគ</span>
                  </button>
                </div>

                <div className="max-h-[470px] space-y-3 overflow-y-auto pr-1">
                  {lines.map((line, index) => {
                    const isLineCurrent = activeSubtitleLine?.id === line.id;
                    const isLineBusy = synthesizingLineId === line.id;

                    return (
                      <div
                        key={line.id}
                        className={`space-y-2.5 rounded-lg border p-3 transition-colors ${
                          isLineCurrent
                            ? "border-[#1E3A8A] bg-[#EFF6FF]/60 dark:border-[#60A5FA] dark:bg-[#1E293B]/60"
                            : "border-[#E5DFD3] bg-[#FBF9F5] dark:border-[#2C2924] dark:bg-[#141311]"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleSeekTo(line.startSec)}
                              className="cursor-pointer font-mono-tabular text-xs font-semibold text-[#1E3A8A] hover:underline dark:text-[#60A5FA]"
                            >
                              #{index + 1} · {formatTimecode(line.startSec)}
                            </button>
                            <select
                              aria-label="ជ្រើសតួអង្គ"
                              value={line.speakerId}
                              onChange={(e) =>
                                handleUpdateLine(line.id, { speakerId: e.target.value })
                              }
                              className="cursor-pointer rounded border border-[#E5DFD3] bg-white px-2 py-0.5 text-xs font-medium text-[#1C1917] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#F5F2EB]"
                            >
                              {cast.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.nameKh}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isLineBusy}
                              onClick={() => void handleSynthesizeSingleLine(line, true)}
                              className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md bg-[#1E3A8A] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 dark:bg-[#2563EB]"
                            >
                              {isLineBusy ? (
                                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                              ) : (
                                <Mic className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>{line.audioBase64 ? "បញ្ចូលម្តងទៀត" : "បញ្ចូលសំឡេង"}</span>
                            </button>

                            {lines.length > 1 && (
                              <button
                                type="button"
                                aria-label="លុបប្រយោគ"
                                onClick={() => handleDeleteLine(line.id)}
                                className="inline-flex min-h-[30px] min-w-[30px] cursor-pointer items-center justify-center rounded-md text-[#78716C] hover:bg-[#FEE2E2] hover:text-[#B91C1C] dark:text-[#A8A29E] dark:hover:bg-[#450A0A]"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>

                        {line.chineseText && (
                          <p className="text-xs text-[#78716C] dark:text-[#A8A29E]">
                            ចិន៖ {line.chineseText}
                          </p>
                        )}

                        <textarea
                          rows={2}
                          value={line.khmerText}
                          onChange={(e) =>
                            handleUpdateLine(line.id, { khmerText: e.target.value })
                          }
                          aria-label={`ប្រយោគខ្មែរទី ${index + 1}`}
                          className="w-full rounded-md border border-[#E5DFD3] bg-white px-2.5 py-1.5 text-sm leading-relaxed text-[#1C1917] focus-visible:outline-2 focus-visible:outline-[#1E3A8A] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#F5F2EB]"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#78716C] dark:text-[#A8A29E]">
                          <div className="flex items-center gap-2">
                            <label className="flex items-center gap-1">
                              <span>ចាប់ផ្តើម</span>
                              <input
                                type="number"
                                step={0.1}
                                min={0}
                                value={line.startSec}
                                onChange={(e) =>
                                  handleUpdateLine(line.id, {
                                    startSec: Math.max(0, parseFloat(e.target.value) || 0),
                                  })
                                }
                                className="w-16 rounded border border-[#E5DFD3] bg-white px-1.5 py-0.5 font-mono-tabular text-[#1C1917] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#F5F2EB]"
                              />
                              <span>s</span>
                            </label>
                            <label className="flex items-center gap-1">
                              <span>បញ្ចប់</span>
                              <input
                                type="number"
                                step={0.1}
                                min={0.5}
                                value={line.endSec}
                                onChange={(e) =>
                                  handleUpdateLine(line.id, {
                                    endSec: Math.max(0.5, parseFloat(e.target.value) || 1),
                                  })
                                }
                                className="w-16 rounded border border-[#E5DFD3] bg-white px-1.5 py-0.5 font-mono-tabular text-[#1C1917] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#F5F2EB]"
                              />
                              <span>s</span>
                            </label>
                          </div>

                          <span className="font-mono-tabular">
                            {line.words.length} ពាក្យលោត
                            {line.audioBase64 ? " · មានសំឡេងរួចរាល់" : ""}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Gemini AI Chinese-to-Khmer Translation */}
          {activeTab === "translate" && (
            <div className="space-y-4 rounded-xl border border-[#E5DFD3] bg-white p-5 dark:border-[#2C2924] dark:bg-[#1E1C19]">
              <div className="space-y-1.5">
                <h2 className="text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                  បកប្រែរឿងភាគចិនជាភាសាខ្មែរដោយ Gemini AI
                </h2>
                <p className="text-xs leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
                  វិភាគសំឡេងនិយាយចិនពីវីដេអូផ្ទាល់ ឬបិទភ្ជាប់អត្ថបទ / ឯកសារអក្សររត់{" "}
                  <span className="font-mono-tabular font-medium">.SRT</span> ដើម្បីបម្លែងជាបន្ទាត់បញ្ចូលសំឡេងខ្មែរតាមតួអង្គ ប្រុស/ស្រី។
                </p>
              </div>

              {/* Use Configured Male/Female Cast Preference During AI Analysis */}
              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] p-3 text-xs dark:border-[#2C2924] dark:bg-[#141311]">
                <input
                  type="checkbox"
                  checked={useConfiguredCastForAi}
                  onChange={(e) => setUseConfiguredCastForAi(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 rounded accent-[#1E3A8A]"
                />
                <span className="space-y-0.5">
                  <span className="block font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                    វិភាគ និងផ្គូផ្គងតាមតួអង្គ ប្រុស/ស្រី ដែលបានកំណត់ ({cast.length} តួអង្គ)
                  </span>
                  <span className="block text-[11px] text-[#78716C] dark:text-[#A8A29E]">
                    AI នឹងរកភេទ ប្រុស/ស្រី របស់អ្នកនិយាយនីមួយៗ ហើយជ្រើសរើសសំឡេងខ្មែរឱ្យត្រូវតាមតួអង្គដោយស្វ័យប្រវត្តិ។
                  </span>
                </span>
              </label>

              {uploadedVideo && (
                <div className="space-y-2.5 rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] p-3.5 dark:border-[#2C2924] dark:bg-[#141311]">
                  <p className="text-xs font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                    វីដេអូបច្ចុប្បន្ន៖ {uploadedVideo.fileName}
                  </p>
                  <button
                    type="button"
                    disabled={isTranslating}
                    onClick={() => void handleAiTranslate("video")}
                    className="inline-flex min-h-[42px] w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A8A] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60 dark:bg-[#2563EB]"
                  >
                    {isTranslating ? (
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {isTranslating
                        ? "កំពុងស្តាប់ និងបកប្រែសំឡេងចិន..."
                        : "វិភាគសំឡេងវីដេអូ & បកប្រែជាខ្មែរ"}
                    </span>
                  </button>
                </div>
              )}

              <div className="space-y-2">
                <label
                  htmlFor="chinese-script-textarea"
                  className="block text-xs font-medium text-[#1C1917] dark:text-[#F5F2EB]"
                >
                  បិទភ្ជាប់អត្ថបទចិន ឬ SRT Subtitle
                </label>
                <textarea
                  id="chinese-script-textarea"
                  rows={8}
                  value={chineseScriptInput}
                  onChange={(e) => setChineseScriptInput(e.target.value)}
                  placeholder="បិទភ្ជាប់អត្ថបទនិយាយចិន ឬទម្រង់ SRT នៅទីនេះ..."
                  className="w-full rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] p-3 text-sm leading-relaxed text-[#1C1917] focus-visible:outline-2 focus-visible:outline-[#1E3A8A] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB]"
                />
                <button
                  type="button"
                  disabled={isTranslating || !chineseScriptInput.trim()}
                  onClick={() => void handleAiTranslate("script")}
                  className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A8A] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60 dark:bg-[#2563EB]"
                >
                  {isTranslating ? (
                    <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                  ) : (
                    <Languages className="h-4 w-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {isTranslating
                      ? "កំពុងបកប្រែជាភាសាខ្មែរ..."
                      : "បកប្រែអត្ថបទចិន → ខ្មែរសម្រាប់បញ្ចូលសំឡេង"}
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: Popping Word Subtitle Style & MP4 Video Export */}
          {activeTab === "subtitle" && (
            <div className="space-y-4">
              <div className="space-y-4 rounded-xl border border-[#E5DFD3] bg-white p-5 dark:border-[#2C2924] dark:bg-[#1E1C19]">
                <h2 className="text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                  រចនាបថអក្សរលោតក្នុងវីដេអូ តាមពាក្យនិយាយ
                </h2>

                {/* Animation Style */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-[#57534E] dark:text-[#A8A29E]">
                    របៀបលោតតាមពាក្យ
                  </span>
                  <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                    {ANIMATION_MODES.map((mode) => {
                      const active = subtitleSettings.animation === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() =>
                            setSubtitleSettings((prev) => ({
                              ...prev,
                              animation: mode.id,
                            }))
                          }
                          className={`min-h-[38px] cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? "border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#2563EB] dark:bg-[#2563EB]"
                              : "border-[#E5DFD3] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB]"
                          }`}
                        >
                          {mode.labelKh}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Color Presets */}
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-[#57534E] dark:text-[#A8A29E]">
                    ពណ៌អក្សរលោតពេលនិយាយ
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {SUBTITLE_PRESETS.map((preset) => {
                      const active = subtitleSettings.preset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            setSubtitleSettings((prev) => ({
                              ...prev,
                              preset: preset.id,
                            }))
                          }
                          className={`flex min-h-[38px] cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? "border-[#1E3A8A] bg-[#EFF6FF] text-[#1E3A8A] dark:border-[#60A5FA] dark:bg-[#1E293B] dark:text-[#60A5FA]"
                              : "border-[#E5DFD3] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB]"
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 rounded-full border border-black/20"
                            style={{ backgroundColor: preset.swatchHex }}
                          />
                          <span>{preset.labelKh}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Font size, Font family, Position */}
                <div className="space-y-3 border-t border-[#E5DFD3] pt-3 dark:border-[#2C2924]">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs font-medium text-[#1C1917] dark:text-[#F5F2EB]">
                      <label htmlFor="sub-fontsize">ទំហំអក្សរក្នុងវីដេអូ</label>
                      <span className="font-mono-tabular">
                        {subtitleSettings.fontSize}px
                      </span>
                    </div>
                    <input
                      id="sub-fontsize"
                      type="range"
                      min={22}
                      max={42}
                      step={2}
                      value={subtitleSettings.fontSize}
                      onChange={(e) =>
                        setSubtitleSettings((prev) => ({
                          ...prev,
                          fontSize: parseInt(e.target.value, 10),
                        }))
                      }
                      className="speed-slider w-full bg-[#E5DFD3] dark:bg-[#36312B]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <span className="block text-xs font-medium text-[#57534E] dark:text-[#A8A29E]">
                        ពុម្ពអក្សរខ្មែរ
                      </span>
                      <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#F2EDE4] p-1 dark:bg-[#141311]">
                        <button
                          type="button"
                          onClick={() =>
                            setSubtitleSettings((prev) => ({ ...prev, fontStyle: "sans" }))
                          }
                          className={`min-h-[32px] cursor-pointer rounded-md text-xs font-medium ${
                            subtitleSettings.fontStyle === "sans"
                              ? "bg-white text-[#1C1917] shadow-xs dark:bg-[#2A2621] dark:text-[#F5F2EB]"
                              : "text-[#57534E] dark:text-[#A8A29E]"
                          }`}
                        >
                          Sans
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSubtitleSettings((prev) => ({ ...prev, fontStyle: "serif" }))
                          }
                          className={`min-h-[32px] cursor-pointer rounded-md text-xs font-medium ${
                            subtitleSettings.fontStyle === "serif"
                              ? "bg-white text-[#1C1917] shadow-xs dark:bg-[#2A2621] dark:text-[#F5F2EB]"
                              : "text-[#57534E] dark:text-[#A8A29E]"
                          }`}
                        >
                          Serif
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor="sub-pos"
                        className="block text-xs font-medium text-[#57534E] dark:text-[#A8A29E]"
                      >
                        ទីតាំងលើអេក្រង់
                      </label>
                      <select
                        id="sub-pos"
                        value={subtitleSettings.position}
                        onChange={(e) =>
                          setSubtitleSettings((prev) => ({
                            ...prev,
                            position: e.target.value as SubtitleSettings["position"],
                          }))
                        }
                        className="min-h-[38px] w-full cursor-pointer rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] px-2.5 text-xs font-medium text-[#1C1917] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB]"
                      >
                        <option value="bottom">បាតវីដេអូ</option>
                        <option value="lower_third">ខាងក្រោមបន្តិច</option>
                        <option value="center">កណ្តាលអេក្រង់</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[#57534E] dark:text-[#A8A29E]">
                      ប្រវែងអក្សរបង្ហាញលើអេក្រង់ម្តងៗ
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {SCREEN_LENGTH_OPTIONS.map((opt) => {
                        const active = subtitleSettings.maxWordsOnScreen === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setSubtitleSettings((prev) => ({
                                ...prev,
                                maxWordsOnScreen: opt.value,
                              }))
                            }
                            className={`min-h-[36px] cursor-pointer rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                              active
                                ? "border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#2563EB] dark:bg-[#2563EB]"
                                : "border-[#E5DFD3] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB]"
                            }`}
                          >
                            {opt.labelKh}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Backdrop Toggle On/Off + Style Selector */}
                  <div className="space-y-2.5 border-t border-[#E5DFD3] pt-3 dark:border-[#2C2924]">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <span className="block text-xs font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                          ផ្ទាំងពីក្រោយអក្សរ
                        </span>
                        <span className="text-[11px] text-[#78716C] dark:text-[#A8A29E]">
                          បិទ ឬបើកប្រអប់ពណ៌ពីក្រោយអក្សរលោត
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={subtitleSettings.showBackdrop}
                        onClick={() =>
                          setSubtitleSettings((prev) => ({
                            ...prev,
                            showBackdrop: !prev.showBackdrop,
                          }))
                        }
                        className={`inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                          subtitleSettings.showBackdrop
                            ? "border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#2563EB] dark:bg-[#2563EB]"
                            : "border-[#E5DFD3] bg-[#F2EDE4] text-[#57534E] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#A8A29E]"
                        }`}
                      >
                        <span>
                          {subtitleSettings.showBackdrop ? "បើកផ្ទាំង" : "បិទផ្ទាំង"}
                        </span>
                      </button>
                    </div>

                    {subtitleSettings.showBackdrop && (
                      <div className="space-y-1.5">
                        <span className="block text-xs font-medium text-[#57534E] dark:text-[#A8A29E]">
                          ជ្រើសរើសស្ទីលផ្ទាំងពីក្រោយអក្សរ
                        </span>
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                          {BACKDROP_STYLES.map((styleOpt) => {
                            const active = subtitleSettings.backdropStyle === styleOpt.id;
                            return (
                              <button
                                key={styleOpt.id}
                                type="button"
                                onClick={() =>
                                  setSubtitleSettings((prev) => ({
                                    ...prev,
                                    backdropStyle: styleOpt.id,
                                  }))
                                }
                                className={`flex min-h-[36px] cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                  active
                                    ? "border-[#1E3A8A] bg-[#EFF6FF] text-[#1E3A8A] dark:border-[#60A5FA] dark:bg-[#1E293B] dark:text-[#60A5FA]"
                                    : "border-[#E5DFD3] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB]"
                                }`}
                              >
                                <span
                                  aria-hidden="true"
                                  className={`h-3.5 w-3.5 shrink-0 rounded-sm border border-white/30 ${styleOpt.swatchClass}`}
                                />
                                <span className="truncate">{styleOpt.labelKh}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-[#1C1917] dark:text-[#F5F2EB]">
                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={subtitleSettings.showSpeakerName}
                        onChange={(e) =>
                          setSubtitleSettings((prev) => ({
                            ...prev,
                            showSpeakerName: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded accent-[#1E3A8A]"
                      />
                      <span>បង្ហាញឈ្មោះតួអង្គ</span>
                    </label>

                    <label className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={subtitleSettings.showChineseSub}
                        onChange={(e) =>
                          setSubtitleSettings((prev) => ({
                            ...prev,
                            showChineseSub: e.target.checked,
                          }))
                        }
                        className="h-4 w-4 rounded accent-[#1E3A8A]"
                      />
                      <span>បង្ហាញអក្សរចិនខាងក្រោម</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* Export MP4 + ASS + SRT */}
              <div className="space-y-3 rounded-xl border border-[#E5DFD3] bg-white p-5 dark:border-[#2C2924] dark:bg-[#1E1C19]">
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                    នាំចេញវីដេអូ និងឯកសារអក្សរលោត
                  </h3>
                  <p className="text-xs leading-relaxed text-[#57534E] dark:text-[#A8A29E]">
                    បញ្ចូលសំឡេងខ្មែរ ដកសំឡេងនិយាយដើមទុកតែសាច់ភ្លេង និងដុតភ្ជាប់អក្សរលោតចូលក្នុងឯកសារ{" "}
                    <span className="font-mono-tabular font-medium">MP4</span> តែមួយ។
                  </p>
                </div>

                {/* Auto Canvas Aspect Ratio & Frame Size Selector */}
                <div className="space-y-2 rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] p-3 dark:border-[#2C2924] dark:bg-[#141311]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                      ទំហំផ្ទាំងវីដេអូ
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[#57534E] dark:text-[#A8A29E]">
                      វីដេអូដើម៖ {sourceAspect.ratioLabel} ({sourceAspect.orientationKh}) ·{" "}
                      {sourceVideoSize.width}×{sourceVideoSize.height}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {VIDEO_CANVAS_OPTIONS.map((opt) => {
                      const active = canvasMode === opt.id;
                      const labelText =
                        opt.id === "auto"
                          ? `ស្វ័យប្រវត្តិ (${sourceAspect.ratioLabel})`
                          : opt.shortLabelKh;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setExportResult(null);
                            setCanvasMode(opt.id);
                          }}
                          className={`min-h-[34px] cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? "border-[#1E3A8A] bg-[#1E3A8A] text-white dark:border-[#2563EB] dark:bg-[#2563EB]"
                              : "border-[#E5DFD3] bg-white text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#F5F2EB]"
                          }`}
                        >
                          {labelText}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Original Vocal Removal Mode Selector */}
                <div className="space-y-1.5 rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] p-3 dark:border-[#2C2924] dark:bg-[#141311]">
                  <span className="block text-xs font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
                    បិទសំឡេងនិយាយដើម ទុកតែសាច់ភ្លេង
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "balanced" as VocalRemovalMode, label: "បិទនិយាយ · ទុកភ្លេង" },
                      { id: "strict" as VocalRemovalMode, label: "បិទស្អាតបំផុត" },
                      { id: "off" as VocalRemovalMode, label: "សំឡេងដើមទាំងអស់" },
                    ].map((opt) => {
                      const active = vocalRemovalMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            setExportResult(null);
                            setVocalRemovalMode(opt.id);
                            if (opt.id !== "off" && originalAudioVolume <= 0.15) {
                              setOriginalAudioVolume(0.45);
                            }
                          }}
                          className={`min-h-[34px] cursor-pointer rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? "border-[#065F46] bg-[#065F46] text-white dark:border-[#10B981] dark:bg-[#059669]"
                              : "border-[#E5DFD3] bg-white text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#1E1C19] dark:text-[#F5F2EB]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isExportingVideo || lines.length === 0}
                  onClick={() => void handleExportVideo()}
                  className="inline-flex min-h-[46px] w-full cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-[#1E3A8A] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF] disabled:opacity-60 dark:bg-[#2563EB] dark:hover:bg-[#3B82F6]"
                >
                  {isExportingVideo ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
                      <span>កំពុងផលិតវីដេអូ MP4...</span>
                    </>
                  ) : (
                    <>
                      <Film className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>បង្កើតវីដេអូ MP4 (មានសំឡេងខ្មែរ + អក្សរលោត)</span>
                    </>
                  )}
                </button>

                {exportResult && (
                  <div className="space-y-2.5 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] p-3.5 dark:border-[#14532D] dark:bg-[#052E16]/50">
                    <p className="text-xs font-semibold text-[#166534] dark:text-[#86EFAC]">
                      វីដេអូ MP4 រួចរាល់ · {formatFileSize(exportResult.fileSizeBytes)} ·{" "}
                      <span className="font-mono-tabular">
                        {formatTimecode(exportResult.durationSeconds)}
                        {exportResult.width && exportResult.height
                          ? ` · ${exportResult.width}×${exportResult.height}`
                          : ""}
                      </span>
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={downloadingExt !== null}
                        onClick={async () => {
                          setDownloadingExt("mp4");
                          try {
                            await triggerDramaExportDownload(
                              exportResult.downloadMp4Url,
                              projectTitle,
                              "mp4"
                            );
                          } finally {
                            setDownloadingExt(null);
                          }
                        }}
                        className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#166534] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#15803D]"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>ទាញយក MP4</span>
                      </button>
                      <button
                        type="button"
                        disabled={downloadingExt !== null}
                        onClick={async () => {
                          setDownloadingExt("mp3");
                          try {
                            await triggerDramaExportDownload(
                              exportResult.downloadAudioUrl,
                              projectTitle,
                              "mp3"
                            );
                          } finally {
                            setDownloadingExt(null);
                          }
                        }}
                        className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#86EFAC] bg-white px-3 py-1.5 text-xs font-semibold text-[#166534] hover:bg-[#DCFCE7] dark:bg-[#1E1C19] dark:text-[#86EFAC]"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>សំឡេង MP3</span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      triggerTextFileDownload(
                        buildAssPopSubtitles(
                          lines,
                          subtitleSettings,
                          targetCanvas.width,
                          targetCanvas.height
                        ),
                        `${projectTitle || "drama"}-pop-khmer.ass`
                      )
                    }
                    className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB]"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>ទាញយក ASS (លោត)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      triggerTextFileDownload(
                        buildSrtSubtitles(lines),
                        `${projectTitle || "drama"}-khmer.srt`
                      )
                    }
                    className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB]"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>ទាញយក SRT</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}
