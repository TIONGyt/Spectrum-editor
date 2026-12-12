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
  version: 2;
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

export function loadPersistedProject(): PersistedProjectState | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedProjectState>;
    if (!parsed || typeof parsed !== 'object') return null;

    return {
      version: 2,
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
      backdrop: { ...DEFAULT_BACKDROP_SETTINGS, ...(parsed.backdrop || {}) },
      textOverlay: { ...DEFAULT_TEXT_OVERLAY, ...(parsed.textOverlay || {}) },
      songMetadata: { ...DEFAULT_SONG_METADATA, ...(parsed.songMetadata || {}) },
      lyrics: { ...DEFAULT_LYRICS_SETTINGS, ...(parsed.lyrics || {}) },
      exportSettings: { ...DEFAULT_EXPORT_SETTINGS, ...(parsed.exportSettings || {}) },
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
      version: 2,
      savedAt: Date.now(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
