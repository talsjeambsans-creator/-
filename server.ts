import "dotenv/config";
import { GoogleGenAI, Type } from "@google/genai";
import { execFile } from "child_process";
import crypto from "crypto";
import express from "express";
import fs from "fs";
import http from "http";
import path from "path";
import { fileURLToPath } from "url";
import { promisify } from "util";
import { createServer as createViteServer } from "vite";
import type {
  DramaDialogueLine,
  DramaWordTiming,
  SubtitleSettings,
  VideoCanvasMode,
  VocalRemovalMode,
} from "./src/types.ts";
import {
  buildAssPopSubtitles,
  buildSrtSubtitles,
  resolveTargetVideoCanvas,
  segmentKhmerWords,
} from "./src/utils/khmerWordTiming.ts";

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const KIRITTS_WEB_URL = "https://www.kiritts.com/?locale=en";
const KIRITTS_DASHBOARD_URL = "https://www.kiritts.com/dashboard";
const KIRITTS_API_BASE = "https://api.kiritts.com/v1";

const VOXCPM2_REPO_URL = "https://github.com/chomroeun123/voxcpm2-khmer-tts-";
const VOXCPM2_PRESETS_RAW_URL =
  "https://raw.githubusercontent.com/chomroeun123/voxcpm2-khmer-tts-/main/resources/voice_presets.json";
const VOXCPM2_BASE_URL = (
  process.env.VOXCPM2_API_URL?.trim() || "https://openbmb-voxcpm-demo.hf.space"
).replace(/\/+$/, "");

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
  ttsStyleInstruction: string;
  sourceUrl: string;
}

interface RawKiriVoice {
  id: number;
  name: string;
  gender: string;
  category?: string;
  is_default?: boolean;
  audio_url?: string;
  ref_text?: string;
}

interface VoxCpmPresetRaw {
  style: string;
  cfg_value?: number;
  inference_timesteps?: number;
}

const DEFAULT_VOXCPM_PRESETS: Record<string, VoxCpmPresetRaw> = {
  storyteller: {
    style: "Warm, expressive, gentle storytelling voice, natural pauses, engaging tone",
    cfg_value: 2.2,
    inference_timesteps: 12,
  },
  teacher: {
    style: "Calm, patient, encouraging educator voice, clear pronunciation, measured pace",
    cfg_value: 2.0,
    inference_timesteps: 10,
  },
  news_anchor: {
    style: "Clear, confident, articulate broadcast narrator, medium-steady pace, neutral studio tone",
    cfg_value: 2.0,
    inference_timesteps: 10,
  },
  short_reel: {
    style: "Energetic, youthful, crisp social media presenter, slightly faster upbeat pace",
    cfg_value: 2.0,
    inference_timesteps: 10,
  },
};

const VOXCPM_PRESET_KHMER_META: Record<
  string,
  { khmerName: string; name: string; gender: "Female" | "Male"; roleKh: string; descriptionKh: string; gradient: string }
> = {
  storyteller: {
    khmerName: "អ្នកនិទានរឿង",
    name: "VoxCPM2 Storyteller",
    gender: "Female",
    roleKh: "VoxCPM2 · ទន់ភ្លន់ និងរស់រវើក",
    descriptionKh: "ស្ទីលនិទានរឿងពី VoxCPM2 Khmer Kit មានទឹកដមកក់ក្តៅ និងការឈប់សម្រាកតាមប្រយោគយ៉ាងធម្មជាតិ។",
    gradient: "linear-gradient(135deg, #d97706 0%, #7c3aed 100%)",
  },
  teacher: {
    khmerName: "គ្រូបង្រៀន",
    name: "VoxCPM2 Teacher",
    gender: "Female",
    roleKh: "VoxCPM2 · ច្បាស់លាស់ និងអត់ធ្មត់",
    descriptionKh: "ស្ទីលគ្រូបង្រៀនពី VoxCPM2 Khmer Kit អានយឺតច្បាស់ល្អ ស័ក្តិសមសម្រាប់មេរៀន កុមារ និងមនុស្សចាស់។",
    gradient: "linear-gradient(135deg, #059669 0%, #2563eb 100%)",
  },
  news_anchor: {
    khmerName: "អ្នកអានព័ត៌មាន",
    name: "VoxCPM2 News Anchor",
    gender: "Male",
    roleKh: "VoxCPM2 · ម៉ឺងម៉ាត់ និងស្ទាត់ជំនាញ",
    descriptionKh: "ស្ទីលអ្នកប្រកាសព័ត៌មានពី VoxCPM2 Khmer Kit មានទម្ងន់ ច្បាស់លាស់ និងស្ថិរភាពខ្ពស់។",
    gradient: "linear-gradient(135deg, #1e3a8a 0%, #475569 100%)",
  },
  short_reel: {
    khmerName: "អ្នកបង្ហាញរហ័ស",
    name: "VoxCPM2 Short Reel",
    gender: "Female",
    roleKh: "VoxCPM2 · ស្វាហាប់ និងទំនើប",
    descriptionKh: "ស្ទីលបែបវីដេអូខ្លីពី VoxCPM2 Khmer Kit មានភាពស្វាហាប់ រស់រវើក និងទាក់ទាញ។",
    gradient: "linear-gradient(135deg, #e11d48 0%, #f59e0b 100%)",
  },
};

const VERIFIED_KIRITTS_DASHBOARD_VOICES: RawKiriVoice[] = [
  { id: 91, name: "Maly", gender: "female", is_default: true, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/c79fb702-ae53-402e-8d71-70460d8d54a3-Maly.mp3" },
  { id: 12966, name: "Nita", gender: "female", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/14d40eb4-6502-4dec-b36f-b7cba20c5d15-nita.wav" },
  { id: 95, name: "Chanda", gender: "male", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/20140f1a-3495-4f57-a6df-34b029f2c6e0-Chanda.mp3" },
  { id: 94, name: "Bora", gender: "male", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/3fd60a8b-2bf4-482b-8f45-a1fb6b75ceb5-Bora.mp3" },
  { id: 93, name: "Arun", gender: "male", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/a4d438d3-9ea4-4342-ad75-22d7f45e8810-Arun.mp3" },
  { id: 90, name: "Neary", gender: "female", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/1527b6e0-b64a-429e-a73a-2801538406f1-Neary.mp3" },
  { id: 89, name: "Oudom", gender: "male", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/08d6a80a-a623-4de6-96d3-d304aba93cea-Oudom.mp3" },
  { id: 88, name: "Phanin", gender: "female", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/d1a59cf9-5749-41dc-9398-9ff29fe11627-Phanin.mp3" },
  { id: 87, name: "Rithy", gender: "male", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/f9629f6d-f432-4a43-824f-6962da5e6a6d-Rithy.mp3" },
  { id: 86, name: "Setha", gender: "male", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/10e3a3fb-20e4-4cd3-be95-b5954ea82ec8-Setha.mp3" },
  { id: 85, name: "Theary", gender: "female", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/d8dffc30-2207-4109-a046-d98bb6483edc-Theary.mp3" },
  { id: 40, name: "Bosba", gender: "female", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/98111d68-4b9a-409a-93ee-e70776a45054-speech-733.mp3" },
  { id: 36, name: "Borey", gender: "male", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/6b4cf4e5-1e65-486c-8261-4863ef02d831-male.mp3" },
  { id: 16985, name: "Dara", gender: "male", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/6b8a1857-89ab-43e4-a055-2774501fd07e-dara.mp3" },
  { id: 16987, name: "Mey", gender: "female", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/a57d9153-59de-4e2b-aef8-47210ed2c6bd-mey.wav" },
  { id: 16989, name: "Seth", gender: "male", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/745cf70d-163b-434f-9f83-99a557728bce-seth-sample.wav" },
  { id: 16991, name: "Soklin", gender: "female", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/8bf55738-0468-46a7-b72f-13fec4f5a334-soklin.wav" },
  { id: 16993, name: "Sophon", gender: "male", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/4e1447ad-adaf-4a55-a4da-8de143732e81-sophon.wav" },
  { id: 16994, name: "Sota", gender: "female", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/c5d6cfb4-3aa2-4f7c-9a1d-eeae17c6d338-sota.wav" },
  { id: 18356, name: "Olivia", gender: "female", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/d3083e0f-3830-4290-af6b-12c2249deea6-Olivia.mp3" },
  { id: 18355, name: "Emma", gender: "female", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/56da2074-dc68-4f9a-81dc-27f7b32129db-Emma.mp3" },
  { id: 18354, name: "James", gender: "male", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/5bbdce63-710f-4d4e-86df-691ad81d4fa1-James.mp3" },
  { id: 18353, name: "Ethan", gender: "male", is_default: false, audio_url: "https://kiritts.sgp1.digitaloceanspaces.com/kiritts/93520a1c-f978-4fc9-b8be-e951525726c1-Ethan.mp3" },
];

interface VoiceLocaleMeta {
  khmerName: string;
  roleKh: string;
  descriptionKh: string;
  gradient: string;
  ttsStyleInstruction: string;
  isEnglish?: boolean;
}

const VOICE_METADATA_MAP: Record<string, VoiceLocaleMeta> = {
  maly: {
    khmerName: "ម៉ាលី",
    roleKh: "សំឡេងគោល · ទន់ភ្លន់ និងច្បាស់លាស់",
    descriptionKh: "សំឡេងលំនាំដើមពី KiriTTS ភ្ជាប់តាម VoxCPM2 Voice Cloning មានទឹកដមស្រទន់ ស័ក្តិសមសម្រាប់អត្ថបទទូទៅ។",
    gradient: "linear-gradient(135deg, #f4a462 0%, #8c8fd8 100%)",
    ttsStyleInstruction: "Warm, gentle, crystal-clear native Khmer female narrator reading with calm pacing.",
  },
  nita: {
    khmerName: "នីតា",
    roleKh: "រស់រវើក និងស្រទន់",
    descriptionKh: "សំឡេងភ្លឺថ្លា ងាយស្រួលស្តាប់ និងរួសរាយ ស័ក្តិសមសម្រាប់អត្ថបទអប់រំ យុវវ័យ និងរឿងនិទាន។",
    gradient: "linear-gradient(135deg, #d7a19f 0%, #82acde 100%)",
    ttsStyleInstruction: "Bright, friendly, expressive Khmer female storyteller voice with smooth rhythm.",
  },
  chanda: {
    khmerName: "ចាន់ដា",
    roleKh: "ធម្មជាតិ និងរាក់ទាក់",
    descriptionKh: "សំឡេងបែបធម្មជាតិ ជិតស្និទ្ធ ស័ក្តិសមសម្រាប់ការសន្ទនា រឿងនិទាន និងអត្ថបទប្រចាំថ្ងៃ។",
    gradient: "linear-gradient(135deg, #869fc2 0%, #d7a19f 100%)",
    ttsStyleInstruction: "Natural, warm, conversational Khmer male voice with approachable pacing.",
  },
  bora: {
    khmerName: "បូរ៉ា",
    roleKh: "ធ្ងន់ធ្លាក់ និងសុភាព",
    descriptionKh: "សំឡេងមនុស្សប្រុសធ្ងន់ធ្លាក់ មានទម្ងន់ ស័ក្តិសមសម្រាប់អត្ថបទប្រវត្តិសាស្ត្រ ព័ត៌មាន និងសុភាសិត។",
    gradient: "linear-gradient(135deg, #ce8a88 0%, #869fc2 100%)",
    ttsStyleInstruction: "Calm, dignified, deep Khmer male editorial narrator with steady authoritative warmth.",
  },
  arun: {
    khmerName: "អរុណ",
    roleKh: "ច្បាស់លាស់ និងម៉ឺងម៉ាត់",
    descriptionKh: "សំឡេងច្បាស់ត្រចៀក មានលំនឹងល្អ ស័ក្តិសមសម្រាប់មេរៀន និងការពន្យល់ណែនាំផ្សេងៗ។",
    gradient: "linear-gradient(135deg, #d7a19f 0%, #8c8fd8 100%)",
    ttsStyleInstruction: "Clear, articulate, encouraging Khmer male educator voice.",
  },
  neary: {
    khmerName: "នារី",
    roleKh: "សុភាព និងស្ងប់ស្ងាត់",
    descriptionKh: "សំឡេងស្ត្រីទន់ភ្លន់ ស្ងប់អារម្មណ៍ ស័ក្តិសមសម្រាប់អត្ថបទគតិបណ្ឌិត និងសំណេរប្រលោមលោក។",
    gradient: "linear-gradient(135deg, #e7b59a 0%, #9b8ec7 100%)",
    ttsStyleInstruction: "Soft, serene, thoughtful Khmer female reading voice.",
  },
  oudom: {
    khmerName: "ឧត្តម",
    roleKh: "ម៉ឺងម៉ាត់ និងជឿជាក់",
    descriptionKh: "សំឡេងបុរសមានអានុភាព ស័ក្តិសមសម្រាប់ការប្រកាសព័ត៌មាន និងឯកសារផ្លូវការ។",
    gradient: "linear-gradient(135deg, #64748b 0%, #94a3b8 100%)",
    ttsStyleInstruction: "Confident, formal Khmer male broadcast announcer voice.",
  },
  phanin: {
    khmerName: "ផានីន",
    roleKh: "កក់ក្តៅ និងរួសរាយ",
    descriptionKh: "សំឡេងស្ត្រីមានភាពកក់ក្តៅដូចអ្នកនិទានរឿងគ្រួសារ ងាយស្រួលស្តាប់សម្រាប់កុមារ និងមនុស្សចាស់។",
    gradient: "linear-gradient(135deg, #f59e0b 0%, #ec4899 100%)",
    ttsStyleInstruction: "Warm, nurturing Khmer female storyteller voice.",
  },
  rithy: {
    khmerName: "រិទ្ធី",
    roleKh: "រឹងមាំ និងស្វាហាប់",
    descriptionKh: "សំឡេងបុរសសកម្ម និងច្បាស់លាស់ ស័ក្តិសមសម្រាប់អត្ថបទជំរុញទឹកចិត្ត និងចំណេះដឹង។",
    gradient: "linear-gradient(135deg, #3b82f6 0%, #6366f1 100%)",
    ttsStyleInstruction: "Energetic, crisp Khmer male narrator voice.",
  },
  setha: {
    khmerName: "សេដ្ឋា",
    roleKh: "មានលំនឹង និងថ្លៃថ្នូរ",
    descriptionKh: "សំឡេងបុរសស្ងប់ស្ងាត់ និងថ្លៃថ្នូរ ស័ក្តិសមសម្រាប់សៀវភៅប្រវត្តិសាស្ត្រ និងអត្ថបទស្រាវជ្រាវ។",
    gradient: "linear-gradient(135deg, #0f766e 0%, #3b82f6 100%)",
    ttsStyleInstruction: "Measured, scholarly Khmer male narrator.",
  },
  theary: {
    khmerName: "ធារី",
    roleKh: "ទន់ភ្លន់ និងប្រាកដប្រជា",
    descriptionKh: "សំឡេងស្ត្រីច្បាស់លាស់ និងមានរបៀបរៀបរយ ស័ក្តិសមសម្រាប់មេរៀន និងការណែនាំសុខភាព។",
    gradient: "linear-gradient(135deg, #ec4899 0%, #8b5cf6 100%)",
    ttsStyleInstruction: "Clear, poised Khmer female instructor voice.",
  },
  bosba: {
    khmerName: "បុស្បា",
    roleKh: "ផ្អែមល្ហែម និងរលូន",
    descriptionKh: "សំឡេងស្ត្រីស្រទន់ ស័ក្តិសមសម្រាប់កំណាព្យ រឿងព្រេង និងសៀវភៅសំឡេងកុមារ។",
    gradient: "linear-gradient(135deg, #fb7185 0%, #fbbf24 100%)",
    ttsStyleInstruction: "Melodic, gentle Khmer female poetry narrator.",
  },
  borey: {
    khmerName: "បូរី",
    roleKh: "សាមញ្ញ និងងាយស្តាប់",
    descriptionKh: "សំឡេងបុរសធម្មតា មិនលឿនពេក ងាយស្រួលតាមដានសម្រាប់អ្នកទើបរៀនអានភាសាខ្មែរ។",
    gradient: "linear-gradient(135deg, #0284c7 0%, #38bdf8 100%)",
    ttsStyleInstruction: "Relaxed, steady everyday Khmer male voice.",
  },
  dara: {
    khmerName: "ដារ៉ា",
    roleKh: "ច្បាស់លាស់ និងក្មេងជាងវ័យ",
    descriptionKh: "សំឡេងយុវវ័យប្រុសរស់រវើក ស័ក្តិសមសម្រាប់អត្ថបទបច្ចេកវិទ្យា និងការសន្ទនាទំនើប។",
    gradient: "linear-gradient(135deg, #2563eb 0%, #10b981 100%)",
    ttsStyleInstruction: "Youthful, clear Khmer male modern narrator.",
  },
  mey: {
    khmerName: "ម៉ី",
    roleKh: "ស្រាលស្រទន់ និងរួសរាយ",
    descriptionKh: "សំឡេងយុវតីភ្លឺថ្លា ស័ក្តិសមសម្រាប់រឿងខ្លី និងអត្ថបទជីវភាពប្រចាំថ្ងៃ។",
    gradient: "linear-gradient(135deg, #f472b6 0%, #60a5fa 100%)",
    ttsStyleInstruction: "Light, cheerful young Khmer female narrator.",
  },
  seth: {
    khmerName: "សិដ្ឋ",
    roleKh: "ស្ងប់ស្ងាត់ និងជ្រៅជ្រះ",
    descriptionKh: "សំឡេងបុរសមានសភាពស្ងប់ស្ងាត់ ស័ក្តិសមសម្រាប់ការអានសៀវភៅអប់រំចិត្ត។",
    gradient: "linear-gradient(135deg, #475569 0%, #1e293b 100%)",
    ttsStyleInstruction: "Deep, reflective Khmer male voice.",
  },
  soklin: {
    khmerName: "សុខលីន",
    roleKh: "ច្បាស់លាស់ និងមានទឹកដម",
    descriptionKh: "សំឡេងស្ត្រីបញ្ចេញព្យញ្ជនៈ និងស្រៈខ្មែរបានច្បាស់ល្អ ស័ក្តិសមសម្រាប់ការសិក្សា។",
    gradient: "linear-gradient(135deg, #a855f7 0%, #ec4899 100%)",
    ttsStyleInstruction: "Articulate, educational Khmer female voice.",
  },
  sophon: {
    khmerName: "សុផុន",
    roleKh: "ធ្ងន់ធ្លាក់ និងកក់ក្តៅ",
    descriptionKh: "សំឡេងបុរសវ័យកណ្តាលកក់ក្តៅ ដូចសំឡេងចាស់ទុំនិទានរឿងប្រាប់កូនចៅ។",
    gradient: "linear-gradient(135deg, #b45309 0%, #78350f 100%)",
    ttsStyleInstruction: "Warm, mature Khmer male storyteller voice.",
  },
  sota: {
    khmerName: "សុតា",
    roleKh: "ទន់ភ្លន់ និងស្រទន់",
    descriptionKh: "សំឡេងស្ត្រីស្ងប់ស្ងាត់ និងទន់ភ្លន់ ងាយស្រួលស្តាប់មុនពេលសម្រាក។",
    gradient: "linear-gradient(135deg, #6366f1 0%, #a855f7 100%)",
    ttsStyleInstruction: "Gentle, soothing Khmer female voice.",
  },
  olivia: {
    khmerName: "អូលីវា",
    roleKh: "សំឡេងអង់គ្លេស · ច្បាស់ និងទន់ភ្លន់",
    descriptionKh: "សំឡេងស្ត្រីភាសាអង់គ្លេសស្តង់ដាររបស់ KiriTTS សម្រាប់អត្ថបទភាសាអង់គ្លេស ឬលាយខ្មែរ-អង់គ្លេស។",
    gradient: "linear-gradient(135deg, #f97316 0%, #eab308 100%)",
    ttsStyleInstruction: "Natural, clear standard English female narrator.",
    isEnglish: true,
  },
  emma: {
    khmerName: "អេមម៉ា",
    roleKh: "សំឡេងអង់គ្លេស · រស់រវើក",
    descriptionKh: "សំឡេងស្ត្រីភាសាអង់គ្លេសរបស់ KiriTTS ស័ក្តិសមសម្រាប់ការអានព័ត៌មាន និងការសន្ទនា។",
    gradient: "linear-gradient(135deg, #ec4899 0%, #f43f5e 100%)",
    ttsStyleInstruction: "Bright, articulate English female voice.",
    isEnglish: true,
  },
  james: {
    khmerName: "ជេមស៍",
    roleKh: "សំឡេងអង់គ្លេស · ធ្ងន់ធ្លាក់",
    descriptionKh: "សំឡេងបុរសភាសាអង់គ្លេសរបស់ KiriTTS ស័ក្តិសមសម្រាប់អត្ថបទផ្លូវការ និងបទបង្ហាញ។",
    gradient: "linear-gradient(135deg, #1d4ed8 0%, #0f172a 100%)",
    ttsStyleInstruction: "Calm, authoritative English male voice.",
    isEnglish: true,
  },
  ethan: {
    khmerName: "អ៊ីសាន",
    roleKh: "សំឡេងអង់គ្លេស · ធម្មជាតិ",
    descriptionKh: "សំឡេងបុរសភាសាអង់គ្លេសរបស់ KiriTTS សម្រាប់អានអត្ថបទអប់រំ និងរឿងនិទានអង់គ្លេស។",
    gradient: "linear-gradient(135deg, #059669 0%, #0284c7 100%)",
    ttsStyleInstruction: "Friendly, natural English male narrator.",
    isEnglish: true,
  },
};

const PRIORITY_ORDER = [
  "maly", "nita", "bora", "arun", "chanda",
  "voxcpm-storyteller", "voxcpm-teacher", "voxcpm-news_anchor", "voxcpm-short_reel",
  "neary", "oudom", "phanin", "rithy", "setha",
  "theary", "bosba", "borey", "dara", "mey",
  "seth", "soklin", "sophon", "sota",
  "olivia", "emma", "james", "ethan",
];

function buildEnrichedVoice(raw: RawKiriVoice, isCustomClone = false): KiriVoiceStyle {
  const key = raw.name.trim().toLowerCase();
  const genderNormalized: "Female" | "Male" =
    raw.gender?.toLowerCase() === "female" ? "Female" : "Male";
  const meta = VOICE_METADATA_MAP[key];

  return {
    id: key,
    kiriId: raw.id,
    name: raw.name.trim(),
    khmerName: meta?.khmerName || raw.name.trim(),
    gender: genderNormalized,
    khmerGender: genderNormalized === "Female" ? "សំឡេងស្រី" : "សំឡេងប្រុស",
    roleKh:
      meta?.roleKh ||
      (isCustomClone ? "សំឡេងផ្ទាល់ខ្លួន (Voice Clone)" : "សំឡេងធម្មជាតិ"),
    descriptionKh:
      meta?.descriptionKh ||
      `ស្ទីលសំឡេង ${raw.name} ភ្ជាប់ដោយផ្ទាល់ពី KiriTTS និងប្រើប្រាស់ VoxCPM2 Zero-Shot Cloning។`,
    sampleKh:
      raw.ref_text ||
      `សួស្តី! នេះគឺជាសំឡេង ${meta?.khmerName || raw.name}។`,
    accentGradient:
      meta?.gradient ||
      (genderNormalized === "Female"
        ? "linear-gradient(135deg, #f4a462 0%, #8c8fd8 100%)"
        : "linear-gradient(135deg, #869fc2 0%, #ce8a88 100%)"),
    previewAudioUrl: raw.audio_url || undefined,
    isEnglish: meta?.isEnglish ?? false,
    isDefault: Boolean(raw.is_default),
    isCustomClone,
    ttsStyleInstruction:
      meta?.ttsStyleInstruction ||
      `Clear, natural Khmer ${genderNormalized.toLowerCase()} narrator.`,
    sourceUrl: KIRITTS_DASHBOARD_URL,
  };
}

interface CachedVoiceSync {
  voices: KiriVoiceStyle[];
  syncedFromUrl: string;
  voxcpmRepoUrl: string;
  lastSyncedAt: string;
  syncMode: "live" | "fallback";
  kiriApiConfigured: boolean;
}

let cachedVoiceCatalog: CachedVoiceSync | null = null;
let cachedVoiceTimestamp = 0;
const VOICE_CACHE_TTL_MS = 15 * 60 * 1000;

async function fetchVoxCpmPresetsFromGitHub(): Promise<Record<string, VoxCpmPresetRaw>> {
  try {
    const res = await fetch(VOXCPM2_PRESETS_RAW_URL, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return DEFAULT_VOXCPM_PRESETS;
    const parsed = (await res.json()) as Record<string, VoxCpmPresetRaw>;
    if (parsed && typeof parsed === "object" && Object.keys(parsed).length > 0) {
      return parsed;
    }
  } catch {
    // Fallback to verified repo presets
  }
  return DEFAULT_VOXCPM_PRESETS;
}

async function fetchDashboardChunkVoicesFromKiriTts(): Promise<RawKiriVoice[] | null> {
  const pageResp = await fetch(KIRITTS_WEB_URL, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; ReaksmeyKhmerReader/1.0)" },
    signal: AbortSignal.timeout(6000),
  });
  if (!pageResp.ok) return null;
  const html = await pageResp.text();

  const chunkPaths = Array.from(
    new Set(
      html.match(/\/_next\/static\/(?:immutable\/)?chunks\/[^"]+\.js/g) || []
    )
  );

  for (let i = 0; i < chunkPaths.length; i += 6) {
    const batch = chunkPaths.slice(i, i + 6);
    const results = await Promise.allSettled(
      batch.map(async (chunkPath) => {
        const res = await fetch(`https://www.kiritts.com${chunkPath}`, {
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) return null;
        const js = await res.text();
        if (!js.includes('"Maly"') || !js.includes("digitaloceanspaces.com")) {
          return null;
        }
        const markerIdx = js.indexOf('"Bora"');
        if (markerIdx === -1) return null;
        const start = js.lastIndexOf("[{", markerIdx);
        const end = js.indexOf("}]", markerIdx);
        if (start === -1 || end === -1) return null;
        const parsed = JSON.parse(js.slice(start, end + 2)) as RawKiriVoice[];
        return Array.isArray(parsed) && parsed.length > 5 ? parsed : null;
      })
    );

    for (const r of results) {
      if (r.status === "fulfilled" && r.value) {
        return r.value;
      }
    }
  }
  return null;
}

async function fetchAuthenticatedKiriApiVoices(): Promise<RawKiriVoice[]> {
  const apiKey = process.env.KIRI_API_KEY?.trim();
  if (!apiKey) return [];

  try {
    const res = await fetch(`${KIRITTS_API_BASE}/voices`, {
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    const list: RawKiriVoice[] = Array.isArray(data)
      ? data
      : Array.isArray(data?.voices)
        ? data.voices
        : Array.isArray(data?.data)
          ? data.data
          : [];
    return list;
  } catch {
    return [];
  }
}

async function syncVoicesFromKiriTts(forceRefresh = false): Promise<CachedVoiceSync> {
  const now = Date.now();
  const kiriApiConfigured = Boolean(process.env.KIRI_API_KEY?.trim());

  if (!forceRefresh && cachedVoiceCatalog && now - cachedVoiceTimestamp < VOICE_CACHE_TTL_MS) {
    return { ...cachedVoiceCatalog, kiriApiConfigured };
  }

  let syncMode: "live" | "fallback" = "fallback";
  const mergedMap = new Map<string, KiriVoiceStyle>();

  try {
    const [livePublicVoices, authApiVoices, voxcpmPresets] = await Promise.all([
      fetchDashboardChunkVoicesFromKiriTts().catch(() => null),
      fetchAuthenticatedKiriApiVoices(),
      fetchVoxCpmPresetsFromGitHub(),
    ]);

    const baseList =
      livePublicVoices && livePublicVoices.length > 0
        ? livePublicVoices
        : VERIFIED_KIRITTS_DASHBOARD_VOICES;

    if (livePublicVoices && livePublicVoices.length > 0) {
      syncMode = "live";
    }

    for (const raw of baseList) {
      if (!raw?.name) continue;
      const enriched = buildEnrichedVoice(raw, false);
      mergedMap.set(enriched.id, enriched);
    }

    if (authApiVoices.length > 0) {
      syncMode = "live";
      for (const raw of authApiVoices) {
        if (!raw?.name) continue;
        const id = raw.name.trim().toLowerCase();
        const isExistingStandard = mergedMap.has(id);
        const enriched = buildEnrichedVoice(raw, !isExistingStandard);
        mergedMap.set(id, enriched);
      }
    }

    // Add VoxCPM2 presets synced from chomroeun123/voxcpm2-khmer-tts-
    for (const [presetKey, presetVal] of Object.entries(voxcpmPresets)) {
      const id = `voxcpm-${presetKey}`;
      const khMeta = VOXCPM_PRESET_KHMER_META[presetKey];
      mergedMap.set(id, {
        id,
        name: khMeta?.name || `VoxCPM2 ${presetKey}`,
        khmerName: khMeta?.khmerName || presetKey,
        gender: khMeta?.gender || "Female",
        khmerGender: (khMeta?.gender || "Female") === "Female" ? "សំឡេងស្រី" : "សំឡេងប្រុស",
        roleKh: khMeta?.roleKh || "VoxCPM2 Voice Design",
        descriptionKh:
          khMeta?.descriptionKh ||
          `ស្ទីលសំឡេង ${presetKey} ភ្ជាប់ដោយស្វ័យប្រវត្តិពី voxcpm2-khmer-tts-។`,
        sampleKh: "សួស្តីអ្នកទាំងអស់គ្នា! នេះជាសំឡេងខ្មែរដែលបង្កើតតាមរយៈ VoxCPM2។",
        accentGradient:
          khMeta?.gradient || "linear-gradient(135deg, #1e3a8a 0%, #6366f1 100%)",
        isVoxCpmPreset: true,
        cfgValue: presetVal.cfg_value ?? 2.0,
        ttsStyleInstruction: presetVal.style,
        sourceUrl: VOXCPM2_REPO_URL,
      });
    }
  } catch (err) {
    console.warn("[Voice Sync] Using verified catalog:", err);
    for (const raw of VERIFIED_KIRITTS_DASHBOARD_VOICES) {
      const enriched = buildEnrichedVoice(raw, false);
      mergedMap.set(enriched.id, enriched);
    }
  }

  const voices = Array.from(mergedMap.values()).sort((a, b) => {
    const idxA = PRIORITY_ORDER.indexOf(a.id);
    const idxB = PRIORITY_ORDER.indexOf(b.id);
    if (idxA !== -1 && idxB !== -1) return idxA - idxB;
    if (idxA !== -1) return -1;
    if (idxB !== -1) return 1;
    return a.name.localeCompare(b.name);
  });

  cachedVoiceCatalog = {
    voices,
    syncedFromUrl: KIRITTS_DASHBOARD_URL,
    voxcpmRepoUrl: VOXCPM2_REPO_URL,
    lastSyncedAt: new Date().toISOString(),
    syncMode,
    kiriApiConfigured,
  };
  cachedVoiceTimestamp = now;
  return cachedVoiceCatalog;
}

// Bounded LRU audio cache + persistent /tmp disk cache
const AUDIO_CACHE_LIMIT = 100;
const DISK_CACHE_DIR = "/tmp/reaksmey-voxcpm-cache";
const ttsAudioCache = new Map<string, { audioBase64: string; mimeType: string; provider: string }>();

try {
  fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
} catch {
  // Ignore if tmp directory is not writable
}

function getDiskCachePath(cacheKey: string): string {
  const hash = crypto.createHash("sha256").update(cacheKey).digest("hex");
  return path.join(DISK_CACHE_DIR, `${hash}.json`);
}

function getCachedAudio(
  key: string
): { audioBase64: string; mimeType: string; provider: string } | undefined {
  const mem = ttsAudioCache.get(key);
  if (mem) return mem;

  try {
    const filePath = getDiskCachePath(key);
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8")) as {
        audioBase64: string;
        mimeType: string;
        provider: string;
      };
      if (parsed?.audioBase64) {
        ttsAudioCache.set(key, parsed);
        return parsed;
      }
    }
  } catch {
    // Ignore corrupt disk cache entry
  }
  return undefined;
}

function setCachedAudio(
  key: string,
  entry: { audioBase64: string; mimeType: string; provider: string }
) {
  if (ttsAudioCache.has(key)) {
    ttsAudioCache.delete(key);
  } else if (ttsAudioCache.size >= AUDIO_CACHE_LIMIT) {
    const oldestKey = ttsAudioCache.keys().next().value;
    if (oldestKey) ttsAudioCache.delete(oldestKey);
  }
  ttsAudioCache.set(key, entry);

  try {
    fs.writeFileSync(getDiskCachePath(key), JSON.stringify(entry), "utf8");
  } catch {
    // Ignore disk write failure
  }
}

const inflightTtsRequests = new Map<
  string,
  Promise<{ audioBase64: string; mimeType: string; provider: string }>
>();

const EXPORT_CACHE_DIR = "/tmp/reaksmey-exports";
try {
  fs.mkdirSync(EXPORT_CACHE_DIR, { recursive: true });
} catch {
  // Ignore if tmp directory is not writable
}

function splitKhmerTextIntoSmartChunks(rawText: string, maxChars = 250): string[] {
  const normalized = rawText
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+/g, " ")
    .trim();
  if (!normalized) return [];

  // Split into natural sentences along Khmer & Latin sentence boundaries and newlines
  const rawSegments = normalized
    .split(/(?<=[។៕?!])|(?<=\.)\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const fineSegments: string[] = [];
  for (const seg of rawSegments) {
    if (seg.length <= maxChars) {
      fineSegments.push(seg);
      continue;
    }
    // Further split very long sentences on secondary pauses or spaces
    const subParts = seg
      .split(/(?<=[៖,;、\s])/)
      .map((p) => p.trim())
      .filter(Boolean);
    let buf = "";
    for (const part of subParts) {
      if (buf && buf.length + part.length + 1 > maxChars) {
        fineSegments.push(buf.trim());
        buf = part;
      } else {
        buf = buf ? `${buf} ${part}` : part;
      }
    }
    if (buf.trim()) {
      // Final hard wrap safeguard if a single token exceeds maxChars
      let rest = buf.trim();
      while (rest.length > maxChars) {
        fineSegments.push(rest.slice(0, maxChars));
        rest = rest.slice(maxChars);
      }
      if (rest) fineSegments.push(rest);
    }
  }

  // Merge consecutive short sentences up to maxChars for natural VoxCPM2 phrasing
  const chunks: string[] = [];
  let current = "";
  for (const seg of fineSegments) {
    const candidate = current ? `${current}\n${seg}` : seg;
    if (current && candidate.length > maxChars) {
      chunks.push(current);
      current = seg;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

const ttsAi = process.env.GEMINI_API_KEY?.trim()
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY.trim(),
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    })
  : null;

function pickGeminiTtsVoiceName(voiceProfile: KiriVoiceStyle): string {
  const id = voiceProfile.id.toLowerCase();
  if (voiceProfile.gender === "Female") {
    return ["nita", "phanin", "mey", "soklin", "sota", "emma"].includes(id)
      ? "Zephyr"
      : "Kore";
  }
  if (["dara", "chanda", "borey", "ethan"].includes(id)) return "Puck";
  if (["arun", "oudom", "rithy", "james"].includes(id)) return "Fenrir";
  return "Charon";
}

async function synthesizeViaGeminiTts(
  text: string,
  voiceProfile: KiriVoiceStyle
): Promise<{ audioBase64: string; mimeType: string; provider: string }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }
  const client =
    ttsAi ||
    new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });

  const voiceName = pickGeminiTtsVoiceName(voiceProfile);
  const maxAttempts = 2;
  let lastErr: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await client.models.generateContent({
        model: "gemini-3.8-flash-lite-tts",
        contents: [
          {
            role: "user",
            parts: [
              {
                text,
                speechMetadata: {
                  style: `${voiceProfile.ttsStyleInstruction || "Natural, expressive native Khmer speaker."} Speak naturally in Khmer with clear pronunciation.`,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        throw new Error("Gemini TTS did not return audio data.");
      }

      return {
        audioBase64: base64Audio,
        mimeType: "audio/wav",
        provider: "gemini-tts",
      };
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts && isTransientVoxCpmError(err)) {
        await new Promise((r) => setTimeout(r, 600));
        continue;
      }
      throw err;
    }
  }

  throw lastErr;
}

let voxCpmQueueTail: Promise<void> = Promise.resolve();
let voxCpmBusyUntil = 0;

function enqueueVoxCpm2<T>(task: () => Promise<T>): Promise<T> {
  const run = voxCpmQueueTail.then(async () => {
    try {
      return await task();
    } finally {
      await new Promise((r) => setTimeout(r, 250));
    }
  });
  voxCpmQueueTail = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function isTransientVoxCpmError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes("busy") ||
    msg.includes("queue") ||
    msg.includes("try again") ||
    msg.includes("exceeded") ||
    msg.includes("quota") ||
    msg.includes("rate") ||
    msg.includes("429") ||
    msg.includes("500") ||
    msg.includes("502") ||
    msg.includes("503") ||
    msg.includes("504") ||
    msg.includes("timeout") ||
    msg.includes("etimedout") ||
    msg.includes("econnreset") ||
    msg.includes("fetch failed") ||
    msg.includes("abort")
  );
}

async function synthesizeViaVoxCpm2Resilient(
  text: string,
  voiceProfile: KiriVoiceStyle
): Promise<{ audioBase64: string; mimeType: string; provider: string }> {
  const hasGeminiFallback = Boolean(process.env.GEMINI_API_KEY?.trim());

  // If VoxCPM2 HF Space recently reported queue saturation, route straight to Gemini TTS during cooldown
  if (hasGeminiFallback && Date.now() < voxCpmBusyUntil) {
    return synthesizeViaGeminiTts(text, voiceProfile);
  }

  if (hasGeminiFallback) {
    try {
      return await enqueueVoxCpm2(() => synthesizeViaVoxCpm2(text, voiceProfile));
    } catch (err) {
      if (isTransientVoxCpmError(err)) {
        voxCpmBusyUntil = Date.now() + 120_000;
        console.info(
          "[TTS Router] VoxCPM2 queue is saturated; routing synthesis to Gemini TTS for 120s."
        );
      } else {
        console.info(
          "[TTS Router] VoxCPM2 unavailable for this request; using Gemini TTS."
        );
      }
      return synthesizeViaGeminiTts(text, voiceProfile);
    }
  }

  const maxAttempts = 4;
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await enqueueVoxCpm2(() => synthesizeViaVoxCpm2(text, voiceProfile));
    } catch (err) {
      lastError = err;
      if (attempt < maxAttempts && isTransientVoxCpmError(err)) {
        const delayMs = attempt * 1500 + Math.floor(Math.random() * 500);
        console.info(
          `[VoxCPM2 Queue Retry ${attempt}/${maxAttempts}] Waiting ${delayMs}ms before retry`
        );
        await new Promise((r) => setTimeout(r, delayMs));
        continue;
      }
      break;
    }
  }

  throw lastError;
}

async function synthesizeChunkWithCache(
  text: string,
  voiceProfile: KiriVoiceStyle
): Promise<{ audioBase64: string; mimeType: string; provider: string; cached: boolean }> {
  const useKiriDirect =
    Boolean(process.env.KIRI_API_KEY?.trim()) && !voiceProfile.isVoxCpmPreset;
  const providerKey = useKiriDirect ? "kiritts" : "voxcpm2";
  const cacheKey = `${providerKey}::${voiceProfile.id}::${text}`;

  const cached = getCachedAudio(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  let pending = inflightTtsRequests.get(cacheKey);
  if (!pending) {
    pending = (
      useKiriDirect
        ? synthesizeViaKiriTtsApi(text, voiceProfile)
        : synthesizeViaVoxCpm2Resilient(text, voiceProfile)
    ).finally(() => {
      inflightTtsRequests.delete(cacheKey);
    });
    inflightTtsRequests.set(cacheKey, pending);
  }

  const result = await pending;
  setCachedAudio(cacheKey, result);
  return { ...result, cached: false };
}

async function stitchAndExportAudio(options: {
  audioId: string;
  chunkBuffers: Array<{ buffer: Buffer; mimeType: string }>;
  speed: number;
}): Promise<{
  mp3Path: string;
  wavPath: string;
  durationSeconds: number;
  mp3SizeBytes: number;
  wavSizeBytes: number;
}> {
  const { audioId, chunkBuffers, speed } = options;
  const mp3Path = path.join(EXPORT_CACHE_DIR, `${audioId}.mp3`);
  const wavPath = path.join(EXPORT_CACHE_DIR, `${audioId}.wav`);
  const metaPath = path.join(EXPORT_CACHE_DIR, `${audioId}.meta.json`);

  if (fs.existsSync(mp3Path) && fs.existsSync(wavPath) && fs.existsSync(metaPath)) {
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8")) as {
      durationSeconds: number;
      mp3SizeBytes: number;
      wavSizeBytes: number;
    };
    return { mp3Path, wavPath, ...meta };
  }

  const workDir = path.join(EXPORT_CACHE_DIR, `tmp-${audioId}-${Date.now()}`);
  fs.mkdirSync(workDir, { recursive: true });

  try {
    // Normalize every chunk individually to 44.1kHz mono PCM WAV in small batches
    // so FFmpeg concat demuxer handles unlimited chunk counts without ARG_MAX or graph limits.
    const normalizedPaths: string[] = new Array(chunkBuffers.length);
    const NORM_CONCURRENCY = 4;
    for (let start = 0; start < chunkBuffers.length; start += NORM_CONCURRENCY) {
      const batch = chunkBuffers.slice(start, start + NORM_CONCURRENCY);
      await Promise.all(
        batch.map(async (chunk, offset) => {
          const idx = start + offset;
          const ext = chunk.mimeType.includes("wav") ? "wav" : "mp3";
          const rawPath = path.join(workDir, `raw_${idx}.${ext}`);
          const normPath = path.join(workDir, `norm_${idx}.wav`);
          fs.writeFileSync(rawPath, chunk.buffer);
          await execFileAsync(
            "ffmpeg",
            [
              "-y",
              "-i",
              rawPath,
              "-acodec",
              "pcm_s16le",
              "-ar",
              "44100",
              "-ac",
              "1",
              normPath,
            ],
            { timeout: 30000 }
          );
          normalizedPaths[idx] = normPath;
        })
      );
    }

    const concatListPath = path.join(workDir, "concat.txt");
    const concatContent = normalizedPaths
      .map((p) => `file '${p.replace(/'/g, "'\\''")}'`)
      .join("\n");
    fs.writeFileSync(concatListPath, concatContent, "utf8");

    const clampedSpeed = Math.min(2.0, Math.max(0.5, Number(speed.toFixed(2))));
    const needsSpeed = Math.abs(clampedSpeed - 1.0) >= 0.02;
    const ffmpegTimeout = Math.max(60000, chunkBuffers.length * 3000);

    if (needsSpeed) {
      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-f",
          "concat",
          "-safe",
          "0",
          "-i",
          concatListPath,
          "-filter_complex",
          `[0:a]atempo=${clampedSpeed.toFixed(2)},asplit=2[out_wav][out_mp3]`,
          "-map",
          "[out_wav]",
          "-c:a",
          "pcm_s16le",
          "-ar",
          "44100",
          "-ac",
          "1",
          wavPath,
          "-map",
          "[out_mp3]",
          "-c:a",
          "libmp3lame",
          "-b:a",
          "192k",
          "-ar",
          "44100",
          "-ac",
          "1",
          mp3Path,
        ],
        { timeout: ffmpegTimeout }
      );
    } else {
      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-f",
          "concat",
          "-safe",
          "0",
          "-i",
          concatListPath,
          "-map",
          "0:a",
          "-c:a",
          "copy",
          wavPath,
          "-map",
          "0:a",
          "-c:a",
          "libmp3lame",
          "-b:a",
          "192k",
          "-ar",
          "44100",
          "-ac",
          "1",
          mp3Path,
        ],
        { timeout: ffmpegTimeout }
      );
    }

    const wavSizeBytes = fs.statSync(wavPath).size;
    const mp3SizeBytes = fs.statSync(mp3Path).size;
    const pcmDataBytes = Math.max(0, wavSizeBytes - 44);
    const durationSeconds = Number((pcmDataBytes / (44100 * 2)).toFixed(2));

    fs.writeFileSync(
      metaPath,
      JSON.stringify({ durationSeconds, mp3SizeBytes, wavSizeBytes }),
      "utf8"
    );

    return { mp3Path, wavPath, durationSeconds, mp3SizeBytes, wavSizeBytes };
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup failures
    }
  }
}

function sanitizeDownloadFilename(rawName: unknown, ext: "mp3" | "wav"): {
  asciiFallback: string;
  utf8Name: string;
} {
  const cleaned =
    typeof rawName === "string"
      ? rawName
          .replace(/[\r\n"\\/:*?<>|]+/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 80)
      : "";
  const baseName = cleaned || "reaksmey-khmer-audio";
  const asciiBase =
    baseName.replace(/[^\x20-\x7E]/g, "").replace(/\s+/g, "-").replace(/^-+|-+$/g, "") ||
    "reaksmey-khmer-audio";
  return {
    asciiFallback: `${asciiBase}.${ext}`,
    utf8Name: `${baseName}.${ext}`,
  };
}

// Cache uploaded reference audio paths on VoxCPM2 Gradio server per voiceId
const voxCpmUploadedRefCache = new Map<string, string>();

async function uploadReferenceAudioToVoxCpm2(voice: KiriVoiceStyle): Promise<string | null> {
  if (!voice.previewAudioUrl) return null;

  const cachedPath = voxCpmUploadedRefCache.get(voice.id);
  if (cachedPath) return cachedPath;

  const refResp = await fetch(voice.previewAudioUrl, {
    signal: AbortSignal.timeout(15000),
  });
  if (!refResp.ok) {
    return null;
  }

  const contentType =
    refResp.headers.get("content-type") ||
    (voice.previewAudioUrl.endsWith(".wav") ? "audio/wav" : "audio/mpeg");
  const ext = contentType.includes("wav") ? "wav" : "mp3";
  const refBuf = await refResp.arrayBuffer();

  const form = new FormData();
  form.append(
    "files",
    new Blob([refBuf], { type: contentType }),
    `${voice.id}_ref.${ext}`
  );

  const upResp = await fetch(`${VOXCPM2_BASE_URL}/gradio_api/upload`, {
    method: "POST",
    body: form,
    signal: AbortSignal.timeout(20000),
  });
  if (!upResp.ok) {
    return null;
  }

  const uploaded = (await upResp.json()) as string[];
  if (Array.isArray(uploaded) && uploaded[0]) {
    voxCpmUploadedRefCache.set(voice.id, uploaded[0]);
    return uploaded[0];
  }
  return null;
}

function parseGradioCompleteEventUrl(sseText: string): string | null {
  const lines = sseText.split("\n");
  let isErrorEvent = false;

  for (const line of lines) {
    if (line.startsWith("event: error")) {
      isErrorEvent = true;
      continue;
    }
    if (isErrorEvent && line.startsWith("data:")) {
      throw new Error(`VoxCPM2 error: ${line.slice(5).trim()}`);
    }
    if (line.startsWith("data:")) {
      const rawJson = line.slice(5).trim();
      try {
        const parsed = JSON.parse(rawJson);
        if (Array.isArray(parsed) && parsed[0]?.url) {
          return String(parsed[0].url);
        }
        if (Array.isArray(parsed) && parsed[0]?.path) {
          return `${VOXCPM2_BASE_URL}/gradio_api/file=${parsed[0].path}`;
        }
      } catch {
        // Continue scanning SSE lines
      }
    }
  }
  return null;
}

async function synthesizeViaVoxCpm2(
  text: string,
  voiceProfile: KiriVoiceStyle,
  retryOnStaleRef = true
): Promise<{ audioBase64: string; mimeType: string; provider: string }> {
  // Use zero-shot voice cloning if this voice has a KiriTTS reference audio,
  // or use VoxCPM2 Voice Design control_instruction for VoxCPM2 presets.
  const useReferenceClone = Boolean(voiceProfile.previewAudioUrl) && !voiceProfile.isVoxCpmPreset;
  const uploadedRefPath = useReferenceClone
    ? await uploadReferenceAudioToVoxCpm2(voiceProfile)
    : null;

  const refPayload = uploadedRefPath
    ? { path: uploadedRefPath, meta: { _type: "gradio.FileData" } }
    : null;

  // VoxCPM2 requires control_instruction to be empty when reference_wav is supplied
  const controlInstruction = refPayload ? "" : voiceProfile.ttsStyleInstruction;
  const cfgValue = voiceProfile.cfgValue ?? 2.0;

  const callResp = await fetch(`${VOXCPM2_BASE_URL}/gradio_api/call/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      data: [
        text,
        controlInstruction,
        refPayload,
        false,
        "",
        cfgValue,
        false,
        false,
      ],
    }),
    signal: AbortSignal.timeout(20000),
  });

  if (!callResp.ok) {
    const errBody = await callResp.text().catch(() => "");
    throw new Error(`VoxCPM2 call error (${callResp.status}): ${errBody}`);
  }

  const callJson = (await callResp.json()) as { event_id?: string };
  if (!callJson?.event_id) {
    throw new Error("VoxCPM2 did not return an event_id.");
  }

  const sseResp = await fetch(
    `${VOXCPM2_BASE_URL}/gradio_api/call/generate/${encodeURIComponent(callJson.event_id)}`,
    { signal: AbortSignal.timeout(60000) }
  );
  if (!sseResp.ok) {
    throw new Error(`VoxCPM2 stream error (${sseResp.status})`);
  }

  const sseText = await sseResp.text();
  let audioFileUrl: string | null = null;
  try {
    audioFileUrl = parseGradioCompleteEventUrl(sseText);
  } catch (err) {
    // If cached uploaded reference file expired on HF Space, clear cache and retry once
    if (retryOnStaleRef && uploadedRefPath) {
      voxCpmUploadedRefCache.delete(voiceProfile.id);
      return synthesizeViaVoxCpm2(text, voiceProfile, false);
    }
    throw err;
  }

  if (!audioFileUrl) {
    if (retryOnStaleRef && uploadedRefPath) {
      voxCpmUploadedRefCache.delete(voiceProfile.id);
      return synthesizeViaVoxCpm2(text, voiceProfile, false);
    }
    throw new Error("VoxCPM2 did not return an audio file URL.");
  }

  const audioResp = await fetch(audioFileUrl, {
    signal: AbortSignal.timeout(30000),
  });
  if (!audioResp.ok) {
    throw new Error(`Failed to fetch generated VoxCPM2 audio (${audioResp.status})`);
  }

  const contentType =
    audioResp.headers.get("content-type") ||
    (audioFileUrl.endsWith(".wav") ? "audio/wav" : "audio/mpeg");
  const audioBuffer = Buffer.from(await audioResp.arrayBuffer());

  return {
    audioBase64: audioBuffer.toString("base64"),
    mimeType: contentType,
    provider: "voxcpm2",
  };
}

async function synthesizeViaKiriTtsApi(
  text: string,
  voiceProfile: KiriVoiceStyle
): Promise<{ audioBase64: string; mimeType: string; provider: string }> {
  const apiKey = process.env.KIRI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("KIRI_API_KEY is not configured");
  }

  const response = await fetch(`${KIRITTS_API_BASE}/audio/speech`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "kiritts",
      voice: voiceProfile.name,
      input: text,
      response_format: "mp3",
    }),
    signal: AbortSignal.timeout(45000),
  });

  if (!response.ok) {
    const errBody = await response.text().catch(() => "");
    throw new Error(`KiriTTS API error (${response.status}): ${errBody}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  const audioBase64 = Buffer.from(arrayBuffer).toString("base64");
  return {
    audioBase64,
    mimeType: "audio/mpeg",
    provider: "kiritts",
  };
}

const DRAMA_BASE_DIR = "/tmp/reaksmey-drama";
const DRAMA_VIDEOS_DIR = path.join(DRAMA_BASE_DIR, "videos");
const DRAMA_SAMPLES_DIR = path.join(DRAMA_BASE_DIR, "samples");
const DRAMA_EXPORTS_DIR = path.join(DRAMA_BASE_DIR, "exports");
const DRAMA_BGM_DIR = path.join(DRAMA_BASE_DIR, "bgm");

for (const dir of [DRAMA_BASE_DIR, DRAMA_VIDEOS_DIR, DRAMA_SAMPLES_DIR, DRAMA_EXPORTS_DIR, DRAMA_BGM_DIR]) {
  try {
    fs.mkdirSync(dir, { recursive: true });
  } catch {
    // Ignore if tmp directory is not writable
  }
}

const SAMPLE_DRAMA_IMAGE_MAP: Record<string, { file: string; durationSec: number }> = {
  "palace-rain": {
    file: "drama_palace_romance_1796523666446.jpg",
    durationSec: 20,
  },
  "wuxia-bamboo": {
    file: "drama_wuxia_bamboo_1796523666396.jpg",
    durationSec: 20,
  },
  "modern-shanghai": {
    file: "drama_modern_shanghai_1796523666715.jpg",
    durationSec: 20,
  },
};

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("មិនទាន់មាន GEMINI_API_KEY នៅក្នុង Settings > Secrets ទេ។");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function probeMediaFile(filePath: string): Promise<{
  durationSeconds: number;
  width: number;
  height: number;
  hasAudio: boolean;
  audioChannels: number;
  channelLayout: string;
}> {
  const { stdout } = await execFileAsync(
    "ffprobe",
    [
      "-v",
      "error",
      "-print_format",
      "json",
      "-show_format",
      "-show_streams",
      filePath,
    ],
    { timeout: 15000 }
  );
  const parsed = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: Array<{
      codec_type?: string;
      width?: number;
      height?: number;
      sample_aspect_ratio?: string;
      duration?: string;
      channels?: number;
      channel_layout?: string;
      tags?: Record<string, string>;
      side_data_list?: Array<{ rotation?: number }>;
    }>;
  };
  const videoStream = parsed.streams?.find((s) => s.codec_type === "video");
  const audioStream = parsed.streams?.find((s) => s.codec_type === "audio");
  const durationRaw = Number(parsed.format?.duration || videoStream?.duration || 0);

  let dispWidth =
    videoStream?.width && videoStream.width > 0 ? videoStream.width : 1280;
  let dispHeight =
    videoStream?.height && videoStream.height > 0 ? videoStream.height : 720;

  // Apply non-square Sample Aspect Ratio (SAR) if present
  if (videoStream?.sample_aspect_ratio && videoStream.sample_aspect_ratio.includes(":")) {
    const [sarWStr, sarHStr] = videoStream.sample_aspect_ratio.split(":");
    const sarW = Number(sarWStr);
    const sarH = Number(sarHStr);
    if (Number.isFinite(sarW) && Number.isFinite(sarH) && sarW > 0 && sarH > 0 && sarW !== sarH) {
      dispWidth = Math.round((dispWidth * sarW) / sarH);
    }
  }

  // Respect rotation metadata from phone/camera recordings (tags.rotate or displaymatrix side_data)
  const rawTagRot = Number(videoStream?.tags?.rotate || 0);
  const sideRot = Number(
    videoStream?.side_data_list?.find((sd) => typeof sd.rotation === "number")
      ?.rotation ?? 0
  );
  const effectiveRot = Math.abs(sideRot) > 0 ? Math.abs(sideRot) : Math.abs(rawTagRot);
  const normalizedRot = Math.round(effectiveRot) % 360;
  if (normalizedRot === 90 || normalizedRot === 270) {
    const tmp = dispWidth;
    dispWidth = dispHeight;
    dispHeight = tmp;
  }

  const evenW = Math.max(2, Math.round(dispWidth / 2) * 2);
  const evenH = Math.max(2, Math.round(dispHeight / 2) * 2);

  return {
    durationSeconds: Number.isFinite(durationRaw) && durationRaw > 0 ? Number(durationRaw.toFixed(2)) : 10,
    width: evenW,
    height: evenH,
    hasAudio: Boolean(audioStream),
    audioChannels: audioStream?.channels && audioStream.channels > 0 ? audioStream.channels : 0,
    channelLayout: (audioStream?.channel_layout || "").toLowerCase(),
  };
}

const bgmBuildLocks = new Map<
  string,
  Promise<{
    bgmId: string;
    wavPath: string;
    mp3Path: string;
    hasAudio: boolean;
    isStereoMusic: boolean;
    isSilentAudio: boolean;
    durationSeconds: number;
  }>
>();

function parseAstatsOverallRms(ffmpegStderr: string): number {
  const matches = Array.from(
    ffmpegStderr.matchAll(/RMS level dB:\s*(-?\d+(?:\.\d+)?|-inf)/gi)
  );
  if (matches.length === 0) return -Infinity;
  const last = matches[matches.length - 1][1];
  if (!last || last.toLowerCase() === "-inf") return -Infinity;
  const val = Number(last);
  return Number.isFinite(val) ? val : -Infinity;
}

async function detectAudioStereoStats(filePath: string, audioChannels: number): Promise<{
  isTrueStereo: boolean;
  isSilentAudio: boolean;
}> {
  try {
    const overallProbe = await execFileAsync(
      "ffmpeg",
      [
        "-hide_banner",
        "-i",
        filePath,
        "-vn",
        "-t",
        "45",
        "-af",
        "astats=metadata=0:measure_overall=RMS_level:reset=0",
        "-f",
        "null",
        "-",
      ],
      { timeout: 20000 }
    );
    const overallRms = parseAstatsOverallRms(overallProbe.stderr || "");
    if (overallRms === -Infinity || overallRms < -70) {
      return { isTrueStereo: false, isSilentAudio: true };
    }

    if (audioChannels < 2) {
      return { isTrueStereo: false, isSilentAudio: false };
    }

    const sideProbe = await execFileAsync(
      "ffmpeg",
      [
        "-hide_banner",
        "-i",
        filePath,
        "-vn",
        "-t",
        "45",
        "-af",
        "aresample=44100,aformat=channel_layouts=stereo,pan=mono|c0=0.5*c0-0.5*c1,astats=metadata=0:measure_overall=RMS_level:reset=0",
        "-f",
        "null",
        "-",
      ],
      { timeout: 20000 }
    );
    const sideRms = parseAstatsOverallRms(sideProbe.stderr || "");
    const isTrueStereo = sideRms !== -Infinity && sideRms > -52;
    return { isTrueStereo, isSilentAudio: false };
  } catch {
    return { isTrueStereo: audioChannels >= 2, isSilentAudio: false };
  }
}

function buildDialogueDuckingFilter(
  lines: Array<{ startSec: number; endSec: number }>,
  duckFactor: number
): string {
  const valid = lines
    .filter(
      (l) =>
        Number.isFinite(l.startSec) &&
        Number.isFinite(l.endSec) &&
        l.endSec > l.startSec
    )
    .slice(0, 45);
  if (valid.length === 0) return "";

  const cond = valid
    .map(
      (l) =>
        `between(t,${Math.max(0, l.startSec).toFixed(2)},${l.endSec.toFixed(2)})`
    )
    .join("+");
  return `,volume=${duckFactor.toFixed(2)}:enable='${cond}'`;
}

async function buildCleanBgmTrack(options: {
  sourceVideoPath: string;
  sourceKey: string;
  mode: Exclude<VocalRemovalMode, "off">;
  lines?: Array<{ startSec: number; endSec: number }>;
}): Promise<{
  bgmId: string;
  wavPath: string;
  mp3Path: string;
  hasAudio: boolean;
  isStereoMusic: boolean;
  isSilentAudio: boolean;
  durationSeconds: number;
}> {
  const { sourceVideoPath, sourceKey, mode, lines = [] } = options;
  const meta = await probeMediaFile(sourceVideoPath);
  const cueSignature = lines
    .slice(0, 45)
    .map((l) => `${Number(l.startSec || 0).toFixed(1)}-${Number(l.endSec || 0).toFixed(1)}`)
    .join(",");

  const bgmId = crypto
    .createHash("sha256")
    .update(`v2::${sourceKey}::${mode}::${cueSignature}`)
    .digest("hex")
    .slice(0, 28);

  const wavPath = path.join(DRAMA_BGM_DIR, `${bgmId}.wav`);
  const mp3Path = path.join(DRAMA_BGM_DIR, `${bgmId}.mp3`);
  const infoPath = path.join(DRAMA_BGM_DIR, `${bgmId}.json`);

  if (fs.existsSync(wavPath) && fs.existsSync(mp3Path) && fs.existsSync(infoPath)) {
    const cachedInfo = JSON.parse(fs.readFileSync(infoPath, "utf8")) as {
      hasAudio: boolean;
      isStereoMusic: boolean;
      isSilentAudio: boolean;
      durationSeconds: number;
    };
    return { bgmId, wavPath, mp3Path, ...cachedInfo };
  }

  let pending = bgmBuildLocks.get(bgmId);
  if (!pending) {
    pending = (async () => {
      if (!meta.hasAudio) {
        await execFileAsync(
          "ffmpeg",
          [
            "-y",
            "-f",
            "lavfi",
            "-t",
            meta.durationSeconds.toFixed(2),
            "-i",
            "anullsrc=channel_layout=stereo:sample_rate=44100",
            "-c:a",
            "pcm_s16le",
            wavPath,
            "-c:a",
            "libmp3lame",
            "-b:a",
            "192k",
            mp3Path,
          ],
          { timeout: 30000 }
        );
        const info = {
          hasAudio: false,
          isStereoMusic: false,
          isSilentAudio: true,
          durationSeconds: meta.durationSeconds,
        };
        fs.writeFileSync(infoPath, JSON.stringify(info), "utf8");
        return { bgmId, wavPath, mp3Path, ...info };
      }

      const stats = await detectAudioStereoStats(sourceVideoPath, meta.audioChannels);

      if (stats.isSilentAudio) {
        await execFileAsync(
          "ffmpeg",
          [
            "-y",
            "-f",
            "lavfi",
            "-t",
            meta.durationSeconds.toFixed(2),
            "-i",
            "anullsrc=channel_layout=stereo:sample_rate=44100",
            "-c:a",
            "pcm_s16le",
            wavPath,
            "-c:a",
            "libmp3lame",
            "-b:a",
            "192k",
            mp3Path,
          ],
          { timeout: 30000 }
        );
        const info = {
          hasAudio: true,
          isStereoMusic: false,
          isSilentAudio: true,
          durationSeconds: meta.durationSeconds,
        };
        fs.writeFileSync(infoPath, JSON.stringify(info), "utf8");
        return { bgmId, wavPath, mp3Path, ...info };
      }

      const isSurround51 =
        meta.audioChannels >= 5 &&
        (meta.channelLayout.includes("5.1") || meta.channelLayout.includes("7.1"));

      let filterGraph = "";
      if (isSurround51) {
        // Drop Front Center dialogue channel completely, then apply gentle Mid-Side polish for lingering dialog bleed
        const surroundDrop =
          "pan=stereo|c0=FL+0.7*SL+0.5*LFE|c1=FR+0.7*SR+0.5*LFE,aresample=44100";
        const midLeakLevel = mode === "strict" ? "0.18" : "0.35";
        const duckPart = buildDialogueDuckingFilter(
          lines,
          mode === "strict" ? 0.65 : 0.82
        );
        filterGraph =
          `[0:a]${surroundDrop},stereotools=mlev=${midLeakLevel}:slev=1.25:softclip=true` +
          `${duckPart},acompressor=threshold=-18dB:ratio=2.2:attack=15:release=180,alimiter=limit=0.95,asplit=2[out_wav][out_mp3]`;
      } else if (stats.isTrueStereo) {
        // True 3-Band Linkwitz-Riley Mid-Side Vocal Remover:
        // - Keeps warm orchestral sub-bass (<110-135Hz) untouched
        // - Strips center-panned dialogue (-36dB) from 135Hz-7.6kHz while keeping stereo music mono-compatible via 7ms Haas decorrelation
        // - Scrubs center reverb resonances in speech formants & smooths ducking during spoken cues
        const bassCut = mode === "strict" ? 110 : 135;
        const bassGain = mode === "strict" ? "0.80" : "0.88";
        const highCut = mode === "strict" ? 7800 : 7600;
        const hiMidLeak = mode === "strict" ? "0.08" : "0.20";
        const reverbNotches =
          mode === "strict"
            ? "equalizer=f=350:t=q:w=1.0:g=-5,equalizer=f=1400:t=q:w=1.2:g=-7,equalizer=f=2800:t=q:w=1.2:g=-7,equalizer=f=4500:t=q:w=1.2:g=-5"
            : "equalizer=f=1500:t=q:w=1.2:g=-4,equalizer=f=2900:t=q:w=1.2:g=-4";
        const duckPart = buildDialogueDuckingFilter(
          lines,
          mode === "strict" ? 0.45 : 0.72
        );

        filterGraph =
          `[0:a]aresample=44100,aformat=channel_layouts=stereo,asplit=3[b1][b2][b3];` +
          `[b1]lowpass=f=${bassCut},lowpass=f=${bassCut},volume=${bassGain}[low];` +
          `[b2]highpass=f=${bassCut},highpass=f=${bassCut},lowpass=f=${highCut},lowpass=f=${highCut},stereotools=mlev=0.015625:slev=1.42:softclip=true,pan=stereo|c0=c0|c1=-1*c1,adelay=0|7,${reverbNotches}[mid];` +
          `[b3]highpass=f=${highCut},highpass=f=${highCut},stereotools=mlev=${hiMidLeak}:slev=1.35,pan=stereo|c0=c0|c1=-1*c1,adelay=0|5[hi];` +
          `[low][mid][hi]amix=inputs=3:normalize=0${duckPart},acompressor=threshold=-18dB:ratio=2.4:attack=15:release=180,alimiter=limit=0.95,asplit=2[out_wav][out_mp3]`;
      } else {
        // Mono or dual-mono source fallback: attenuate core speech formants + spoken-cue ducking without killing bass/high instruments
        const notchDepth = mode === "strict" ? -16 : -11;
        const duckPart = buildDialogueDuckingFilter(
          lines,
          mode === "strict" ? 0.25 : 0.48
        );
        filterGraph =
          `[0:a]aresample=44100,aformat=channel_layouts=stereo,` +
          `equalizer=f=320:t=q:w=1.1:g=${Math.round(notchDepth * 0.7)},` +
          `equalizer=f=750:t=q:w=1.1:g=${notchDepth},` +
          `equalizer=f=1500:t=q:w=1.1:g=${notchDepth},` +
          `equalizer=f=2800:t=q:w=1.1:g=${notchDepth},` +
          `equalizer=f=4400:t=q:w=1.2:g=${Math.round(notchDepth * 0.8)}` +
          `${duckPart},acompressor=threshold=-18dB:ratio=2.2:attack=15:release=180,alimiter=limit=0.95,asplit=2[out_wav][out_mp3]`;
      }

      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-i",
          sourceVideoPath,
          "-vn",
          "-filter_complex",
          filterGraph,
          "-map",
          "[out_wav]",
          "-c:a",
          "pcm_s16le",
          "-ar",
          "44100",
          "-ac",
          "2",
          wavPath,
          "-map",
          "[out_mp3]",
          "-c:a",
          "libmp3lame",
          "-b:a",
          "192k",
          "-ar",
          "44100",
          "-ac",
          "2",
          mp3Path,
        ],
        { timeout: 120000 }
      );

      const info = {
        hasAudio: true,
        isStereoMusic: stats.isTrueStereo || isSurround51,
        isSilentAudio: false,
        durationSeconds: meta.durationSeconds,
      };
      fs.writeFileSync(infoPath, JSON.stringify(info), "utf8");
      return { bgmId, wavPath, mp3Path, ...info };
    })().finally(() => {
      bgmBuildLocks.delete(bgmId);
    });
    bgmBuildLocks.set(bgmId, pending);
  }

  return pending;
}

const sampleVideoLocks = new Map<string, Promise<string>>();

async function ensureSampleDramaVideo(sceneId: string): Promise<string> {
  const meta = SAMPLE_DRAMA_IMAGE_MAP[sceneId];
  if (!meta) {
    throw new Error("រកមិនឃើញឈុតរឿងគំរូនេះទេ។");
  }
  const outPath = path.join(DRAMA_SAMPLES_DIR, `${sceneId}.mp4`);
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 10000) {
    return outPath;
  }

  let pending = sampleVideoLocks.get(sceneId);
  if (!pending) {
    pending = (async () => {
      const imgPath = path.join(__dirname, "src", "assets", "images", meta.file);
      if (!fs.existsSync(imgPath)) {
        throw new Error(`Missing drama image asset: ${meta.file}`);
      }
      const totalFrames = meta.durationSec * 24;
      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-loop",
          "1",
          "-i",
          imgPath,
          "-f",
          "lavfi",
          "-i",
          "anullsrc=channel_layout=stereo:sample_rate=44100",
          "-t",
          String(meta.durationSec),
          "-vf",
          `scale=1440:810:force_original_aspect_ratio=increase,crop=1440:810,zoompan=z='min(zoom+0.00035,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1280x720:fps=24,format=yuv420p`,
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "23",
          "-c:a",
          "aac",
          "-b:a",
          "128k",
          "-shortest",
          "-movflags",
          "+faststart",
          outPath,
        ],
        { timeout: 60000 }
      );
      return outPath;
    })().finally(() => {
      sampleVideoLocks.delete(sceneId);
    });
    sampleVideoLocks.set(sceneId, pending);
  }
  return pending;
}

async function synthesizeDramaLineWithWordTimings(options: {
  text: string;
  voiceProfile: KiriVoiceStyle;
  speed: number;
  startSec: number;
}): Promise<{
  audioBase64: string;
  mimeType: string;
  durationSeconds: number;
  words: DramaWordTiming[];
}> {
  const { text, voiceProfile, speed, startSec } = options;
  const clampedSpeed = Math.min(2.0, Math.max(0.5, Number(speed.toFixed(2))));
  const synthesized = await synthesizeChunkWithCache(text, voiceProfile);

  const workDir = path.join(
    DRAMA_BASE_DIR,
    `line-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`
  );
  fs.mkdirSync(workDir, { recursive: true });

  try {
    const ext = synthesized.mimeType.includes("wav") ? "wav" : "mp3";
    const rawPath = path.join(workDir, `raw.${ext}`);
    const pcmPath = path.join(workDir, "norm.wav");
    const outMp3Path = path.join(workDir, "out.mp3");

    fs.writeFileSync(rawPath, Buffer.from(synthesized.audioBase64, "base64"));

    const needsSpeed = Math.abs(clampedSpeed - 1.0) >= 0.02;
    const pcmArgs = [
      "-y",
      "-i",
      rawPath,
      ...(needsSpeed ? ["-filter:a", `atempo=${clampedSpeed.toFixed(2)}`] : []),
      "-acodec",
      "pcm_s16le",
      "-ar",
      "16000",
      "-ac",
      "1",
      pcmPath,
    ];
    await execFileAsync("ffmpeg", pcmArgs, { timeout: 20000 });

    const wavBuf = fs.readFileSync(pcmPath);
    const dataOffset = 44;
    const pcmBytes = wavBuf.subarray(dataOffset);
    const sampleCount = Math.floor(pcmBytes.length / 2);
    const durationSeconds = Math.max(0.4, Number((sampleCount / 16000).toFixed(3)));

    // Compute 40ms RMS energy frames to locate actual voiced start/end bounds
    const frameSamples = 640; // 40ms at 16kHz
    const frameEnergies: number[] = [];
    let maxRms = 0;
    for (let offset = 0; offset + frameSamples <= sampleCount; offset += frameSamples) {
      let sumSq = 0;
      for (let i = 0; i < frameSamples; i++) {
        const s = pcmBytes.readInt16LE((offset + i) * 2) / 32768;
        sumSq += s * s;
      }
      const rms = Math.sqrt(sumSq / frameSamples);
      if (rms > maxRms) maxRms = rms;
      frameEnergies.push(rms);
    }

    const silenceThreshold = Math.max(0.012, maxRms * 0.08);
    let firstVoicedIdx = 0;
    let lastVoicedIdx = Math.max(0, frameEnergies.length - 1);
    while (firstVoicedIdx < frameEnergies.length && frameEnergies[firstVoicedIdx] < silenceThreshold) {
      firstVoicedIdx++;
    }
    while (lastVoicedIdx > firstVoicedIdx && frameEnergies[lastVoicedIdx] < silenceThreshold) {
      lastVoicedIdx--;
    }

    const activeStartOffset =
      firstVoicedIdx < frameEnergies.length
        ? Math.min(durationSeconds * 0.35, firstVoicedIdx * 0.04)
        : 0;
    const activeEndOffset =
      lastVoicedIdx > firstVoicedIdx
        ? Math.max(activeStartOffset + 0.35, Math.min(durationSeconds, (lastVoicedIdx + 1) * 0.04))
        : durationSeconds;

    // Segment Khmer words and align proportionally over the active voiced speech span
    const tokens = segmentKhmerWords(text);
    const words: DramaWordTiming[] = [];
    if (tokens.length > 0) {
      const weights = tokens.map((w) =>
        Math.max(2, w.replace(/[\u17B6-\u17D3\s]/g, "").length || w.length)
      );
      const totalWeight = weights.reduce((acc, v) => acc + v, 0);
      const activeSpan = Math.max(0.35, activeEndOffset - activeStartOffset);

      let cursor = startSec + activeStartOffset;
      for (let i = 0; i < tokens.length; i++) {
        const slice = (weights[i] / totalWeight) * activeSpan;
        const wStart = Number(cursor.toFixed(3));
        const wEnd =
          i === tokens.length - 1
            ? Number((startSec + activeEndOffset).toFixed(3))
            : Number((cursor + slice).toFixed(3));
        cursor += slice;
        words.push({
          word: tokens[i],
          startSec: wStart,
          endSec: Math.max(wStart + 0.06, wEnd),
        });
      }
    }

    await execFileAsync(
      "ffmpeg",
      ["-y", "-i", pcmPath, "-c:a", "libmp3lame", "-b:a", "192k", "-ar", "44100", outMp3Path],
      { timeout: 20000 }
    );

    const outMp3 = fs.readFileSync(outMp3Path);
    return {
      audioBase64: outMp3.toString("base64"),
      mimeType: "audio/mpeg",
      durationSeconds,
      words,
    };
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup errors
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true });
  });

  // Full KiriTTS + VoxCPM2 voice catalog endpoint
  app.get("/api/voices/kiritts", async (req, res) => {
    const forceRefresh = req.query.refresh === "1" || req.query.refresh === "true";
    const data = await syncVoicesFromKiriTts(forceRefresh);
    res.json(data);
  });

  // Authentic KiriTTS sample audio proxy
  app.get("/api/voices/preview", async (req, res) => {
    try {
      const voiceId = typeof req.query.id === "string" ? req.query.id.toLowerCase() : "";
      if (!voiceId) {
        res.status(400).json({ error: "Missing voice id" });
        return;
      }

      const catalog = await syncVoicesFromKiriTts(false);
      const voice = catalog.voices.find((v) => v.id === voiceId);
      if (!voice || !voice.previewAudioUrl) {
        res.status(404).json({ error: "មិនមានឯកសារសំឡេងសាកល្បងសម្រាប់សំឡេងនេះទេ។" });
        return;
      }

      const upstream = await fetch(voice.previewAudioUrl, {
        signal: AbortSignal.timeout(10000),
      });
      if (!upstream.ok) {
        res.status(502).json({ error: "មិនអាចទាញយកសំឡេងសាកល្បងពី KiriTTS បានទេ។" });
        return;
      }

      const contentType =
        upstream.headers.get("content-type") ||
        (voice.previewAudioUrl.endsWith(".wav") ? "audio/wav" : "audio/mpeg");
      const buffer = Buffer.from(await upstream.arrayBuffer());

      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.send(buffer);
    } catch {
      res.status(502).json({ error: "មិនអាចចាក់សំឡេងសាកល្បងបានទេ។" });
    }
  });

  // Khmer Text-to-Speech powered by VoxCPM2 (chomroeun123/voxcpm2-khmer-tts-) or KIRI_API_KEY
  app.post("/api/tts", async (req, res) => {
    try {
      const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const voiceId = typeof req.body?.voiceId === "string" ? req.body.voiceId.toLowerCase() : "maly";

      if (!rawText) {
        res.status(400).json({ error: "សូមបញ្ចូលអត្ថបទភាសាខ្មែរជាមុនសិន។" });
        return;
      }

      if (rawText.length > 1500) {
        res.status(400).json({
          error: "អត្ថបទវែងពេកសម្រាប់សំណើតែមួយ។ សូមអានជាផ្នែកៗ។",
        });
        return;
      }

      const catalog = await syncVoicesFromKiriTts(false);
      const voiceProfile =
        catalog.voices.find((v) => v.id === voiceId) || catalog.voices[0];

      const result = await synthesizeChunkWithCache(rawText, voiceProfile);

      res.json({
        audioBase64: result.audioBase64,
        mimeType: result.mimeType,
        provider: result.provider,
        voiceId: voiceProfile.id,
        cached: result.cached,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn("[VoxCPM2 TTS Warning]", message);
      res.status(502).json({
        error: "មិនអាចបង្កើតសំឡេងតាមរយៈ VoxCPM2 បានទេនៅពេលនេះ។ សូមព្យាយាមម្តងទៀត។",
      });
    }
  });

  // Smart Studio Synthesis & FFmpeg MP3/WAV Export (unlimited characters, optional ?stream=1 SSE progress)
  app.post("/api/tts/studio", async (req, res) => {
    const wantsStream = req.query.stream === "1";
    let clientDisconnected = false;
    res.on("close", () => {
      if (!res.writableFinished) {
        clientDisconnected = true;
      }
    });

    const sendSse = (event: string, payload: unknown) => {
      if (!wantsStream || res.writableEnded || clientDisconnected) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const voiceId = typeof req.body?.voiceId === "string" ? req.body.voiceId.toLowerCase() : "maly";
      const rawSpeed = typeof req.body?.speed === "number" ? req.body.speed : 1.0;
      const speed = Math.min(2.0, Math.max(0.5, Number.isFinite(rawSpeed) ? rawSpeed : 1.0));
      const previewFormat = req.body?.previewFormat === "wav" ? "wav" : "mp3";

      if (!rawText) {
        res.status(400).json({ error: "សូមបញ្ចូលអត្ថបទភាសាខ្មែរជាមុនសិន។" });
        return;
      }

      const chunks = splitKhmerTextIntoSmartChunks(rawText, 250);
      if (chunks.length === 0) {
        res.status(400).json({ error: "សូមបញ្ចូលអត្ថបទភាសាខ្មែរជាមុនសិន។" });
        return;
      }

      if (wantsStream) {
        res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.flushHeaders?.();
      }

      const catalog = await syncVoicesFromKiriTts(false);
      const voiceProfile =
        catalog.voices.find((v) => v.id === voiceId) || catalog.voices[0];

      const useKiriDirect =
        Boolean(process.env.KIRI_API_KEY?.trim()) && !voiceProfile.isVoxCpmPreset;
      const providerKey = useKiriDirect ? "kiritts" : "voxcpm2";
      const audioId = crypto
        .createHash("sha256")
        .update(`${providerKey}::${voiceProfile.id}::${speed.toFixed(2)}::${chunks.join("\n")}`)
        .digest("hex")
        .slice(0, 32);

      const cachedMp3Path = path.join(EXPORT_CACHE_DIR, `${audioId}.mp3`);
      const cachedWavPath = path.join(EXPORT_CACHE_DIR, `${audioId}.wav`);
      const cachedMetaPath = path.join(EXPORT_CACHE_DIR, `${audioId}.meta.json`);

      let exportResult: {
        mp3Path: string;
        wavPath: string;
        durationSeconds: number;
        mp3SizeBytes: number;
        wavSizeBytes: number;
      };
      let fromCache = false;

      let heartbeatTimer: NodeJS.Timeout | null = null;
      if (wantsStream) {
        heartbeatTimer = setInterval(() => {
          if (!res.writableEnded && !clientDisconnected) {
            res.write(": keep-alive\n\n");
          }
        }, 12000);
      }

      try {
        if (
          fs.existsSync(cachedMp3Path) &&
          fs.existsSync(cachedWavPath) &&
          fs.existsSync(cachedMetaPath)
        ) {
          fromCache = true;
          sendSse("progress", { currentChunk: chunks.length, totalChunks: chunks.length });
          const meta = JSON.parse(fs.readFileSync(cachedMetaPath, "utf8")) as {
            durationSeconds: number;
            mp3SizeBytes: number;
            wavSizeBytes: number;
          };
          exportResult = {
            mp3Path: cachedMp3Path,
            wavPath: cachedWavPath,
            ...meta,
          };
        } else {
          const chunkBuffers: Array<{ buffer: Buffer; mimeType: string }> = new Array(
            chunks.length
          );
          let completedCount = 0;
          const SYNTH_CONCURRENCY = useKiriDirect ? 3 : 1;
          let nextIdx = 0;

          const runWorker = async () => {
            while (!clientDisconnected) {
              const idx = nextIdx++;
              if (idx >= chunks.length) break;
              const synthesized = await synthesizeChunkWithCache(chunks[idx], voiceProfile);
              chunkBuffers[idx] = {
                buffer: Buffer.from(synthesized.audioBase64, "base64"),
                mimeType: synthesized.mimeType,
              };
              completedCount += 1;
              sendSse("progress", {
                currentChunk: completedCount,
                totalChunks: chunks.length,
              });
            }
          };

          sendSse("progress", { currentChunk: 0, totalChunks: chunks.length });
          await Promise.all(
            Array.from(
              { length: Math.min(SYNTH_CONCURRENCY, chunks.length) },
              () => runWorker()
            )
          );

          if (clientDisconnected) {
            return;
          }

          exportResult = await stitchAndExportAudio({
            audioId,
            chunkBuffers,
            speed,
          });
        }
      } finally {
        if (heartbeatTimer) {
          clearInterval(heartbeatTimer);
        }
      }

      const previewPath =
        previewFormat === "wav" ? exportResult.wavPath : exportResult.mp3Path;
      const previewStats = fs.statSync(previewPath);
      const inlineBase64 =
        previewStats.size <= 4 * 1024 * 1024
          ? fs.readFileSync(previewPath).toString("base64")
          : "";
      const payload = {
        audioId,
        voiceId: voiceProfile.id,
        speed: Number(speed.toFixed(2)),
        chunkCount: chunks.length,
        durationSeconds: exportResult.durationSeconds,
        mp3SizeBytes: exportResult.mp3SizeBytes,
        wavSizeBytes: exportResult.wavSizeBytes,
        audioBase64: inlineBase64,
        mimeType: previewFormat === "wav" ? "audio/wav" : "audio/mpeg",
        streamUrl: `/api/tts/download/${audioId}?format=${previewFormat}&inline=1`,
        downloadMp3Url: `/api/tts/download/${audioId}?format=mp3`,
        downloadWavUrl: `/api/tts/download/${audioId}?format=wav`,
        cached: fromCache,
      };

      if (wantsStream) {
        sendSse("complete", payload);
        res.end();
      } else {
        res.json(payload);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn("[Studio TTS Export Warning]", message);
      const friendlyError =
        "មិនអាចបង្កើតឯកសារសំឡេង MP3 / WAV បានទេនៅពេលនេះ។ សូមព្យាយាមម្តងទៀត។";
      if (wantsStream && res.headersSent) {
        sendSse("error", { error: friendlyError });
        res.end();
      } else {
        res.status(502).json({ error: friendlyError });
      }
    }
  });

  // Download or stream finished MP3 / WAV audio file cleanly
  app.get("/api/tts/download/:audioId", (req, res) => {
    const audioId = req.params.audioId;
    if (!/^[a-f0-9]{16,64}$/.test(audioId)) {
      res.status(400).json({ error: "Invalid audio id" });
      return;
    }

    const format = req.query.format === "wav" ? "wav" : "mp3";
    const isInlineStream = req.query.inline === "1";
    const filePath = path.join(EXPORT_CACHE_DIR, `${audioId}.${format}`);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: "រកមិនឃើញឯកសារសំឡេងទេ។ សូមបង្កើតសំឡេងជាមុនសិន។" });
      return;
    }

    res.setHeader("Content-Type", format === "wav" ? "audio/wav" : "audio/mpeg");
    if (!isInlineStream) {
      const { asciiFallback, utf8Name } = sanitizeDownloadFilename(req.query.name, format);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(utf8Name)}`
      );
    }
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.sendFile(filePath);
  });

  // Upload a Chinese drama video file for Khmer dubbing + popping word subtitles
  app.post(
    "/api/drama/upload",
    express.raw({ type: "*/*", limit: "250mb" }),
    async (req, res) => {
      try {
        const rawBuf = req.body;
        if (!Buffer.isBuffer(rawBuf) || rawBuf.length === 0) {
          res.status(400).json({ error: "សូមជ្រើសរើសឯកសារវីដេអូជាមុនសិន។" });
          return;
        }

        const headerName =
          typeof req.headers["x-filename"] === "string"
            ? decodeURIComponent(req.headers["x-filename"])
            : "drama.mp4";
        const extMatch = path.extname(headerName).toLowerCase();
        const safeExt = [".mp4", ".mov", ".webm", ".mkv", ".m4v"].includes(extMatch)
          ? extMatch
          : ".mp4";

        const videoId = crypto.randomBytes(12).toString("hex");
        const videoPath = path.join(DRAMA_VIDEOS_DIR, `${videoId}${safeExt}`);
        fs.writeFileSync(videoPath, rawBuf);

        const meta = await probeMediaFile(videoPath);
        res.json({
          videoId,
          videoUrl: `/api/drama/video/${videoId}`,
          durationSeconds: meta.durationSeconds,
          width: meta.width,
          height: meta.height,
          hasAudio: meta.hasAudio,
        });
      } catch (err: unknown) {
        console.warn("[Drama Upload Warning]", err);
        res.status(500).json({
          error: "មិនអាចផ្ទុកឯកសារវីដេអូបានទេ។ សូមប្រាកដថាជាឯកសារ MP4, MOV ឬ WebM ត្រឹមត្រូវ។",
        });
      }
    }
  );

  // Stream uploaded Chinese drama video with Range support
  app.get("/api/drama/video/:videoId", (req, res) => {
    const videoId = req.params.videoId;
    if (!/^[a-f0-9]{16,40}$/.test(videoId)) {
      res.status(400).json({ error: "Invalid video id" });
      return;
    }

    const candidates = [".mp4", ".mov", ".webm", ".mkv", ".m4v"].map((ext) =>
      path.join(DRAMA_VIDEOS_DIR, `${videoId}${ext}`)
    );
    const found = candidates.find((p) => fs.existsSync(p));
    if (!found) {
      res.status(404).json({ error: "រកមិនឃើញវីដេអូទេ។" });
      return;
    }
    res.sendFile(found);
  });

  // Stream generated MP4 video for built-in Chinese drama sample scenes
  app.get("/api/drama/sample-video/:sceneId", async (req, res) => {
    try {
      const sceneId = req.params.sceneId;
      if (!SAMPLE_DRAMA_IMAGE_MAP[sceneId]) {
        res.status(404).json({ error: "រកមិនឃើញឈុតគំរូនេះទេ។" });
        return;
      }
      const mp4Path = await ensureSampleDramaVideo(sceneId);
      res.setHeader("Content-Type", "video/mp4");
      res.setHeader("Cache-Control", "public, max-age=86400");
      res.sendFile(mp4Path);
    } catch (err: unknown) {
      console.warn("[Drama Sample Video Error]", err);
      res.status(500).json({ error: "មិនអាចបង្កើតវីដេអូគំរូបានទេ។" });
    }
  });

  // Extract clean BGM-only audio (suppress spoken vocals cleanly, preserving music)
  app.post("/api/drama/clean-bgm", async (req, res) => {
    try {
      const videoId =
        typeof req.body?.videoId === "string" ? req.body.videoId.trim() : "";
      const sampleSceneId =
        typeof req.body?.sampleSceneId === "string" ? req.body.sampleSceneId.trim() : "";
      const mode: Exclude<VocalRemovalMode, "off"> =
        req.body?.mode === "strict" ? "strict" : "balanced";
      const lines = Array.isArray(req.body?.lines)
        ? (req.body.lines as Array<{ startSec: number; endSec: number }>)
        : [];

      let sourceVideoPath = "";
      let sourceKey = "";
      if (videoId && /^[a-f0-9]{16,40}$/.test(videoId)) {
        const candidates = [".mp4", ".mov", ".webm", ".mkv", ".m4v"].map((ext) =>
          path.join(DRAMA_VIDEOS_DIR, `${videoId}${ext}`)
        );
        sourceVideoPath = candidates.find((p) => fs.existsSync(p)) || "";
        sourceKey = `video:${videoId}`;
      } else if (sampleSceneId && SAMPLE_DRAMA_IMAGE_MAP[sampleSceneId]) {
        sourceVideoPath = await ensureSampleDramaVideo(sampleSceneId);
        sourceKey = `sample:${sampleSceneId}`;
      }

      if (!sourceVideoPath || !fs.existsSync(sourceVideoPath)) {
        res.status(404).json({ error: "រកមិនឃើញប្រភពវីដេអូសម្រាប់បំបែកសាច់ភ្លេងទេ។" });
        return;
      }

      const bgm = await buildCleanBgmTrack({
        sourceVideoPath,
        sourceKey,
        mode,
        lines,
      });

      res.json({
        bgmId: bgm.bgmId,
        bgmUrl: `/api/drama/bgm/${bgm.bgmId}`,
        mode,
        hasAudio: bgm.hasAudio,
        isStereoMusic: bgm.isStereoMusic,
        isSilentAudio: bgm.isSilentAudio,
        durationSeconds: bgm.durationSeconds,
      });
    } catch (err: unknown) {
      console.warn("[Drama Clean BGM Error]", err);
      res.status(502).json({
        error: "មិនអាចបំបែកសាច់ភ្លេងចេញពីសំឡេងនិយាយបានទេនៅពេលនេះ។",
      });
    }
  });

  // Stream clean BGM-only MP3 track for browser video preview
  app.get("/api/drama/bgm/:bgmId", (req, res) => {
    const bgmId = req.params.bgmId;
    if (!/^[a-f0-9]{16,40}$/.test(bgmId)) {
      res.status(400).json({ error: "Invalid bgm id" });
      return;
    }
    const mp3Path = path.join(DRAMA_BGM_DIR, `${bgmId}.mp3`);
    if (!fs.existsSync(mp3Path)) {
      res.status(404).json({ error: "រកមិនឃើញឯកសារសាច់ភ្លេងទេ។" });
      return;
    }
    res.setHeader("Content-Type", "audio/mpeg");
    res.setHeader("Cache-Control", "public, max-age=86400");
    res.sendFile(mp3Path);
  });

  // Gemini AI: Transcribe uploaded Chinese drama audio OR translate Chinese script/SRT to natural Khmer dubbing lines with character voice matching
  app.post("/api/drama/translate", async (req, res) => {
    try {
      const videoId =
        typeof req.body?.videoId === "string" ? req.body.videoId.trim() : "";
      const chineseScript =
        typeof req.body?.chineseScript === "string" ? req.body.chineseScript.trim() : "";
      const castPreferences = Array.isArray(req.body?.castPreferences)
        ? (req.body.castPreferences as Array<{
            id: string;
            nameKh: string;
            gender: "Female" | "Male";
            voiceId: string;
          }>)
        : [];
      const femaleDefaultVoiceId =
        typeof req.body?.femaleDefaultVoiceId === "string"
          ? req.body.femaleDefaultVoiceId.trim().toLowerCase()
          : "maly";
      const maleDefaultVoiceId =
        typeof req.body?.maleDefaultVoiceId === "string"
          ? req.body.maleDefaultVoiceId.trim().toLowerCase()
          : "bora";

      if (!videoId && !chineseScript) {
        res.status(400).json({
          error: "សូមបញ្ចូលវីដេអូរឿងភាគចិន ឬអត្ថបទចិនជាមុនសិន។",
        });
        return;
      }

      const ai = getGeminiClient();
      const catalog = await syncVoicesFromKiriTts(false);
      const khmerVoices = catalog.voices.filter((v) => !v.isEnglish);
      const voiceListSummary = khmerVoices
        .map((v) => `${v.id} (${v.gender}, ${v.khmerName}: ${v.roleKh})`)
        .join("; ");

      const castGuide =
        castPreferences.length > 0
          ? `\nUser-configured characters to reuse when speakers match (you may add extra speakerIds if additional people speak):\n` +
            castPreferences
              .map(
                (c) =>
                  `- speakerId="${c.id}", speakerNameKh="${c.nameKh}", gender="${c.gender}", preferredVoiceId="${c.voiceId}"`
              )
              .join("\n")
          : "";

      const responseSchema = {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            speakerId: {
              type: Type.STRING,
              description: "Consistent short speaker key like male_lead, female_lead, elder, narrator.",
            },
            speakerNameKh: {
              type: Type.STRING,
              description: "Natural Khmer character role name like តួឯកស្រី, តួឯកប្រុស, លោកគ្រូ, ព្រះមហាក្សត្រ.",
            },
            speakerGender: {
              type: Type.STRING,
              description: "Either Female or Male.",
            },
            speakerToneKh: {
              type: Type.STRING,
              description: "Short Khmer vocal personality/tone description (e.g. ទន់ភ្លន់ កក់ក្តៅ or ម៉ឺងម៉ាត់ មានអំណាច).",
            },
            recommendedVoiceId: {
              type: Type.STRING,
              description: "Best matching Khmer voice id from the available voices list matching speakerGender.",
            },
            chineseText: {
              type: Type.STRING,
              description: "Original Chinese spoken line.",
            },
            khmerText: {
              type: Type.STRING,
              description: "Natural, expressive, conversational Khmer drama dubbing line matching spoken length.",
            },
            startSec: {
              type: Type.NUMBER,
              description: "Start time in seconds.",
            },
            endSec: {
              type: Type.NUMBER,
              description: "End time in seconds.",
            },
          },
          required: [
            "speakerId",
            "speakerNameKh",
            "speakerGender",
            "speakerToneKh",
            "recommendedVoiceId",
            "chineseText",
            "khmerText",
            "startSec",
            "endSec",
          ],
        },
      };

      const systemInstruction =
        "You are an expert Chinese-to-Khmer television drama dubbing director and scriptwriter. " +
        "Translate Chinese dialogue into natural, emotional, idiomatic spoken Khmer suitable for voice-over dubbing in Chinese dramas. " +
        "Keep Khmer lines concise enough to fit comfortably inside the dialogue time window. " +
        "Identify each speaker's gender (Female or Male) accurately, describe their vocal personality briefly in Khmer (speakerToneKh), " +
        "and pick the best matching recommendedVoiceId strictly matching speakerGender from this Khmer voice catalog:\n" +
        voiceListSummary +
        castGuide;

      let rawJsonText = "[]";

      if (videoId) {
        if (!/^[a-f0-9]{16,40}$/.test(videoId)) {
          res.status(400).json({ error: "Invalid video id" });
          return;
        }
        const candidates = [".mp4", ".mov", ".webm", ".mkv", ".m4v"].map((ext) =>
          path.join(DRAMA_VIDEOS_DIR, `${videoId}${ext}`)
        );
        const videoPath = candidates.find((p) => fs.existsSync(p));
        if (!videoPath) {
          res.status(404).json({ error: "រកមិនឃើញឯកសារវីដេអូសម្រាប់វិភាគទេ។" });
          return;
        }

        const mediaMeta = await probeMediaFile(videoPath);
        if (!mediaMeta.hasAudio) {
          res.status(400).json({
            error: "វីដេអូនេះមិនមានសំឡេងដើមទេ។ សូមប្រើផ្ទាំងបកប្រែអត្ថបទចិន ឬបញ្ចូលប្រយោគខ្មែរដោយផ្ទាល់។",
          });
          return;
        }

        const audioExtractPath = path.join(DRAMA_BASE_DIR, `${videoId}-extract.mp3`);
        await execFileAsync(
          "ffmpeg",
          [
            "-y",
            "-i",
            videoPath,
            "-vn",
            "-ac",
            "1",
            "-ar",
            "16000",
            "-b:a",
            "64k",
            "-t",
            "180",
            audioExtractPath,
          ],
          { timeout: 45000 }
        );

        const audioBase64 = fs.readFileSync(audioExtractPath).toString("base64");
        try {
          fs.unlinkSync(audioExtractPath);
        } catch {
          // Ignore temp cleanup
        }

        const response = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: "audio/mpeg",
                  data: audioBase64,
                },
              },
              {
                text:
                  `Listen carefully to this Chinese drama audio (duration ~${mediaMeta.durationSeconds}s). ` +
                  `Transcribe every Chinese spoken dialogue segment with accurate startSec and endSec timestamps, identify each speaker's gender (Female or Male), role name in Khmer, vocal tone, best matching Khmer voice ID, and translate each line into natural spoken Khmer for dubbing.`,
              },
            ],
          },
          config: {
            systemInstruction,
            responseMimeType: "application/json",
            responseSchema,
          },
        });
        rawJsonText = (response.text ?? "[]").trim();
      } else {
        const response = await ai.models.generateContent({
          model: "gemini-4-hydrogen",
          contents:
            `Convert and translate the following Chinese drama script or SRT subtitles into timed Khmer dubbing lines. ` +
            `Analyze each speaker's gender (Female or Male), character role, vocal tone, and assign the best matching Khmer voice ID. ` +
            `If timestamps are present (e.g. SRT), preserve them in startSec/endSec; otherwise estimate realistic sequential timestamps starting at 0.5s.\n\n` +
            chineseScript,
          config: {
            systemInstruction,
            responseMimeType: "application/json",
            responseSchema,
          },
        });
        rawJsonText = (response.text ?? "[]").trim();
      }

      const parsed = JSON.parse(rawJsonText) as Array<{
        speakerId: string;
        speakerNameKh: string;
        speakerGender: string;
        speakerToneKh?: string;
        recommendedVoiceId?: string;
        chineseText: string;
        khmerText: string;
        startSec: number;
        endSec: number;
      }>;

      const resolveGenderMatchedVoice = (
        speakerId: string,
        gender: "Female" | "Male",
        suggestedId?: string
      ): string => {
        const pref = castPreferences.find((c) => c.id === speakerId && c.gender === gender);
        if (pref?.voiceId) {
          const validPref = khmerVoices.find((v) => v.id === pref.voiceId.toLowerCase());
          if (validPref) return validPref.id;
        }
        const raw = (suggestedId || "").trim().toLowerCase();
        const validSuggested = khmerVoices.find((v) => v.id === raw && v.gender === gender);
        if (validSuggested) return validSuggested.id;

        const preferredDefaultId = gender === "Female" ? femaleDefaultVoiceId : maleDefaultVoiceId;
        const validDefault = khmerVoices.find(
          (v) => v.id === preferredDefaultId && v.gender === gender
        );
        if (validDefault) return validDefault.id;

        return khmerVoices.find((v) => v.gender === gender)?.id || khmerVoices[0]?.id || "maly";
      };

      const lines = (Array.isArray(parsed) ? parsed : []).map((item, idx) => {
        const startSec = Math.max(0, Number(item.startSec) || idx * 4.5);
        const endSec = Math.max(startSec + 0.8, Number(item.endSec) || startSec + 4);
        const gender: "Female" | "Male" =
          item.speakerGender?.toLowerCase() === "female" ? "Female" : "Male";
        const speakerId = (item.speakerId || `speaker_${idx % 2}`).trim();
        return {
          speakerId,
          speakerNameKh: (item.speakerNameKh || (gender === "Female" ? "តួស្រី" : "តួប្រុស")).trim(),
          speakerGender: gender,
          speakerToneKh: (item.speakerToneKh || "").trim(),
          recommendedVoiceId: resolveGenderMatchedVoice(
            speakerId,
            gender,
            item.recommendedVoiceId
          ),
          chineseText: (item.chineseText || "").trim(),
          khmerText: (item.khmerText || "").trim(),
          startSec: Number(startSec.toFixed(2)),
          endSec: Number(endSec.toFixed(2)),
        };
      });

      res.json({ lines });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.warn("[Gemini Drama Translate Error]", message);
      res.status(502).json({
        error: message.includes("GEMINI_API_KEY")
          ? message
          : "មិនអាចបកប្រែរឿងភាគចិនជាភាសាខ្មែរបានទេនៅពេលនេះ។ សូមពិនិត្យ GEMINI_API_KEY ឬព្យាយាមម្តងទៀត។",
      });
    }
  });

  // Analyze characters across dialogue lines to infer Male/Female gender, personality tone, and best matching Khmer voice
  app.post("/api/drama/analyze-cast-voices", async (req, res) => {
    try {
      const rawLines = Array.isArray(req.body?.lines)
        ? (req.body.lines as Array<{
            id: string;
            speakerId: string;
            speakerNameKh: string;
            chineseText?: string;
            khmerText: string;
          }>)
        : [];
      const existingCast = Array.isArray(req.body?.cast)
        ? (req.body.cast as Array<{
            id: string;
            nameKh: string;
            gender: "Female" | "Male";
            voiceId: string;
          }>)
        : [];
      const femaleDefaultVoiceId =
        typeof req.body?.femaleDefaultVoiceId === "string"
          ? req.body.femaleDefaultVoiceId.trim().toLowerCase()
          : "maly";
      const maleDefaultVoiceId =
        typeof req.body?.maleDefaultVoiceId === "string"
          ? req.body.maleDefaultVoiceId.trim().toLowerCase()
          : "bora";

      if (rawLines.length === 0) {
        res.status(400).json({ error: "មិនមានបន្ទាត់សន្ទនាសម្រាប់វិភាគតួអង្គទេ។" });
        return;
      }

      const catalog = await syncVoicesFromKiriTts(false);
      const khmerVoices = catalog.voices.filter((v) => !v.isEnglish);
      const femaleVoices = khmerVoices.filter((v) => v.gender === "Female");
      const maleVoices = khmerVoices.filter((v) => v.gender === "Male");

      // Group lines by speakerId so every character appears in the analysis
      const grouped = new Map<
        string,
        { speakerId: string; nameKh: string; existingGender?: "Female" | "Male"; sampleLines: string[] }
      >();
      for (const l of rawLines) {
        const spId = (l.speakerId || "speaker_1").trim();
        const existing = existingCast.find((c) => c.id === spId);
        if (!grouped.has(spId)) {
          grouped.set(spId, {
            speakerId: spId,
            nameKh: existing?.nameKh || l.speakerNameKh || spId,
            existingGender: existing?.gender,
            sampleLines: [],
          });
        }
        const entry = grouped.get(spId)!;
        const snippet = [l.chineseText, l.khmerText].filter(Boolean).join(" / ").trim();
        if (snippet && entry.sampleLines.length < 5) {
          entry.sampleLines.push(snippet);
        }
      }

      const pickDistinctVoice = (
        gender: "Female" | "Male",
        usedIds: Set<string>,
        preferredId?: string
      ): string => {
        const pool = gender === "Female" ? femaleVoices : maleVoices;
        const cleanedPref = (preferredId || "").trim().toLowerCase();
        if (cleanedPref && pool.some((v) => v.id === cleanedPref) && !usedIds.has(cleanedPref)) {
          usedIds.add(cleanedPref);
          return cleanedPref;
        }
        const defaultId = gender === "Female" ? femaleDefaultVoiceId : maleDefaultVoiceId;
        if (pool.some((v) => v.id === defaultId) && !usedIds.has(defaultId)) {
          usedIds.add(defaultId);
          return defaultId;
        }
        const unused = pool.find((v) => !usedIds.has(v.id));
        if (unused) {
          usedIds.add(unused.id);
          return unused.id;
        }
        return pool[0]?.id || khmerVoices[0]?.id || "maly";
      };

      const usedVoiceIds = new Set<string>();

      if (process.env.GEMINI_API_KEY?.trim()) {
        try {
          const ai = getGeminiClient();
          const voiceSummary = khmerVoices
            .map((v) => `${v.id} (${v.gender}, ${v.khmerName}: ${v.roleKh} — ${v.descriptionKh})`)
            .join("\n");

          const characterSummary = Array.from(grouped.values())
            .map(
              (c) =>
                `speakerId="${c.speakerId}", currentNameKh="${c.nameKh}", currentGender="${c.existingGender || "Unknown"}"\nSample lines:\n${c.sampleLines.map((s) => `  - ${s}`).join("\n")}`
            )
            .join("\n\n");

          const responseSchema = {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                speakerId: { type: Type.STRING },
                speakerNameKh: { type: Type.STRING },
                gender: { type: Type.STRING, description: "Female or Male" },
                toneKh: {
                  type: Type.STRING,
                  description: "Short Khmer vocal personality (2-5 words)",
                },
                recommendedVoiceId: {
                  type: Type.STRING,
                  description: "Exact voice id from catalog strictly matching gender",
                },
                reasonKh: {
                  type: Type.STRING,
                  description: "Brief 1-sentence Khmer reason why this voice fits this character",
                },
              },
              required: [
                "speakerId",
                "speakerNameKh",
                "gender",
                "toneKh",
                "recommendedVoiceId",
                "reasonKh",
              ],
            },
          };

          const aiResp = await ai.models.generateContent({
            model: "gemini-4-hydrogen",
            contents:
              `Analyze the drama characters below based on their dialogue lines and assign each character their gender (Female or Male), vocal tone in Khmer, and the best distinct Khmer voice ID from the catalog.\n\n` +
              `Available Khmer Voice Catalog:\n${voiceSummary}\n\n` +
              `Characters & Dialogue Samples:\n${characterSummary}`,
            config: {
              systemInstruction:
                "You are a Khmer voice-casting director for Chinese television dramas. " +
                "Match each character's gender strictly (Female characters must get Female voices, Male characters must get Male voices). " +
                "Avoid assigning the exact same voice ID to two different characters when multiple voices of that gender exist. " +
                "Write natural Khmer labels and brief explanations.",
              responseMimeType: "application/json",
              responseSchema,
            },
          });

          const parsed = JSON.parse((aiResp.text ?? "[]").trim()) as Array<{
            speakerId: string;
            speakerNameKh: string;
            gender: string;
            toneKh: string;
            recommendedVoiceId: string;
            reasonKh: string;
          }>;

          if (Array.isArray(parsed) && parsed.length > 0) {
            const characters = parsed.map((item) => {
              const g: "Female" | "Male" =
                item.gender?.toLowerCase() === "female" ? "Female" : "Male";
              const voiceId = pickDistinctVoice(g, usedVoiceIds, item.recommendedVoiceId);
              return {
                speakerId: item.speakerId,
                speakerNameKh: item.speakerNameKh || (g === "Female" ? "តួស្រី" : "តួប្រុស"),
                gender: g,
                toneKh: item.toneKh || (g === "Female" ? "ទន់ភ្លន់ និងច្បាស់លាស់" : "ធ្ងន់ធ្លាក់ និងម៉ឺងម៉ាត់"),
                recommendedVoiceId: voiceId,
                reasonKh:
                  item.reasonKh ||
                  `ស័ក្តិសមសម្រាប់${item.speakerNameKh || "តួអង្គ"} (${g === "Female" ? "សំឡេងស្រី" : "សំឡេងប្រុស"})`,
              };
            });
            res.json({ characters });
            return;
          }
        } catch (aiErr) {
          console.warn("[Analyze Cast Fallback]", aiErr);
        }
      }

      // Clean deterministic character-gender analysis fallback
      const characters = Array.from(grouped.values()).map((c) => {
        const joined = `${c.nameKh} ${c.sampleLines.join(" ")}`.toLowerCase();
        const looksFemale =
          c.existingGender === "Female" ||
          /ស្រី|អូន|នាង|ម្តាយ|ម៉ែ|ម្ចាស់ក្សត្រី|មហេសី|female|her|she/.test(joined);
        const looksMale =
          c.existingGender === "Male" ||
          /ប្រុស|បង|លោក|ស្តេច|ព្រះបាទ|មេទ័ព|លោកគ្រូ|father|male|him|he/.test(joined);
        const g: "Female" | "Male" =
          c.existingGender || (looksFemale && !looksMale ? "Female" : looksMale ? "Male" : "Female");
        const voiceId = pickDistinctVoice(g, usedVoiceIds);
        const voiceMeta = khmerVoices.find((v) => v.id === voiceId);
        return {
          speakerId: c.speakerId,
          speakerNameKh: c.nameKh,
          gender: g,
          toneKh: voiceMeta?.roleKh || (g === "Female" ? "ទន់ភ្លន់ រំជួលចិត្ត" : "ធ្ងន់ធ្លាក់ សុភាព"),
          recommendedVoiceId: voiceId,
          reasonKh: `បានជ្រើសសំឡេង «${voiceMeta?.khmerName || voiceId}» ឱ្យត្រូវនឹងភេទ${g === "Female" ? "ស្រី" : "ប្រុស"}របស់តួអង្គ។`,
        };
      });

      res.json({ characters });
    } catch (err: unknown) {
      console.warn("[Analyze Cast Error]", err);
      res.status(502).json({
        error: "មិនអាចវិភាគតួអង្គ និងជ្រើសរើសសំឡេងបានទេ។ សូមព្យាយាមម្តងទៀត។",
      });
    }
  });

  // Synthesize a single Khmer dialogue line with speech-energy word timings
  app.post("/api/drama/synthesize-line", async (req, res) => {
    try {
      const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
      const voiceId = typeof req.body?.voiceId === "string" ? req.body.voiceId.toLowerCase() : "maly";
      const speed = typeof req.body?.speed === "number" ? req.body.speed : 1.0;
      const startSec = typeof req.body?.startSec === "number" ? Math.max(0, req.body.startSec) : 0;

      if (!text) {
        res.status(400).json({ error: "សូមបញ្ចូលអត្ថបទសន្ទនាភាសាខ្មែរជាមុនសិន។" });
        return;
      }

      const catalog = await syncVoicesFromKiriTts(false);
      const voiceProfile = catalog.voices.find((v) => v.id === voiceId) || catalog.voices[0];

      const result = await synthesizeDramaLineWithWordTimings({
        text,
        voiceProfile,
        speed,
        startSec,
      });

      res.json({
        voiceId: voiceProfile.id,
        ...result,
      });
    } catch (err: unknown) {
      console.warn("[Drama Line TTS Error]", err);
      res.status(502).json({
        error: "មិនអាចបង្កើតសំឡេងខ្មែរសម្រាប់ប្រយោគនេះបានទេ។ សូមព្យាយាមម្តងទៀត។",
      });
    }
  });

  // Batch synthesize all Chinese drama dialogue lines with SSE progress (?stream=1)
  app.post("/api/drama/synthesize-all", async (req, res) => {
    const wantsStream = req.query.stream === "1";
    let clientDisconnected = false;
    res.on("close", () => {
      if (!res.writableFinished) clientDisconnected = true;
    });

    const sendSse = (event: string, payload: unknown) => {
      if (!wantsStream || res.writableEnded || clientDisconnected) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const rawLines = Array.isArray(req.body?.lines)
        ? (req.body.lines as Array<{
            id: string;
            khmerText: string;
            voiceId: string;
            startSec: number;
          }>)
        : [];
      const speed = typeof req.body?.speed === "number" ? req.body.speed : 1.0;

      if (rawLines.length === 0) {
        res.status(400).json({ error: "មិនមានបន្ទាត់សន្ទនាសម្រាប់បញ្ចូលសំឡេងទេ។" });
        return;
      }

      if (wantsStream) {
        res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
        res.setHeader("Cache-Control", "no-cache, no-transform");
        res.setHeader("Connection", "keep-alive");
        res.flushHeaders?.();
      }

      const catalog = await syncVoicesFromKiriTts(false);
      const results: Array<{
        id: string;
        audioBase64: string;
        mimeType: string;
        durationSeconds: number;
        words: DramaWordTiming[];
      }> = new Array(rawLines.length);

      let completed = 0;
      let nextIdx = 0;
      const hasKiriApi = Boolean(process.env.KIRI_API_KEY?.trim());
      const CONCURRENCY = hasKiriApi ? 3 : 1;

      let heartbeatTimer: NodeJS.Timeout | null = null;
      if (wantsStream) {
        heartbeatTimer = setInterval(() => {
          if (!res.writableEnded && !clientDisconnected) {
            res.write(": keep-alive\n\n");
          }
        }, 10000);
      }

      sendSse("progress", { currentChunk: 0, totalChunks: rawLines.length });

      try {
        const worker = async () => {
          while (!clientDisconnected) {
            const idx = nextIdx++;
            if (idx >= rawLines.length) break;
            const line = rawLines[idx];
            const voiceProfile =
              catalog.voices.find((v) => v.id === (line.voiceId || "").toLowerCase()) ||
              catalog.voices[0];

            const synth = await synthesizeDramaLineWithWordTimings({
              text: line.khmerText,
              voiceProfile,
              speed,
              startSec: Number(line.startSec) || 0,
            });
            results[idx] = {
              id: line.id,
              audioBase64: synth.audioBase64,
              mimeType: synth.mimeType,
              durationSeconds: synth.durationSeconds,
              words: synth.words,
            };
            completed += 1;
            sendSse("progress", { currentChunk: completed, totalChunks: rawLines.length });
          }
        };

        await Promise.all(
          Array.from({ length: Math.min(CONCURRENCY, rawLines.length) }, () => worker())
        );
      } finally {
        if (heartbeatTimer) clearInterval(heartbeatTimer);
      }

      if (clientDisconnected) return;

      if (wantsStream) {
        sendSse("complete", { lines: results });
        res.end();
      } else {
        res.json({ lines: results });
      }
    } catch (err: unknown) {
      console.warn("[Drama Batch TTS Error]", err);
      const msg =
        "ម៉ាស៊ីនសំឡេង VoxCPM2 កំពុងរវល់ខ្លាំង។ សូមរង់ចាំបន្តិច ឬព្យាយាមម្តងទៀត។";
      if (wantsStream && res.headersSent) {
        sendSse("error", { error: msg });
        res.end();
      } else {
        res.status(502).json({ error: msg });
      }
    }
  });

  // Export final dubbed Chinese drama MP4 with Khmer voices + burned-in popping word subtitles
  app.post("/api/drama/export-video", async (req, res) => {
    const workDir = path.join(
      DRAMA_BASE_DIR,
      `export-${Date.now()}-${crypto.randomBytes(4).toString("hex")}`
    );
    fs.mkdirSync(workDir, { recursive: true });

    try {
      const videoId =
        typeof req.body?.videoId === "string" ? req.body.videoId.trim() : "";
      const sampleSceneId =
        typeof req.body?.sampleSceneId === "string" ? req.body.sampleSceneId.trim() : "";
      const lines = Array.isArray(req.body?.lines)
        ? (req.body.lines as DramaDialogueLine[])
        : [];
      const originalAudioVolume = Math.min(
        1,
        Math.max(0, Number(req.body?.originalAudioVolume ?? 0.12))
      );
      const vocalRemovalMode: VocalRemovalMode =
        req.body?.vocalRemovalMode === "off"
          ? "off"
          : req.body?.vocalRemovalMode === "strict"
            ? "strict"
            : "balanced";
      const validCanvasModes: VideoCanvasMode[] = ["auto", "16:9", "9:16", "1:1", "4:5", "4:3"];
      const canvasMode: VideoCanvasMode = validCanvasModes.includes(req.body?.canvasMode)
        ? (req.body.canvasMode as VideoCanvasMode)
        : "auto";
      const subtitleSettings = (req.body?.subtitleSettings || {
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
      }) as SubtitleSettings;
      const speed = typeof req.body?.speed === "number" ? req.body.speed : 1.0;

      if (lines.length === 0) {
        res.status(400).json({ error: "មិនមានបន្ទាត់សន្ទនាសម្រាប់នាំចេញវីដេអូទេ។" });
        return;
      }

      let sourceVideoPath = "";
      let sourceKey = "";
      if (videoId && /^[a-f0-9]{16,40}$/.test(videoId)) {
        const candidates = [".mp4", ".mov", ".webm", ".mkv", ".m4v"].map((ext) =>
          path.join(DRAMA_VIDEOS_DIR, `${videoId}${ext}`)
        );
        sourceVideoPath = candidates.find((p) => fs.existsSync(p)) || "";
        sourceKey = `video:${videoId}`;
      } else if (sampleSceneId && SAMPLE_DRAMA_IMAGE_MAP[sampleSceneId]) {
        sourceVideoPath = await ensureSampleDramaVideo(sampleSceneId);
        sourceKey = `sample:${sampleSceneId}`;
      }

      if (!sourceVideoPath || !fs.existsSync(sourceVideoPath)) {
        res.status(404).json({ error: "រកមិនឃើញប្រភពវីដេអូសម្រាប់នាំចេញទេ។" });
        return;
      }

      const sourceMeta = await probeMediaFile(sourceVideoPath);
      const catalog = await syncVoicesFromKiriTts(false);

      // Ensure every line has synthesized audio buffer + calibrated word timings
      const preparedLines: DramaDialogueLine[] = [];
      const lineWavPaths: Array<{ path: string; delayMs: number }> = [];

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const voiceProfile =
          catalog.voices.find((v) => v.id === (line.voiceId || "").toLowerCase()) ||
          catalog.voices[0];

        let audioBase64 = line.audioBase64 || "";
        let mimeType = line.audioMimeType || "audio/mpeg";
        let words = line.words || [];
        let durationSec = line.audioDurationSec || Math.max(0.5, line.endSec - line.startSec);

        if (!audioBase64 && line.khmerText.trim()) {
          const synth = await synthesizeDramaLineWithWordTimings({
            text: line.khmerText,
            voiceProfile,
            speed,
            startSec: line.startSec,
          });
          audioBase64 = synth.audioBase64;
          mimeType = synth.mimeType;
          durationSec = synth.durationSeconds;
          words = synth.words;
        }

        if (audioBase64) {
          const ext = mimeType.includes("wav") ? "wav" : "mp3";
          const rawLinePath = path.join(workDir, `raw_line_${i}.${ext}`);
          const normWavPath = path.join(workDir, `norm_line_${i}.wav`);
          fs.writeFileSync(rawLinePath, Buffer.from(audioBase64, "base64"));
          await execFileAsync(
            "ffmpeg",
            ["-y", "-i", rawLinePath, "-acodec", "pcm_s16le", "-ar", "44100", "-ac", "2", normWavPath],
            { timeout: 20000 }
          );
          lineWavPaths.push({
            path: normWavPath,
            delayMs: Math.max(0, Math.round(line.startSec * 1000)),
          });
        }

        const effectiveEnd = Math.max(line.endSec, line.startSec + durationSec);
        preparedLines.push({
          ...line,
          endSec: Number(effectiveEnd.toFixed(2)),
          words,
        });
      }

      const maxLineEnd = preparedLines.reduce((m, l) => Math.max(m, l.endSec), 0);
      const exportDuration = Math.max(sourceMeta.durationSeconds, maxLineEnd + 0.5);
      const targetCanvas = resolveTargetVideoCanvas(
        sourceMeta.width,
        sourceMeta.height,
        canvasMode
      );

      // Build ASS popping subtitle & SRT files sized to the target video canvas
      const assContent = buildAssPopSubtitles(
        preparedLines,
        subtitleSettings,
        targetCanvas.width,
        targetCanvas.height
      );
      const srtContent = buildSrtSubtitles(preparedLines);

      const exportId = crypto.randomBytes(12).toString("hex");
      const outMp4Path = path.join(DRAMA_EXPORTS_DIR, `${exportId}.mp4`);
      const outAssPath = path.join(DRAMA_EXPORTS_DIR, `${exportId}.ass`);
      const outSrtPath = path.join(DRAMA_EXPORTS_DIR, `${exportId}.srt`);
      const outMp3Path = path.join(DRAMA_EXPORTS_DIR, `${exportId}.mp3`);

      fs.writeFileSync(outAssPath, assContent, "utf8");
      fs.writeFileSync(outSrtPath, srtContent, "utf8");

      // Prepare background audio bed: either clean BGM-only (vocals removed) or original audio
      const mixedWavPath = path.join(workDir, "mixed_dub.wav");
      const ffmpegInputs: string[] = [];
      const filterParts: string[] = [];
      let inputCount = 0;

      if (sourceMeta.hasAudio && originalAudioVolume > 0.01) {
        if (vocalRemovalMode !== "off") {
          const cleanBgm = await buildCleanBgmTrack({
            sourceVideoPath,
            sourceKey,
            mode: vocalRemovalMode,
            lines: preparedLines.map((l) => ({ startSec: l.startSec, endSec: l.endSec })),
          });
          ffmpegInputs.push("-i", cleanBgm.wavPath);
          filterParts.push(
            `[0:a]aresample=44100,aformat=channel_layouts=stereo,volume=${originalAudioVolume.toFixed(2)}[orig]`
          );
          inputCount++;
        } else {
          ffmpegInputs.push("-i", sourceVideoPath);
          filterParts.push(
            `[0:a]aresample=44100,aformat=channel_layouts=stereo,volume=${originalAudioVolume.toFixed(2)}[orig]`
          );
          inputCount++;
        }
      } else {
        ffmpegInputs.push(
          "-f",
          "lavfi",
          "-t",
          exportDuration.toFixed(2),
          "-i",
          "anullsrc=channel_layout=stereo:sample_rate=44100"
        );
        filterParts.push(`[0:a]volume=0[orig]`);
        inputCount++;
      }

      const mixLabels = ["[orig]"];
      for (let i = 0; i < lineWavPaths.length; i++) {
        const idx = inputCount + i;
        ffmpegInputs.push("-i", lineWavPaths[i].path);
        const delay = lineWavPaths[i].delayMs;
        filterParts.push(`[${idx}:a]adelay=${delay}|${delay}[d${i}]`);
        mixLabels.push(`[d${i}]`);
      }

      filterParts.push(
        `${mixLabels.join("")}amix=inputs=${mixLabels.length}:duration=first:dropout_transition=0:normalize=0,alimiter=limit=0.95[aout]`
      );

      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          ...ffmpegInputs,
          "-filter_complex",
          filterParts.join(";"),
          "-map",
          "[aout]",
          "-c:a",
          "pcm_s16le",
          "-ar",
          "44100",
          "-ac",
          "2",
          mixedWavPath,
        ],
        { timeout: 90000 }
      );

      // Export standalone MP3 of dubbed audio
      await execFileAsync(
        "ffmpeg",
        ["-y", "-i", mixedWavPath, "-c:a", "libmp3lame", "-b:a", "192k", outMp3Path],
        { timeout: 45000 }
      );

      // Burn ASS popping Khmer subtitles + dubbed audio onto source video (auto original or custom canvas)
      const escapedAssPath = outAssPath
        .replace(/\\/g, "/")
        .replace(/:/g, "\\:")
        .replace(/'/g, "\\'");

      const videoFilter =
        canvasMode === "auto" ||
        (targetCanvas.width === sourceMeta.width &&
          targetCanvas.height === sourceMeta.height)
          ? `scale=${targetCanvas.width}:${targetCanvas.height},setsar=1,ass='${escapedAssPath}'`
          : `scale=${targetCanvas.width}:${targetCanvas.height}:force_original_aspect_ratio=decrease,pad=${targetCanvas.width}:${targetCanvas.height}:(ow-iw)/2:(oh-ih)/2:black,setsar=1,ass='${escapedAssPath}'`;

      await execFileAsync(
        "ffmpeg",
        [
          "-y",
          "-i",
          sourceVideoPath,
          "-i",
          mixedWavPath,
          "-map",
          "0:v:0",
          "-map",
          "1:a:0",
          "-vf",
          videoFilter,
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "22",
          "-pix_fmt",
          "yuv420p",
          "-c:a",
          "aac",
          "-b:a",
          "192k",
          "-movflags",
          "+faststart",
          "-shortest",
          outMp4Path,
        ],
        { timeout: 180000 }
      );

      const fileSizeBytes = fs.statSync(outMp4Path).size;
      const outMeta = await probeMediaFile(outMp4Path);

      res.json({
        exportId,
        fileSizeBytes,
        durationSeconds: outMeta.durationSeconds,
        width: outMeta.width,
        height: outMeta.height,
        downloadMp4Url: `/api/drama/download/${exportId}?format=mp4`,
        downloadAssUrl: `/api/drama/download/${exportId}?format=ass`,
        downloadSrtUrl: `/api/drama/download/${exportId}?format=srt`,
        downloadAudioUrl: `/api/drama/download/${exportId}?format=mp3`,
      });
    } catch (err: unknown) {
      console.warn("[Drama Video Export Error]", err);
      res.status(502).json({
        error: "មិនអាចបង្កើតឯកសារវីដេអូ MP4 បញ្ចូលសំឡេងខ្មែរបានទេ។ សូមព្យាយាមម្តងទៀត។",
      });
    } finally {
      try {
        fs.rmSync(workDir, { recursive: true, force: true });
      } catch {
        // Ignore cleanup errors
      }
    }
  });

  // Download exported MP4, ASS, SRT, or MP3 dubbed drama file
  app.get("/api/drama/download/:exportId", (req, res) => {
    const exportId = req.params.exportId;
    if (!/^[a-f0-9]{16,40}$/.test(exportId)) {
      res.status(400).json({ error: "Invalid export id" });
      return;
    }

    const fmt =
      req.query.format === "ass"
        ? "ass"
        : req.query.format === "srt"
          ? "srt"
          : req.query.format === "mp3"
            ? "mp3"
            : "mp4";

    const filePath = path.join(DRAMA_EXPORTS_DIR, `${exportId}.${fmt}`);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: "រកមិនឃើញឯកសារនាំចេញទេ។" });
      return;
    }

    const mimeMap: Record<string, string> = {
      mp4: "video/mp4",
      ass: "text/plain; charset=utf-8",
      srt: "text/plain; charset=utf-8",
      mp3: "audio/mpeg",
    };

    const rawTitle =
      typeof req.query.name === "string"
        ? req.query.name
            .replace(/[\r\n"\\/:*?<>|]+/g, " ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 80)
        : "";
    const baseName = rawTitle || "khmer-dubbed-drama";
    const asciiBase =
      baseName.replace(/[^\x20-\x7E]/g, "").replace(/\s+/g, "-").replace(/^-+|-+$/g, "") ||
      "khmer-dubbed-drama";

    res.setHeader("Content-Type", mimeMap[fmt]);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${asciiBase}.${fmt}"; filename*=UTF-8''${encodeURIComponent(`${baseName}.${fmt}`)}`
    );
    res.sendFile(filePath);
  });

  // Pre-warm voice catalog on startup
  void syncVoicesFromKiriTts(false);

  const httpServer = http.createServer(app);
  httpServer.requestTimeout = 0;
  httpServer.timeout = 0;
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        allowedHosts: true,
        ws: {
          server: httpServer,
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*path}", (_req, res) => {
      const indexHtml = path.join(distDir, "index.html");
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send("Build output not found. Run npm run build first.");
      }
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Reaksmey Khmer Reader (VoxCPM2) listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
