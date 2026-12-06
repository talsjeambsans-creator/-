import { Moon, Sun, Type } from "lucide-react";
import { FontSizeOption, FontStyleOption } from "../types";

interface SpeedAndComfortControlsProps {
  speed: number;
  fontSize: FontSizeOption;
  fontStyle: FontStyleOption;
  darkMode: boolean;
  onChangeSpeed: (speed: number) => void;
  onChangeFontSize: (size: FontSizeOption) => void;
  onChangeFontStyle: (style: FontStyleOption) => void;
  onToggleDarkMode: () => void;
}

const SPEED_PRESETS = [
  { value: 0.75, label: "០.៧៥× យឺតច្បាស់" },
  { value: 1.0, label: "១.០× ធម្មតា" },
  { value: 1.25, label: "១.២៥× រហ័ស" },
  { value: 1.5, label: "១.៥× លឿន" },
];

const FONT_SIZE_OPTIONS: Array<{ value: FontSizeOption; label: string }> = [
  { value: 18, label: "តូច" },
  { value: 22, label: "ល្មម" },
  { value: 26, label: "ធំ" },
  { value: 32, label: "ធំខ្លាំង" },
];

export function SpeedAndComfortControls({
  speed,
  fontSize,
  fontStyle,
  darkMode,
  onChangeSpeed,
  onChangeFontSize,
  onChangeFontStyle,
  onToggleDarkMode,
}: SpeedAndComfortControlsProps) {
  const sliderPercent = ((speed - 0.5) / 1.5) * 100;

  return (
    <div className="rounded-xl border border-[#E5DFD3] bg-white p-5 space-y-6 dark:border-[#2C2924] dark:bg-[#1E1C19]">
      {/* Reading Speed Control */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-4">
          <label
            htmlFor="reading-speed-slider"
            className="text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB]"
          >
            កំណត់ល្បឿនអានសំឡេង
          </label>
          <span className="font-mono-tabular text-base font-semibold text-[#1E3A8A] dark:text-[#60A5FA]">
            {speed.toFixed(2)}×
          </span>
        </div>

        <input
          id="reading-speed-slider"
          type="range"
          min={0.5}
          max={2.0}
          step={0.05}
          value={speed}
          onChange={(e) => onChangeSpeed(parseFloat(e.target.value))}
          className="speed-slider w-full"
          style={{
            background: darkMode
              ? `linear-gradient(to right, #60A5FA ${sliderPercent}%, #36312B ${sliderPercent}%)`
              : `linear-gradient(to right, #1E3A8A ${sliderPercent}%, #E5DFD3 ${sliderPercent}%)`,
          }}
        />

        <div className="flex items-center justify-between text-xs text-[#78716C] dark:text-[#A8A29E]">
          <span>យឺតច្បាស់ (0.50×)</span>
          <span>ធម្មតា (1.00×)</span>
          <span>លឿន (2.00×)</span>
        </div>

        <div className="grid grid-cols-2 gap-2 pt-1">
          {SPEED_PRESETS.map((preset) => {
            const active = Math.abs(speed - preset.value) < 0.03;
            return (
              <button
                key={preset.value}
                type="button"
                onClick={() => onChangeSpeed(preset.value)}
                className={`min-h-[40px] cursor-pointer whitespace-nowrap rounded-lg px-2.5 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E3A8A] ${
                  active
                    ? "bg-[#1E3A8A] text-white dark:bg-[#2563EB]"
                    : "bg-[#F2EDE4] text-[#44403C] hover:bg-[#E5DFD3] dark:bg-[#2A2621] dark:text-[#D6D3D1] dark:hover:bg-[#36312B]"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      <hr className="border-[#E5DFD3] dark:border-[#2C2924]" />

      {/* Font Size for All Ages */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1C1917] dark:text-[#F5F2EB]">
            <Type className="h-4 w-4 text-[#78716C] dark:text-[#A8A29E]" aria-hidden="true" />
            <span>ទំហំអក្សរអាន</span>
          </span>
          <span className="font-mono-tabular text-xs text-[#78716C] dark:text-[#A8A29E]">
            {fontSize}px
          </span>
        </div>

        <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-[#F2EDE4] p-1 dark:bg-[#2A2621]">
          {FONT_SIZE_OPTIONS.map((opt) => {
            const active = fontSize === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChangeFontSize(opt.value)}
                className={`min-h-[40px] cursor-pointer whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "bg-white text-[#1C1917] shadow-sm dark:bg-[#1E1C19] dark:text-[#F5F2EB]"
                    : "text-[#57534E] hover:text-[#1C1917] dark:text-[#A8A29E] dark:hover:text-[#F5F2EB]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Font Style & Day/Night Reading Mode */}
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onChangeFontStyle("sans")}
            className={`min-h-[40px] cursor-pointer whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
              fontStyle === "sans"
                ? "border-[#1E3A8A] bg-[#EFF6FF] text-[#1E3A8A] dark:border-[#60A5FA] dark:bg-[#1E293B] dark:text-[#93C5FD]"
                : "border-[#E5DFD3] bg-transparent text-[#57534E] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:text-[#A8A29E] dark:hover:bg-[#2A2621]"
            }`}
          >
            អក្សរទំនើប
          </button>

          <button
            type="button"
            onClick={() => onChangeFontStyle("serif")}
            className={`min-h-[40px] cursor-pointer whitespace-nowrap rounded-lg border px-3 py-2 font-khmer-serif text-xs font-medium transition-colors ${
              fontStyle === "serif"
                ? "border-[#1E3A8A] bg-[#EFF6FF] text-[#1E3A8A] dark:border-[#60A5FA] dark:bg-[#1E293B] dark:text-[#93C5FD]"
                : "border-[#E5DFD3] bg-transparent text-[#57534E] hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:text-[#A8A29E] dark:hover:bg-[#2A2621]"
            }`}
          >
            អក្សរក្បាច់សៀវភៅ
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleDarkMode}
          className="flex min-h-[42px] w-full cursor-pointer items-center justify-between rounded-lg border border-[#E5DFD3] bg-[#FBF9F5] px-3.5 py-2 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#F2EDE4] dark:border-[#2C2924] dark:bg-[#141311] dark:text-[#F5F2EB] dark:hover:bg-[#2A2621]"
        >
          <span>{darkMode ? "ប្ដូរទៅរបៀបពន្លឺថ្ងៃ" : "ប្ដូរទៅរបៀបអានពេលយប់"}</span>
          {darkMode ? (
            <Sun className="h-4 w-4 text-[#FBBF24]" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4 text-[#57534E]" aria-hidden="true" />
          )}
        </button>
      </div>
    </div>
  );
}
