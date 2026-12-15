export type SpectrumStyle =
  | 'bars'
  | 'mirror-bars'
  | 'circular'
  | 'orbital'
  | 'waveform'
  | 'equalizer';

export type InspectorTab = 'media' | 'effects' | 'spectrum' | 'lyrics' | 'export';

export type ExportResolution = '720p' | '1080p';
export type ExportFps = 30 | 60;
export type AspectRatio = '16:9' | '9:16' | '1:1';
export type EncoderMode = 'auto' | 'gpu' | 'cpu';
export type ExportQuality = 'standard' | 'studio';
export type CleanAudioFormat = 'wav' | 'mp3';

export type TransitionStyle = 'zoom-pop' | 'crossfade' | 'slide' | 'flash-cut' | 'blur-whip';

export type PhotoColorFilter = 'none' | 'cinematic' | 'warm' | 'cool' | 'mono' | 'vivid';

export interface AudioTrimRange {
  start: number; // seconds
  end: number; // seconds
}

export interface SongMetadata {
  title: string;
  artist: string;
  album: string;
  year: string;
  genre: string;
  comment: string;
  stripAiTags: boolean;
}

export interface LyricLine {
  id: string;
  startSec: number;
  endSec: number | null;
  text: string;
}

export interface LyricsSettings {
  enabled: boolean;
  fileName: string | null;
  rawText: string;
  position: 'top' | 'center' | 'bottom' | 'custom';
  positionX: number; // 5 to 95 (% of width)
  positionY: number; // 5 to 95 (% of height)
  fontSize: number; // 18 to 56 px (at 720p reference height)
  color: string;
  showBackdrop: boolean;
  timeOffset: number; // -5 to +5 seconds fine sync offset
}

export type GpuTier = 'dedicated' | 'integrated' | 'unknown';

export interface ClientHardwareInfo {
  gpuRenderer: string;
  gpuVendor: string;
  gpuTier: GpuTier;
  cpuThreads: number;
  deviceMemoryGb: number | null;
  platform: string;
  hasWebCodecs: boolean;
  supportsHardwareH264: boolean;
  supportsSoftwareH264: boolean;
  supportsAacEncoder: boolean;
  recommendedMode: EncoderMode;
}

export interface SpectrumSettings {
  enabled: boolean;
  style: SpectrumStyle;
  primaryColor: string;
  secondaryColor: string;
  size: number; // 0.3 to 1.5
  positionX: number; // 10 to 90 (% of width)
  positionY: number; // 10 to 90 (% of height)
  height: number; // 0.2 to 2.0
  sensitivity: number; // 0.4 to 3.0
  glow: number; // 0 to 40 (px)
  opacity: number; // 0.1 to 1.0
}

export interface BackdropSettings {
  brightness: number; // 20 to 180 (%)
  blur: number; // 0 to 30 (px)
  zoom: number; // 100 to 200 (%)
  vignette: number; // 0 to 80 (%)
  colorFilter: PhotoColorFilter;
  // Bass-reactive camera motion
  bassZoom: boolean;
  bassZoomStrength: number; // 0 to 40 (% extra zoom at peak bass)
  bassShake: number; // 0 to 100 (% intensity)
  bassFlash: number; // 0 to 60 (% extra brightness pulse on bass hits)
  // Bass-reactive ambient particles
  particles: boolean;
  particleDensity: number; // 15 to 100
  // Multi-photo bass-beat transition engine
  autoSwitchOnBass: boolean;
  transitionStyle: TransitionStyle;
  beatThreshold: number; // 0.2 to 0.9
  minBeatInterval: number; // 0.3 to 4.0 seconds
  transitionDuration: number; // 0.15 to 1.0 seconds
}

export interface TextOverlaySettings {
  enabled: boolean;
  title: string;
  subtitle: string;
  position: 'top' | 'center' | 'bottom';
}

export interface ExportSettings {
  resolution: ExportResolution;
  fps: ExportFps;
  aspectRatio: AspectRatio;
  encoderMode: EncoderMode;
  quality: ExportQuality;
  audioFadeIn: number; // 0 to 5 seconds
  audioFadeOut: number; // 0 to 5 seconds
}

export interface StylePresetFile {
  schema: 'pasv-style-preset-v1';
  exportedAt: string;
  spectrum: SpectrumSettings;
  backdrop: BackdropSettings;
  textOverlay: TextOverlaySettings;
  lyricsStyle: Pick<LyricsSettings, 'position' | 'fontSize' | 'color' | 'showBackdrop'> &
    Partial<Pick<LyricsSettings, 'positionX' | 'positionY'>>;
}

export interface ExportProgress {
  stage: 'idle' | 'analyzing' | 'rendering' | 'encoding' | 'muxing' | 'done' | 'error' | 'cancelled';
  percent: number; // 0 to 100
  currentFrame: number;
  totalFrames: number;
  etaSeconds: number | null;
  detail: string;
  engineLabel?: string;
}

export interface AudioFrameData {
  /** Normalized 0..1 logarithmic frequency bins (96 bands across 28Hz - 15.5kHz) */
  bands: Float32Array;
  /** Normalized -1..1 time-domain waveform samples (256 samples) */
  waveform: Float32Array;
  /** Normalized 0..1 sub-bass and bass punch energy (28Hz - 165Hz) */
  bass: number;
  /** Normalized 0..1 overall RMS loudness */
  energy: number;
}

export interface UploadedAudio {
  id: string;
  name: string;
  file: File;
  url: string;
  duration: number;
  sampleRate: number;
  channels: number;
  waveformPeaks: number[];
}

export interface PersonalPhotoItem {
  id: string;
  name: string;
  url: string;
  file: File;
  width: number;
  height: number;
  size: number;
  addedAt: number;
  selected: boolean;
}

export interface PersonalAudioItem {
  id: string;
  name: string;
  url: string;
  file: File;
  duration: number;
  sampleRate: number;
  channels: number;
  size: number;
  waveformPeaks: number[];
  addedAt: number;
}

export interface ColorPalette {
  id: string;
  name: string;
  primary: string;
  secondary: string;
}

export interface EffectPreset {
  id: string;
  name: string;
  patch: Partial<BackdropSettings>;
}

export const COLOR_PALETTES: ColorPalette[] = [
  { id: 'arctic', name: 'Arctic Sky', primary: '#38BDF8', secondary: '#E0F2FE' },
  { id: 'solar', name: 'Solar Amber', primary: '#F59E0B', secondary: '#FEF08A' },
  { id: 'crimson', name: 'Crimson Studio', primary: '#F43F5E', secondary: '#FDA4AF' },
  { id: 'emerald', name: 'Studio Mint', primary: '#10B981', secondary: '#A7F3D0' },
  { id: 'ivory', name: 'Pure Ivory', primary: '#F4F4F5', secondary: '#94A3B8' },
  { id: 'sunset', name: 'Warm Horizon', primary: '#FB7185', secondary: '#FBBF24' },
];

export const EFFECT_PRESETS: EffectPreset[] = [
  {
    id: 'beat-punch',
    name: 'Beat Punch',
    patch: {
      bassZoom: true,
      bassZoomStrength: 12,
      bassShake: 35,
      bassFlash: 22,
      transitionStyle: 'zoom-pop',
      beatThreshold: 0.48,
      minBeatInterval: 0.65,
      transitionDuration: 0.3,
      colorFilter: 'vivid',
    },
  },
  {
    id: 'cinematic',
    name: 'Sinematik',
    patch: {
      bassZoom: true,
      bassZoomStrength: 5,
      bassShake: 0,
      bassFlash: 8,
      transitionStyle: 'crossfade',
      beatThreshold: 0.56,
      minBeatInterval: 1.8,
      transitionDuration: 0.65,
      colorFilter: 'cinematic',
    },
  },
  {
    id: 'whip-club',
    name: 'Flash Cut',
    patch: {
      bassZoom: true,
      bassZoomStrength: 16,
      bassShake: 55,
      bassFlash: 38,
      transitionStyle: 'flash-cut',
      beatThreshold: 0.44,
      minBeatInterval: 0.45,
      transitionDuration: 0.25,
      colorFilter: 'none',
    },
  },
];

export const DEFAULT_SPECTRUM_SETTINGS: SpectrumSettings = {
  enabled: true,
  style: 'bars',
  primaryColor: '#38BDF8',
  secondaryColor: '#E0F2FE',
  size: 0.85,
  positionX: 50,
  positionY: 50,
  height: 0.85,
  sensitivity: 1.25,
  glow: 14,
  opacity: 0.92,
};

export const DEFAULT_BACKDROP_SETTINGS: BackdropSettings = {
  brightness: 92,
  blur: 0,
  zoom: 100,
  vignette: 26,
  colorFilter: 'none',
  bassZoom: true,
  bassZoomStrength: 1,
  bassShake: 10,
  bassFlash: 10,
  particles: false,
  particleDensity: 45,
  autoSwitchOnBass: true,
  transitionStyle: 'zoom-pop',
  beatThreshold: 0.5,
  minBeatInterval: 0.8,
  transitionDuration: 0.35,
};

export const DEFAULT_SONG_METADATA: SongMetadata = {
  title: '',
  artist: '',
  album: '',
  year: '',
  genre: '',
  comment: '',
  stripAiTags: true,
};

export const DEFAULT_LYRICS_SETTINGS: LyricsSettings = {
  enabled: true,
  fileName: null,
  rawText: '',
  position: 'bottom',
  positionX: 50,
  positionY: 86,
  fontSize: 30,
  color: '#F4F4F5',
  showBackdrop: true,
  timeOffset: 0,
};

export const DEFAULT_TEXT_OVERLAY: TextOverlaySettings = {
  enabled: false,
  title: '',
  subtitle: '',
  position: 'top',
};

export const DEFAULT_EXPORT_SETTINGS: ExportSettings = {
  resolution: '1080p',
  fps: 60,
  aspectRatio: '16:9',
  encoderMode: 'gpu',
  quality: 'studio',
  audioFadeIn: 0,
  audioFadeOut: 0,
};

export function getOutputDimensions(
  resolution: ExportResolution,
  aspectRatio: AspectRatio
): { width: number; height: number; label: string } {
  const base = resolution === '1080p' ? 1080 : 720;
  const wide = resolution === '1080p' ? 1920 : 1280;
  if (aspectRatio === '9:16') {
    return { width: base, height: wide, label: `${base} × ${wide}` };
  }
  if (aspectRatio === '1:1') {
    return { width: base, height: base, label: `${base} × ${base}` };
  }
  return { width: wide, height: base, label: `${wide} × ${base}` };
}

export function getPreviewCanvasDimensions(aspectRatio: AspectRatio): { width: number; height: number } {
  if (aspectRatio === '9:16') return { width: 720, height: 1280 };
  if (aspectRatio === '1:1') return { width: 960, height: 960 };
  return { width: 1280, height: 720 };
}
