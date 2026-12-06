import type {
  DramaDialogueLine,
  DramaWordTiming,
  SubtitleSettings,
  VideoCanvasMode,
} from "../types.ts";

type SegmenterInstance = {
  segment(input: string): Iterable<{ segment: string; isWordLike?: boolean }>;
};

let cachedKhmerSegmenter: SegmenterInstance | null | undefined;

function getKhmerSegmenter(): SegmenterInstance | null {
  if (cachedKhmerSegmenter !== undefined) return cachedKhmerSegmenter;
  try {
    const IntlWithSegmenter = Intl as unknown as {
      Segmenter?: new (
        locale: string,
        opts: { granularity: "word" | "grapheme" | "sentence" }
      ) => SegmenterInstance;
    };
    if (typeof IntlWithSegmenter.Segmenter === "function") {
      cachedKhmerSegmenter = new IntlWithSegmenter.Segmenter("km", {
        granularity: "word",
      });
    } else {
      cachedKhmerSegmenter = null;
    }
  } catch {
    cachedKhmerSegmenter = null;
  }
  return cachedKhmerSegmenter;
}

const PUNCTUATION_ATTACH_RE = /^[។៕៖?!,.;:…"'”’)\]]+$/;

export function segmentKhmerWords(text: string): string[] {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];

  const segmenter = getKhmerSegmenter();
  if (!segmenter) {
    return cleaned.split(/\s+/).filter(Boolean);
  }

  const tokens: string[] = [];
  for (const seg of segmenter.segment(cleaned)) {
    const piece = seg.segment;
    if (!piece || /^\s+$/.test(piece)) continue;
    if (PUNCTUATION_ATTACH_RE.test(piece) && tokens.length > 0) {
      tokens[tokens.length - 1] += piece;
    } else if (seg.isWordLike || /[\u1780-\u17FF\w]/.test(piece)) {
      tokens.push(piece);
    } else if (tokens.length > 0) {
      tokens[tokens.length - 1] += piece;
    } else {
      tokens.push(piece);
    }
  }

  return tokens.filter(Boolean);
}

export function computeWordTimings(
  text: string,
  startSec: number,
  durationSec: number
): DramaWordTiming[] {
  const words = segmentKhmerWords(text);
  if (words.length === 0) return [];

  const safeStart = Math.max(0, startSec);
  const safeDuration = Math.max(0.4, durationSec);

  // Weight duration by base consonant/character length (minimum weight 2 per word)
  const weights = words.map((w) => Math.max(2, w.replace(/[\u17B6-\u17D3\s]/g, "").length || w.length));
  const totalWeight = weights.reduce((acc, val) => acc + val, 0);

  let cursor = safeStart;
  return words.map((word, idx) => {
    const slice = (weights[idx] / totalWeight) * safeDuration;
    const wStart = Number(cursor.toFixed(3));
    const wEnd =
      idx === words.length - 1
        ? Number((safeStart + safeDuration).toFixed(3))
        : Number((cursor + slice).toFixed(3));
    cursor += slice;
    return {
      word,
      startSec: wStart,
      endSec: Math.max(wStart + 0.06, wEnd),
    };
  });
}

export function rebaseWordTimings(
  words: DramaWordTiming[],
  newStartSec: number,
  newEndSec: number
): DramaWordTiming[] {
  if (!words.length) return [];
  const oldStart = words[0].startSec;
  const oldSpan = Math.max(0.1, words[words.length - 1].endSec - oldStart);
  const newSpan = Math.max(0.3, newEndSec - newStartSec);
  const scale = newSpan / oldSpan;

  return words.map((w, idx) => {
    const startSec = Number((newStartSec + (w.startSec - oldStart) * scale).toFixed(3));
    const endSec =
      idx === words.length - 1
        ? Number((newStartSec + newSpan).toFixed(3))
        : Number((newStartSec + (w.endSec - oldStart) * scale).toFixed(3));
    return {
      word: w.word,
      startSec,
      endSec: Math.max(startSec + 0.06, endSec),
    };
  });
}

function formatSrtTimestamp(sec: number): string {
  const clamped = Math.max(0, sec);
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = Math.floor(clamped % 60);
  const ms = Math.round((clamped - Math.floor(clamped)) * 1000);
  return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function buildSrtSubtitles(lines: DramaDialogueLine[]): string {
  return lines
    .slice()
    .sort((a, b) => a.startSec - b.startSec)
    .map((line, index) => {
      const start = formatSrtTimestamp(line.startSec);
      const end = formatSrtTimestamp(Math.max(line.startSec + 0.4, line.endSec));
      return `${index + 1}\n${start} --> ${end}\n${line.khmerText.trim()}\n`;
    })
    .join("\n");
}

export function paginateWordsForScreen(
  words: DramaWordTiming[],
  maxWords = 4,
  maxChars = 28
): DramaWordTiming[][] {
  if (!words.length) return [];
  if (maxWords >= 12) return [words];

  const chunks: DramaWordTiming[][] = [];
  let current: DramaWordTiming[] = [];
  let currentChars = 0;

  for (const word of words) {
    const wordLen = word.word.length;
    const wouldExceedWords = current.length >= maxWords;
    const wouldExceedChars = current.length > 0 && currentChars + 1 + wordLen > maxChars;

    if (current.length > 0 && (wouldExceedWords || wouldExceedChars)) {
      chunks.push(current);
      current = [word];
      currentChars = wordLen;
    } else {
      current.push(word);
      currentChars += (current.length > 1 ? 1 : 0) + wordLen;
    }
  }

  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks;
}

function formatAssTimestamp(sec: number): string {
  const clamped = Math.max(0, sec);
  const hours = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = Math.floor(clamped % 60);
  const cs = Math.min(99, Math.round((clamped - Math.floor(clamped)) * 100));
  return `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function escapeAssText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/\{/g, "(").replace(/\}/g, ")").replace(/\r?\n/g, "\\N");
}

const KNOWN_ASPECT_RATIOS: Array<{ w: number; h: number; label: string }> = [
  { w: 9, h: 16, label: "9:16" },
  { w: 4, h: 5, label: "4:5" },
  { w: 3, h: 4, label: "3:4" },
  { w: 1, h: 1, label: "1:1" },
  { w: 4, h: 3, label: "4:3" },
  { w: 16, h: 10, label: "16:10" },
  { w: 16, h: 9, label: "16:9" },
  { w: 21, h: 9, label: "21:9" },
];

function toEvenDimension(val: number, fallback: number): number {
  const safe = Number.isFinite(val) && val > 1 ? val : fallback;
  return Math.max(2, Math.round(safe / 2) * 2);
}

function gcdInt(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return Math.max(1, x);
}

export function describeVideoAspect(width: number, height: number): {
  ratioLabel: string;
  orientationKh: string;
  isPortrait: boolean;
} {
  const safeW = Math.max(2, Math.round(width || 1280));
  const safeH = Math.max(2, Math.round(height || 720));
  const ratio = safeW / safeH;

  let bestLabel = "";
  let bestRelErr = Infinity;
  for (const cand of KNOWN_ASPECT_RATIOS) {
    const candRatio = cand.w / cand.h;
    const relErr = Math.abs(ratio - candRatio) / candRatio;
    if (relErr <= 0.065 && relErr < bestRelErr) {
      bestRelErr = relErr;
      bestLabel = cand.label;
    }
  }

  if (!bestLabel) {
    const d = gcdInt(safeW, safeH);
    const rw = Math.round(safeW / d);
    const rh = Math.round(safeH / d);
    if (rw <= 32 && rh <= 32) {
      bestLabel = `${rw}:${rh}`;
    } else if (ratio >= 1) {
      bestLabel = `${Number(ratio.toFixed(2))}:1`;
    } else {
      bestLabel = `1:${Number((1 / ratio).toFixed(2))}`;
    }
  }

  const isSquare = Math.abs(ratio - 1) <= 0.04;
  const isPortrait = !isSquare && safeH > safeW;
  const orientationKh = isSquare ? "ការ៉េ" : isPortrait ? "បញ្ឈរ" : "ផ្តេក";

  return {
    ratioLabel: bestLabel,
    orientationKh,
    isPortrait,
  };
}

export function resolveTargetVideoCanvas(
  sourceWidth: number,
  sourceHeight: number,
  canvasMode: VideoCanvasMode = "auto"
): {
  width: number;
  height: number;
  ratioLabel: string;
  orientationKh: string;
  isPortrait: boolean;
} {
  const srcW = toEvenDimension(sourceWidth, 1280);
  const srcH = toEvenDimension(sourceHeight, 720);
  const highRes = Math.max(srcW, srcH) >= 1600;

  let width = srcW;
  let height = srcH;

  if (canvasMode === "16:9") {
    width = highRes ? 1920 : 1280;
    height = highRes ? 1080 : 720;
  } else if (canvasMode === "9:16") {
    width = highRes ? 1080 : 720;
    height = highRes ? 1920 : 1280;
  } else if (canvasMode === "1:1") {
    width = highRes ? 1080 : 720;
    height = highRes ? 1080 : 720;
  } else if (canvasMode === "4:5") {
    width = highRes ? 864 : 720;
    height = highRes ? 1080 : 900;
  } else if (canvasMode === "4:3") {
    width = highRes ? 1440 : 960;
    height = highRes ? 1080 : 720;
  }

  const meta = describeVideoAspect(width, height);
  return {
    width,
    height,
    ...meta,
  };
}

export function buildAssPopSubtitles(
  lines: DramaDialogueLine[],
  settings: SubtitleSettings,
  videoWidth = 1280,
  videoHeight = 720
): string {
  const fontName = settings.fontStyle === "serif" ? "Noto Serif Khmer" : "Noto Sans Khmer";
  const shortSide = Math.min(videoWidth, videoHeight);
  const isPortrait = videoHeight > videoWidth;
  const baseScale = isPortrait ? 0.056 : 0.064;
  const fontSize = Math.round(
    (settings.fontSize / 32) * Math.max(30, Math.round(shortSide * baseScale))
  );

  // ASS colors use &HAABBGGRR
  const palette: Record<
    SubtitleSettings["preset"],
    { primary: string; secondary: string; outline: string }
  > = {
    gold_pop: {
      primary: "&H0015CCFA&", // Warm Gold (#FACC15)
      secondary: "&H00FFFFFF&", // Crisp White before spoken
      outline: "&H000D0B0A&",
    },
    cinema_white: {
      primary: "&H00FFFFFF&",
      secondary: "&H44D6D3D1&",
      outline: "&H00000000&",
    },
    jade_glow: {
      primary: "&H0099D334&", // Emerald/Jade (#34D399)
      secondary: "&H00F5F5F4&",
      outline: "&H000F172A&",
    },
    imperial_crimson: {
      primary: "&H008571FB&", // Coral/Rose (#FB7185)
      secondary: "&H00FEF3C7&",
      outline: "&H001C1014&",
    },
  };

  const backdropPalette: Record<string, string> = {
    dark_glass: "&H66000000&",
    solid_black: "&H18000000&",
    midnight_indigo: "&H282A170F&",
    imperial_crimson: "&H280A0A45&",
    amber_gold: "&H28031A45&",
  };

  const showBackdrop = settings.showBackdrop !== false;
  const boxColor = backdropPalette[settings.backdropStyle || "dark_glass"] || "&H66000000&";
  const borderStyle = showBackdrop ? 3 : 1;

  const colors = palette[settings.preset] || palette.gold_pop;
  const outlineColor = showBackdrop ? boxColor : colors.outline;
  const backColor = showBackdrop ? boxColor : "&H90000000&";
  const outlineWidth = showBackdrop
    ? Math.max(6, Math.round(shortSide * 0.013))
    : Math.max(2.4, Number((shortSide * 0.0045).toFixed(1)));

  const alignment = settings.position === "center" ? 5 : 2;
  const marginH = Math.max(24, Math.round(videoWidth * 0.045));
  const marginV =
    settings.position === "lower_third"
      ? Math.round(videoHeight * 0.14)
      : settings.position === "bottom"
        ? Math.round(videoHeight * 0.06)
        : 20;

  const header = `[Script Info]
Title: Reaksmey Chinese Drama Khmer Dubbing
ScriptType: v4.00+
PlayResX: ${videoWidth}
PlayResY: ${videoHeight}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,${fontName},${fontSize},${colors.primary},${colors.secondary},${outlineColor},${backColor},-1,0,0,0,100,100,0,0,${borderStyle},${outlineWidth},1.5,${alignment},${marginH},${marginH},${marginV},1
Style: Speaker,${fontName},${Math.max(20, Math.round(fontSize * 0.66))},&H00E7E5E4,&H00E7E5E4,&H00000000,&H99000000,-1,0,0,0,100,100,0,0,1,2.2,1.2,${alignment},${marginH},${marginH},${marginV + fontSize + Math.round(shortSide * 0.024)},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const events: string[] = [];
  const sorted = lines.slice().sort((a, b) => a.startSec - b.startSec);
  const maxWords = settings.maxWordsOnScreen || 4;
  const maxChars = isPortrait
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

  for (const line of sorted) {
    const lineStart = Math.max(0, line.startSec);
    const lineEnd = Math.max(lineStart + 0.4, line.endSec);

    const words =
      line.words && line.words.length > 0
        ? line.words
        : computeWordTimings(line.khmerText, lineStart, lineEnd - lineStart);

    const pages = paginateWordsForScreen(words, maxWords, maxChars);

    for (let pIdx = 0; pIdx < pages.length; pIdx++) {
      const pageWords = pages[pIdx];
      const pageStart = pIdx === 0 ? lineStart : pageWords[0].startSec;
      const pageEnd =
        pIdx === pages.length - 1
          ? lineEnd
          : Math.max(pageWords[pageWords.length - 1].endSec, pages[pIdx + 1][0].startSec);

      const startStr = formatAssTimestamp(pageStart);
      const endStr = formatAssTimestamp(Math.max(pageStart + 0.25, pageEnd));

      if (settings.showSpeakerName && line.speakerNameKh.trim()) {
        events.push(
          `Dialogue: 0,${startStr},${endStr},Speaker,,0,0,0,,${escapeAssText(line.speakerNameKh.trim() + "៖")}`
        );
      }

      if (settings.animation === "pop") {
        const parts = pageWords.map((w) => {
          const relStartMs = Math.max(0, Math.round((w.startSec - pageStart) * 1000));
          const relMidMs = Math.max(
            relStartMs + 90,
            Math.round(((w.startSec + w.endSec) * 0.5 - pageStart) * 1000)
          );
          const relEndMs = Math.max(relMidMs + 90, Math.round((w.endSec - pageStart) * 1000));
          const durCs = Math.max(8, Math.round((w.endSec - w.startSec) * 100));
          return `{\\kf${durCs}\\t(${relStartMs},${relMidMs},\\fscx116\\fscy116)\\t(${relMidMs},${relEndMs},\\fscx100\\fscy100)}${escapeAssText(w.word)}`;
        });
        events.push(`Dialogue: 1,${startStr},${endStr},Default,,0,0,0,,${parts.join(" ")}`);
      } else if (settings.animation === "reveal") {
        const parts = pageWords.map((w) => {
          const relStartMs = Math.max(0, Math.round((w.startSec - pageStart) * 1000));
          const relInEndMs = relStartMs + 120;
          return `{\\alpha&HFF&\\t(${relStartMs},${relInEndMs},\\alpha&H00&\\fscx112\\fscy112)\\t(${relInEndMs},${relInEndMs + 120},\\fscx100\\fscy100)}${escapeAssText(w.word)}`;
        });
        events.push(`Dialogue: 1,${startStr},${endStr},Default,,0,0,0,,${parts.join(" ")}`);
      } else {
        const parts = pageWords.map((w) => {
          const durCs = Math.max(8, Math.round((w.endSec - w.startSec) * 100));
          return `{\\kf${durCs}}${escapeAssText(w.word)}`;
        });
        events.push(`Dialogue: 1,${startStr},${endStr},Default,,0,0,0,,${parts.join(" ")}`);
      }
    }
  }

  return header + events.join("\n") + "\n";
}
