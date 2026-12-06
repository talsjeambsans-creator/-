import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KiriVoiceStyle } from "../types";

// Minimal 48-byte silent PCM WAV used synchronously on user click to unlock
// the persistent HTMLAudioElement before awaiting VoxCPM2 TTS generation.
const SILENT_WAV_DATA_URI =
  "data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQQAAAAAAAAA";

function base64ToWavBlobUrl(base64: string, mimeType = "audio/wav"): string {
  const byteCharacters = atob(base64);
  const byteNumbers = new Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNumbers);
  const blob = new Blob([byteArray], { type: mimeType });
  return URL.createObjectURL(blob);
}

function isNotAllowedPlaybackError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === "NotAllowedError") {
    return true;
  }
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    msg.includes("not allowed by the user agent") ||
    msg.includes("user denied permission") ||
    msg.includes("user didn't interact") ||
    msg.includes("play() failed")
  );
}

function formatPlaybackError(err: unknown): string {
  if (isNotAllowedPlaybackError(err)) {
    return "កម្មវិធីរុករកបានទប់ស្កាត់ការចាក់សំឡេងដោយស្វ័យប្រវត្តិ។ សូមចុចប៊ូតុង «ព្យាយាមម្តងទៀត» ដើម្បីចាប់ផ្តើមចាក់សំឡេងភ្លាមៗ។";
  }
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  return "មិនអាចភ្ជាប់សេវាកម្មសំឡេងបានទេ។";
}

interface SentenceTimingWeight {
  sentenceIndex: number;
  startRatio: number;
  endRatio: number;
}

interface AudioChapter {
  chapterIndex: number;
  text: string;
  startSentenceIndex: number;
  endSentenceIndex: number;
  timings: SentenceTimingWeight[];
}

const MAX_CHAPTER_CHARS = 260;

/**
 * Groups sentences into natural ~260-char segments matching VoxCPM2 Khmer TTS
 * pacing while preserving proportional timing weights to track and seek sentences.
 */
function buildAudioChapters(sentences: string[]): AudioChapter[] {
  if (sentences.length === 0) return [];

  const groups: Array<{ items: Array<{ index: number; text: string }> }> = [];
  let currentItems: Array<{ index: number; text: string }> = [];
  let currentLength = 0;

  sentences.forEach((text, index) => {
    const addition = text.length + (currentItems.length > 0 ? 1 : 0);
    if (currentItems.length > 0 && currentLength + addition > MAX_CHAPTER_CHARS) {
      groups.push({ items: currentItems });
      currentItems = [{ index, text }];
      currentLength = text.length;
    } else {
      currentItems.push({ index, text });
      currentLength += addition;
    }
  });

  if (currentItems.length > 0) {
    groups.push({ items: currentItems });
  }

  return groups.map((group, chapterIndex) => {
    const totalWeight = group.items.reduce(
      (sum, item) => sum + Math.max(10, item.text.length),
      0
    );
    let cursor = 0;
    const timings: SentenceTimingWeight[] = group.items.map((item) => {
      const weight = Math.max(10, item.text.length);
      const startRatio = cursor / totalWeight;
      cursor += weight;
      const endRatio = cursor / totalWeight;
      return {
        sentenceIndex: item.index,
        startRatio,
        endRatio,
      };
    });

    return {
      chapterIndex,
      text: group.items.map((i) => i.text).join("\n"),
      startSentenceIndex: group.items[0].index,
      endSentenceIndex: group.items[group.items.length - 1].index,
      timings,
    };
  });
}

interface UseKhmerAudioPlayerOptions {
  sentences: string[];
  voiceId: string;
  speed: number;
}

export function useKhmerAudioPlayer({
  sentences,
  voiceId,
  speed,
}: UseKhmerAudioPlayerOptions) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isBrowserSpeechActive, setIsBrowserSpeechActive] = useState(false);
  const [currentSentenceIndex, setCurrentSentenceIndex] = useState<number>(0);
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const chapters = useMemo(() => buildAudioChapters(sentences), [sentences]);
  const sentencesRef = useRef<string[]>(sentences);
  sentencesRef.current = sentences;
  const browserSpeechModeRef = useRef<boolean>(false);

  // Single persistent HTMLAudioElement kept unlocked across async TTS fetches and chapters
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUnlockedRef = useRef<boolean>(false);
  const activeChapterKeyRef = useRef<string | null>(null);
  const activeChapterRef = useRef<AudioChapter | null>(null);
  const blobUrlCacheRef = useRef<Map<string, string>>(new Map());
  const inflightFetchRef = useRef<Map<string, Promise<string>>>(new Map());
  const playSessionIdRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const speedRef = useRef<number>(speed);
  const voiceIdRef = useRef<string>(voiceId);
  const chaptersRef = useRef<AudioChapter[]>(chapters);

  speedRef.current = speed;
  voiceIdRef.current = voiceId;
  chaptersRef.current = chapters;

  const getMasterAudio = useCallback((): HTMLAudioElement => {
    if (!audioRef.current) {
      const el = new Audio();
      el.preload = "auto";
      audioRef.current = el;
    }
    return audioRef.current;
  }, []);

  const applyPlaybackRate = useCallback((audio: HTMLAudioElement, rate: number) => {
    const clamped = Math.min(2.0, Math.max(0.5, rate));
    audio.playbackRate = clamped;
    if ("preservesPitch" in audio) {
      audio.preservesPitch = true;
    }
    const audioAny = audio as HTMLAudioElement & {
      mozPreservesPitch?: boolean;
      webkitPreservesPitch?: boolean;
    };
    if ("mozPreservesPitch" in audioAny) audioAny.mozPreservesPitch = true;
    if ("webkitPreservesPitch" in audioAny) audioAny.webkitPreservesPitch = true;
  }, []);

  /**
   * Synchronously primes the shared HTMLAudioElement inside a user click/tap
   * so browsers (especially Safari/Chrome in iframes) allow audio.play() after
   * a 3–8 second VoxCPM2 synthesis request completes.
   */
  const unlockAudioForGesture = useCallback(() => {
    const audio = getMasterAudio();
    audio.onended = null;
    audio.onerror = null;
    audio.ontimeupdate = null;
    audio.onloadedmetadata = null;
    try {
      audio.pause();
      audio.src = SILENT_WAV_DATA_URI;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            audioUnlockedRef.current = true;
          })
          .catch(() => {
            // Silently ignore; real play() call reports friendly Khmer message if still blocked
          });
      }
    } catch {
      // Ignore synchronous unlock failure
    }
  }, [getMasterAudio]);

  useEffect(() => {
    if (audioRef.current) {
      applyPlaybackRate(audioRef.current, speed);
    }
  }, [speed, applyPlaybackRate]);

  const stopAudioElement = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.ontimeupdate = null;
      audioRef.current.onloadedmetadata = null;
      audioRef.current.pause();
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    activeChapterKeyRef.current = null;
    activeChapterRef.current = null;
  }, []);

  const stop = useCallback(() => {
    playSessionIdRef.current += 1;
    isPlayingRef.current = false;
    browserSpeechModeRef.current = false;
    stopAudioElement();
    setIsPlaying(false);
    setIsLoading(false);
    setIsBrowserSpeechActive(false);
    setPreviewingVoiceId(null);
  }, [stopAudioElement]);

  useEffect(() => {
    stop();
    setCurrentSentenceIndex(0);
    setError(null);
  }, [sentences, stop]);

  useEffect(() => {
    return () => {
      stop();
      if (audioRef.current) {
        audioRef.current.removeAttribute("src");
        audioRef.current.load();
        audioRef.current = null;
      }
      blobUrlCacheRef.current.forEach((url) => URL.revokeObjectURL(url));
      blobUrlCacheRef.current.clear();
    };
  }, [stop]);

  const fetchAudioUrl = useCallback(async (text: string, targetVoiceId: string): Promise<string> => {
    const cacheKey = `${targetVoiceId}::${text}`;
    const existing = blobUrlCacheRef.current.get(cacheKey);
    if (existing) return existing;

    const inflight = inflightFetchRef.current.get(cacheKey);
    if (inflight) return inflight;

    const fetchPromise = (async () => {
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, voiceId: targetVoiceId }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || "មិនអាចបង្កើតសំឡេងអានបានទេ។");
      }

      const url = base64ToWavBlobUrl(data.audioBase64, data.mimeType || "audio/wav");
      blobUrlCacheRef.current.set(cacheKey, url);
      return url;
    })();

    inflightFetchRef.current.set(cacheKey, fetchPromise);
    try {
      return await fetchPromise;
    } finally {
      inflightFetchRef.current.delete(cacheKey);
    }
  }, []);

  const findChapterForSentence = useCallback(
    (sentenceIdx: number): AudioChapter | undefined => {
      return chaptersRef.current.find(
        (c) => sentenceIdx >= c.startSentenceIndex && sentenceIdx <= c.endSentenceIndex
      );
    },
    []
  );

  const seekAudioToSentence = useCallback(
    (audio: HTMLAudioElement, chapter: AudioChapter, sentenceIdx: number) => {
      const timing = chapter.timings.find((t) => t.sentenceIndex === sentenceIdx);
      if (!timing || !Number.isFinite(audio.duration) || audio.duration <= 0) {
        return;
      }
      const targetTime = Math.max(0, Math.min(audio.duration - 0.1, timing.startRatio * audio.duration));
      audio.currentTime = targetTime;
    },
    []
  );

  const playFrom = useCallback(
    async (sentenceIdx: number, overrideVoiceId?: string, isAutoAdvance = false) => {
      const chapter = findChapterForSentence(sentenceIdx);
      if (!chapter) {
        stop();
        setCurrentSentenceIndex(0);
        return;
      }

      const activeVoice = overrideVoiceId || voiceIdRef.current;
      const chapterKey = `${activeVoice}::${chapter.chapterIndex}::${chapter.text.length}`;
      const ttsCacheKey = `${activeVoice}::${chapter.text}`;

      // If the exact same chapter & voice is already loaded in audioRef, seek & play synchronously
      if (
        audioRef.current &&
        activeChapterKeyRef.current === chapterKey &&
        activeChapterRef.current &&
        Number.isFinite(audioRef.current.duration) &&
        audioRef.current.duration > 0
      ) {
        setError(null);
        setPreviewingVoiceId(null);
        setCurrentSentenceIndex(sentenceIdx);
        seekAudioToSentence(audioRef.current, activeChapterRef.current, sentenceIdx);
        applyPlaybackRate(audioRef.current, speedRef.current);
        isPlayingRef.current = true;
        setIsPlaying(true);
        setIsLoading(false);
        try {
          await audioRef.current.play();
          audioUnlockedRef.current = true;
        } catch (err: unknown) {
          isPlayingRef.current = false;
          setIsPlaying(false);
          setError(formatPlaybackError(err));
        }
        return;
      }

      const sessionId = ++playSessionIdRef.current;
      stopAudioElement();
      setPreviewingVoiceId(null);
      setError(null);
      setCurrentSentenceIndex(sentenceIdx);
      isPlayingRef.current = true;
      setIsPlaying(true);

      // Check synchronous client blob cache first so playback can start in the same click tick
      const cachedUrl = blobUrlCacheRef.current.get(ttsCacheKey);
      if (!cachedUrl) {
        setIsLoading(true);
        if (!isAutoAdvance) {
          unlockAudioForGesture();
        }
      }

      try {
        const audioUrl = cachedUrl ?? (await fetchAudioUrl(chapter.text, activeVoice));
        if (sessionId !== playSessionIdRef.current || !isPlayingRef.current) {
          return;
        }

        const audio = getMasterAudio();
        activeChapterKeyRef.current = chapterKey;
        activeChapterRef.current = chapter;

        // Prefetch the next chapter silently so multi-paragraph reading flows seamlessly
        const nextChapter = chaptersRef.current[chapter.chapterIndex + 1];
        if (nextChapter) {
          void fetchAudioUrl(nextChapter.text, activeVoice).catch(() => {});
        }

        audio.onloadedmetadata = () => {
          if (sessionId !== playSessionIdRef.current) return;
          applyPlaybackRate(audio, speedRef.current);
          if (sentenceIdx > chapter.startSentenceIndex) {
            seekAudioToSentence(audio, chapter, sentenceIdx);
          }
        };

        audio.ontimeupdate = () => {
          if (sessionId !== playSessionIdRef.current || !isPlayingRef.current) return;
          if (!Number.isFinite(audio.duration) || audio.duration <= 0) return;
          const progress = audio.currentTime / audio.duration;
          const matched = chapter.timings.find(
            (t) => progress >= t.startRatio && progress <= t.endRatio
          );
          if (matched) {
            setCurrentSentenceIndex(matched.sentenceIndex);
          }
        };

        audio.onended = () => {
          if (sessionId !== playSessionIdRef.current || !isPlayingRef.current) return;
          const followingChapter = chaptersRef.current[chapter.chapterIndex + 1];
          if (followingChapter) {
            void playFrom(followingChapter.startSentenceIndex, activeVoice, true);
          } else {
            isPlayingRef.current = false;
            setIsPlaying(false);
            setIsLoading(false);
            setCurrentSentenceIndex(0);
          }
        };

        audio.onerror = () => {
          if (sessionId !== playSessionIdRef.current) return;
          isPlayingRef.current = false;
          setIsPlaying(false);
          setIsLoading(false);
          setError("មានបញ្ហាក្នុងការចាក់សំឡេងអាន។ សូមព្យាយាមម្តងទៀត។");
        };

        audio.src = audioUrl;
        applyPlaybackRate(audio, speedRef.current);
        setIsLoading(false);
        await audio.play();
        audioUnlockedRef.current = true;
      } catch (err: unknown) {
        if (sessionId !== playSessionIdRef.current) return;
        isPlayingRef.current = false;
        setIsPlaying(false);
        setIsLoading(false);
        setError(formatPlaybackError(err));
      }
    },
    [
      applyPlaybackRate,
      fetchAudioUrl,
      findChapterForSentence,
      getMasterAudio,
      seekAudioToSentence,
      stop,
      stopAudioElement,
      unlockAudioForGesture,
    ]
  );

  const togglePlayPause = useCallback(() => {
    if (isPlayingRef.current) {
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        isPlayingRef.current = false;
        setIsPlaying(false);
        setIsLoading(false);
      } else {
        stop();
      }
      return;
    }

    if (
      audioRef.current &&
      activeChapterKeyRef.current &&
      audioRef.current.paused &&
      audioRef.current.src &&
      audioRef.current.src !== SILENT_WAV_DATA_URI
    ) {
      setError(null);
      isPlayingRef.current = true;
      setIsPlaying(true);
      applyPlaybackRate(audioRef.current, speedRef.current);
      void audioRef.current
        .play()
        .then(() => {
          audioUnlockedRef.current = true;
        })
        .catch(() => {
          void playFrom(currentSentenceIndex);
        });
      return;
    }

    void playFrom(currentSentenceIndex);
  }, [applyPlaybackRate, currentSentenceIndex, playFrom, stop]);

  const speakSentenceViaBrowser = useCallback(
    (index: number) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        setError("កម្មវិធីរុករកនេះមិនគាំទ្រសំឡេងក្នុងឧបករណ៍ទេ។");
        return;
      }

      const list = sentencesRef.current;
      if (index < 0 || index >= list.length) {
        stop();
        setCurrentSentenceIndex(0);
        return;
      }

      const sessionId = ++playSessionIdRef.current;
      stopAudioElement();
      browserSpeechModeRef.current = true;
      isPlayingRef.current = true;
      setIsBrowserSpeechActive(true);
      setIsPlaying(true);
      setIsLoading(false);
      setError(null);
      setCurrentSentenceIndex(index);

      const utterance = new SpeechSynthesisUtterance(list[index]);
      utterance.lang = "km-KH";
      utterance.rate = Math.min(2.0, Math.max(0.5, speedRef.current));

      const availableVoices = window.speechSynthesis.getVoices();
      const khmerVoice = availableVoices.find((v) =>
        v.lang.toLowerCase().startsWith("km")
      );
      if (khmerVoice) {
        utterance.voice = khmerVoice;
      }

      utterance.onend = () => {
        if (sessionId !== playSessionIdRef.current || !isPlayingRef.current) return;
        const nextIdx = index + 1;
        if (nextIdx < sentencesRef.current.length) {
          speakSentenceViaBrowser(nextIdx);
        } else {
          stop();
          setCurrentSentenceIndex(0);
        }
      };

      utterance.onerror = (ev) => {
        if (sessionId !== playSessionIdRef.current) return;
        stop();
        if (ev.error === "not-allowed") {
          setError(
            "កម្មវិធីរុករកបានទប់ស្កាត់ការចាក់សំឡេង។ សូមចុចប៊ូតុងចាក់សំឡេងម្តងទៀត។"
          );
        } else {
          setError("ឧបករណ៍នេះមិនមានកញ្ចប់សំឡេងភាសាខ្មែរដំឡើងស្រាប់ទេ។");
        }
      };

      window.speechSynthesis.speak(utterance);
    },
    [stop, stopAudioElement]
  );

  const prevSentence = useCallback(() => {
    const target = Math.max(0, currentSentenceIndex - 1);
    if (browserSpeechModeRef.current && isPlayingRef.current) {
      speakSentenceViaBrowser(target);
    } else if (isPlayingRef.current || activeChapterKeyRef.current) {
      void playFrom(target);
    } else {
      setCurrentSentenceIndex(target);
    }
  }, [currentSentenceIndex, playFrom, speakSentenceViaBrowser]);

  const nextSentence = useCallback(() => {
    const target = Math.min(sentences.length - 1, currentSentenceIndex + 1);
    if (browserSpeechModeRef.current && isPlayingRef.current) {
      speakSentenceViaBrowser(target);
    } else if (isPlayingRef.current || activeChapterKeyRef.current) {
      void playFrom(target);
    } else {
      setCurrentSentenceIndex(target);
    }
  }, [currentSentenceIndex, playFrom, sentences.length, speakSentenceViaBrowser]);

  const switchVoiceDuringPlayback = useCallback(
    (newVoiceId: string) => {
      voiceIdRef.current = newVoiceId;
      if (isPlayingRef.current) {
        browserSpeechModeRef.current = false;
        setIsBrowserSpeechActive(false);
        void playFrom(currentSentenceIndex, newVoiceId);
      } else {
        stopAudioElement();
      }
    },
    [currentSentenceIndex, playFrom, stopAudioElement]
  );

  const previewVoice = useCallback(
    async (voice: KiriVoiceStyle) => {
      if (previewingVoiceId === voice.id) {
        stop();
        return;
      }

      const sessionId = ++playSessionIdRef.current;
      stopAudioElement();
      browserSpeechModeRef.current = false;
      isPlayingRef.current = false;
      setIsBrowserSpeechActive(false);
      setIsPlaying(false);
      setIsLoading(false);
      setError(null);
      setPreviewingVoiceId(voice.id);

      const cachedSampleUrl = !voice.previewAudioUrl
        ? blobUrlCacheRef.current.get(`${voice.id}::${voice.sampleKh}`)
        : undefined;

      // Prime persistent audio element synchronously before any async TTS request
      if (!voice.previewAudioUrl && !cachedSampleUrl) {
        unlockAudioForGesture();
      }

      try {
        const audioUrl = voice.previewAudioUrl
          ? `/api/voices/preview?id=${encodeURIComponent(voice.id)}`
          : (cachedSampleUrl ?? (await fetchAudioUrl(voice.sampleKh, voice.id)));
        if (sessionId !== playSessionIdRef.current) return;

        const audio = getMasterAudio();
        audio.onloadedmetadata = () => {
          if (sessionId !== playSessionIdRef.current) return;
          applyPlaybackRate(audio, speedRef.current);
        };
        audio.ontimeupdate = null;
        audio.onended = () => {
          if (sessionId === playSessionIdRef.current) {
            setPreviewingVoiceId(null);
          }
        };
        audio.onerror = () => {
          if (sessionId === playSessionIdRef.current) {
            setPreviewingVoiceId(null);
            setError("មិនអាចសាកល្បងសំឡេងបានទេ។");
          }
        };

        audio.src = audioUrl;
        applyPlaybackRate(audio, speedRef.current);
        await audio.play();
        audioUnlockedRef.current = true;
      } catch (err: unknown) {
        if (sessionId === playSessionIdRef.current) {
          setPreviewingVoiceId(null);
          setError(formatPlaybackError(err));
        }
      }
    },
    [
      applyPlaybackRate,
      fetchAudioUrl,
      getMasterAudio,
      previewingVoiceId,
      stop,
      stopAudioElement,
      unlockAudioForGesture,
    ]
  );

  return {
    isPlaying,
    isLoading,
    isBrowserSpeechActive,
    currentSentenceIndex,
    previewingVoiceId,
    error,
    setError,
    unlockAudioForGesture,
    playFrom,
    playViaBrowserSpeech: speakSentenceViaBrowser,
    togglePlayPause,
    prevSentence,
    nextSentence,
    stop,
    previewVoice,
    switchVoiceDuringPlayback,
  };
}
