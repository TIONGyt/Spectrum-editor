import {
  DEFAULT_BACKDROP_SETTINGS,
  DEFAULT_EXPORT_SETTINGS,
  DEFAULT_LYRICS_SETTINGS,
  DEFAULT_SONG_METADATA,
  DEFAULT_SPECTRUM_SETTINGS,
  DEFAULT_TEXT_OVERLAY,
  type AudioTrimRange,
  type BackdropSettings,
  type ExportSettings,
  type InspectorTab,
  type LyricsSettings,
  type SongMetadata,
  type SpectrumSettings,
  type TextOverlaySettings,
} from '../types/visualizer';

const STORAGE_KEY = 'pasv-project-state-v2';

export interface PersistedProjectState {
  version: 4;
  activeTab: InspectorTab;
  activeAudioId: string | null;
  trimRange: AudioTrimRange;
  lastPlaybackTime: number;
  volume: number;
  isMuted: boolean;
  isLooping: boolean;
  spectrum: SpectrumSettings;
  backdrop: BackdropSettings;
  textOverlay: TextOverlaySettings;
  songMetadata: SongMetadata;
  lyrics: LyricsSettings;
  exportSettings: ExportSettings;
  savedAt: number;
}

const VALID_TABS = new Set<InspectorTab>(['media', 'effects', 'spectrum', 'lyrics', 'export']);

function defaultLyricYForPosition(pos: LyricsSettings['position'] | undefined): number {
  if (pos === 'top') return 14;
  if (pos === 'center') return 50;
  return 86;
}

export function loadPersistedProject(): PersistedProjectState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Omit<PersistedProjectState, 'version'>> & {
      version?: number;
    };
    if (!parsed || typeof parsed !== 'object') return null;

    const mergedBackdrop: BackdropSettings = {
      ...DEFAULT_BACKDROP_SETTINGS,
      ...(parsed.backdrop || {}),
    };

    // Upgrade untouched v2 bass defaults cleanly to the new defaults (1%, 10%, 10%, 50%)
    if (
      (!parsed.version || parsed.version < 3) &&
      parsed.backdrop &&
      parsed.backdrop.bassZoomStrength === 5 &&
      parsed.backdrop.bassShake === 25 &&
      parsed.backdrop.bassFlash === 18 &&
      parsed.backdrop.beatThreshold === 0.48
    ) {
      mergedBackdrop.bassZoomStrength = DEFAULT_BACKDROP_SETTINGS.bassZoomStrength;
      mergedBackdrop.bassShake = DEFAULT_BACKDROP_SETTINGS.bassShake;
      mergedBackdrop.bassFlash = DEFAULT_BACKDROP_SETTINGS.bassFlash;
      mergedBackdrop.beatThreshold = DEFAULT_BACKDROP_SETTINGS.beatThreshold;
    }

    const savedLyrics: Partial<LyricsSettings> = parsed.lyrics ?? {};
    const mergedLyrics: LyricsSettings = {
      ...DEFAULT_LYRICS_SETTINGS,
      ...savedLyrics,
      positionX:
        typeof savedLyrics.positionX === 'number' && Number.isFinite(savedLyrics.positionX)
          ? Math.max(5, Math.min(95, savedLyrics.positionX))
          : 50,
      positionY:
        typeof savedLyrics.positionY === 'number' && Number.isFinite(savedLyrics.positionY)
          ? Math.max(5, Math.min(95, savedLyrics.positionY))
          : defaultLyricYForPosition(savedLyrics.position),
    };

    const mergedExport: ExportSettings = {
      ...DEFAULT_EXPORT_SETTINGS,
      ...(parsed.exportSettings || {}),
    };
    // Upgrade legacy default 'auto' to 'gpu' so dedicated GPU is prioritized by default
    if ((!parsed.version || parsed.version < 4) && parsed.exportSettings?.encoderMode === 'auto') {
      mergedExport.encoderMode = 'gpu';
    }

    return {
      version: 4,
      activeTab: parsed.activeTab && VALID_TABS.has(parsed.activeTab) ? parsed.activeTab : 'media',
      activeAudioId: typeof parsed.activeAudioId === 'string' ? parsed.activeAudioId : null,
      trimRange:
        parsed.trimRange &&
        typeof parsed.trimRange.start === 'number' &&
        typeof parsed.trimRange.end === 'number'
          ? { start: Math.max(0, parsed.trimRange.start), end: Math.max(0, parsed.trimRange.end) }
          : { start: 0, end: 0 },
      lastPlaybackTime:
        typeof parsed.lastPlaybackTime === 'number' && Number.isFinite(parsed.lastPlaybackTime)
          ? Math.max(0, parsed.lastPlaybackTime)
          : 0,
      volume:
        typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
          ? Math.max(0, Math.min(1, parsed.volume))
          : 0.85,
      isMuted: Boolean(parsed.isMuted),
      isLooping: typeof parsed.isLooping === 'boolean' ? parsed.isLooping : true,
      spectrum: { ...DEFAULT_SPECTRUM_SETTINGS, ...(parsed.spectrum || {}) },
      backdrop: mergedBackdrop,
      textOverlay: { ...DEFAULT_TEXT_OVERLAY, ...(parsed.textOverlay || {}) },
      songMetadata: { ...DEFAULT_SONG_METADATA, ...(parsed.songMetadata || {}) },
      lyrics: mergedLyrics,
      exportSettings: mergedExport,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function savePersistedProject(state: Omit<PersistedProjectState, 'version' | 'savedAt'>): void {
  try {
    const payload: PersistedProjectState = {
      ...state,
      version: 4,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
