import { RotateCcw } from 'lucide-react';
import type { RefObject } from 'react';
import type { Mp4ExportResult } from '../engine/mp4Exporter';
import type {
  AudioTrimRange,
  BackdropSettings,
  CleanAudioFormat,
  ClientHardwareInfo,
  ExportProgress,
  ExportSettings,
  InspectorTab,
  LyricLine,
  LyricsSettings,
  PersonalAudioItem,
  PersonalPhotoItem,
  SongMetadata,
  SpectrumSettings,
  TextOverlaySettings,
  UploadedAudio,
} from '../types/visualizer';
import { EffectsPanel } from './inspector/EffectsPanel';
import { ExportPanel } from './inspector/ExportPanel';
import { LyricsPanel } from './inspector/LyricsPanel';
import { MediaPanel } from './inspector/MediaPanel';
import { SpectrumPanel } from './inspector/SpectrumPanel';

interface ControlSidebarProps {
  activeTab: InspectorTab;
  onSelectTab: (tab: InspectorTab) => void;
  audio: UploadedAudio | null;
  trimRange: AudioTrimRange;
  currentTime: number;
  isCuttingAudio: boolean;
  exportingCleanFormat: CleanAudioFormat | null;
  personalPhotos: PersonalPhotoItem[];
  personalAudios: PersonalAudioItem[];
  clientHardware: ClientHardwareInfo | null;
  spectrum: SpectrumSettings;
  backdrop: BackdropSettings;
  textOverlay: TextOverlaySettings;
  songMetadata: SongMetadata;
  lyrics: LyricsSettings;
  parsedLyrics: LyricLine[];
  exportSettings: ExportSettings;
  exportProgress: ExportProgress;
  exportResult: Mp4ExportResult | null;
  exportPreviewUrl: string | null;
  exportError: string | null;
  bassMeterBarRef: RefObject<HTMLDivElement | null>;
  onPickPhotos: () => void;
  onTogglePhotoSelected: (id: string) => void;
  onMovePhoto: (id: string, direction: -1 | 1) => void;
  onJumpToPhoto: (id: string) => void;
  onDeletePersonalPhoto: (id: string) => void;
  onClearAllPhotos: () => void;
  onPickAudio: () => void;
  onSelectPersonalAudio: (item: PersonalAudioItem) => void;
  onDeletePersonalAudio: (id: string) => void;
  onSeek: (timeSec: number) => void;
  onUpdateTrimRange: (range: AudioTrimRange) => void;
  onApplyPermanentCut: () => void;
  onResetTrim: () => void;
  onUpdateSongMetadata: (patch: Partial<SongMetadata>) => void;
  onDownloadCleanAudio: (format: CleanAudioFormat) => void;
  onPickLyricsFile: () => void;
  onUpdateLyrics: (patch: Partial<LyricsSettings>) => void;
  onClearLyrics: () => void;
  onUpdateSpectrum: (patch: Partial<SpectrumSettings>) => void;
  onResetSpectrum: () => void;
  onUpdateBackdrop: (patch: Partial<BackdropSettings>) => void;
  onResetBackdrop: () => void;
  onUpdateTextOverlay: (patch: Partial<TextOverlaySettings>) => void;
  onExportStylePreset: () => void;
  onImportStylePreset: () => void;
  onUpdateExportSettings: (patch: Partial<ExportSettings>) => void;
  onStartExport: () => void;
  onCancelExport: () => void;
  onDownloadExport: () => void;
}

const PANEL_TITLES: Record<InspectorTab, string> = {
  media: 'Media, Cut Audio & Metadata',
  effects: 'Efek Bass & Transisi Foto',
  spectrum: 'Spektrum Audio',
  lyrics: 'Lirik Lagu (.txt / .sub)',
  export: 'Export Video MP4',
};

export function ControlSidebar(props: ControlSidebarProps) {
  const { activeTab, onSelectTab, spectrum, onResetBackdrop, onResetSpectrum } = props;
  const activePhotoCount = props.personalPhotos.filter((p) => p.selected).length;

  return (
    <aside className="w-full lg:w-[375px] xl:w-[395px] bg-[#111216] border-t lg:border-t-0 lg:border-l border-white/[0.08] flex flex-col shrink-0 min-h-0">
      {/* Mobile-only tab bar (hidden on desktop where TopBar holds the single menu) */}
      <div className="md:hidden p-2.5 border-b border-white/[0.08] shrink-0">
        <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-[#09090B] border border-white/[0.06]">
          {(
            [
              { id: 'media', label: 'Media' },
              { id: 'effects', label: 'Bass' },
              { id: 'spectrum', label: 'Spektrum' },
              { id: 'lyrics', label: 'Lirik' },
              { id: 'export', label: 'Export' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`py-2 px-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-[#1D2028] text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop single clean panel title */}
      <div className="hidden md:flex items-center justify-between px-5 h-10 border-b border-white/[0.08] shrink-0">
        <h2 className="font-display text-xs font-semibold text-zinc-100 tracking-wide">
          {PANEL_TITLES[activeTab]}
        </h2>
        {activeTab === 'effects' && (
          <button
            type="button"
            onClick={onResetBackdrop}
            className="text-xs text-zinc-400 hover:text-zinc-200 flex items-center gap-1 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
        {activeTab === 'spectrum' && spectrum.enabled && (
          <button
            type="button"
            onClick={onResetSpectrum}
            className="text-xs text-zinc-400 hover:text-zinc-200 flex items-center gap-1 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Scrollable Modular Inspector Body */}
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'media' && (
          <MediaPanel
            audio={props.audio}
            trimRange={props.trimRange}
            currentTime={props.currentTime}
            isCuttingAudio={props.isCuttingAudio}
            exportingCleanFormat={props.exportingCleanFormat}
            personalPhotos={props.personalPhotos}
            personalAudios={props.personalAudios}
            songMetadata={props.songMetadata}
            onPickPhotos={props.onPickPhotos}
            onTogglePhotoSelected={props.onTogglePhotoSelected}
            onMovePhoto={props.onMovePhoto}
            onJumpToPhoto={props.onJumpToPhoto}
            onDeletePersonalPhoto={props.onDeletePersonalPhoto}
            onClearAllPhotos={props.onClearAllPhotos}
            onPickAudio={props.onPickAudio}
            onSelectPersonalAudio={props.onSelectPersonalAudio}
            onDeletePersonalAudio={props.onDeletePersonalAudio}
            onSeek={props.onSeek}
            onUpdateTrimRange={props.onUpdateTrimRange}
            onApplyPermanentCut={props.onApplyPermanentCut}
            onResetTrim={props.onResetTrim}
            onUpdateSongMetadata={props.onUpdateSongMetadata}
            onDownloadCleanAudio={props.onDownloadCleanAudio}
          />
        )}

        {activeTab === 'effects' && (
          <EffectsPanel
            activePhotoCount={activePhotoCount}
            backdrop={props.backdrop}
            textOverlay={props.textOverlay}
            bassMeterBarRef={props.bassMeterBarRef}
            onUpdateBackdrop={props.onUpdateBackdrop}
            onUpdateTextOverlay={props.onUpdateTextOverlay}
            onExportStylePreset={props.onExportStylePreset}
            onImportStylePreset={props.onImportStylePreset}
          />
        )}

        {activeTab === 'spectrum' && (
          <SpectrumPanel
            spectrum={props.spectrum}
            onUpdateSpectrum={props.onUpdateSpectrum}
          />
        )}

        {activeTab === 'lyrics' && (
          <LyricsPanel
            lyrics={props.lyrics}
            parsedLyrics={props.parsedLyrics}
            currentTime={props.currentTime}
            hasAudio={Boolean(props.audio)}
            onPickLyricsFile={props.onPickLyricsFile}
            onUpdateLyrics={props.onUpdateLyrics}
            onClearLyrics={props.onClearLyrics}
            onSeek={props.onSeek}
          />
        )}

        {activeTab === 'export' && (
          <ExportPanel
            audio={props.audio}
            trimRange={props.trimRange}
            clientHardware={props.clientHardware}
            songMetadata={props.songMetadata}
            lyrics={props.lyrics}
            parsedLyrics={props.parsedLyrics}
            exportSettings={props.exportSettings}
            exportProgress={props.exportProgress}
            exportResult={props.exportResult}
            exportPreviewUrl={props.exportPreviewUrl}
            exportError={props.exportError}
            onSelectTab={props.onSelectTab}
            onUpdateExportSettings={props.onUpdateExportSettings}
            onStartExport={props.onStartExport}
            onCancelExport={props.onCancelExport}
            onDownloadExport={props.onDownloadExport}
          />
        )}
      </div>
    </aside>
  );
}
