import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  FileText,
  Film,
  ImagePlus,
  Music,
  RotateCcw,
  Scissors,
  ShieldCheck,
  Square,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { RefObject } from 'react';
import type { Mp4ExportResult } from '../engine/mp4Exporter';
import {
  COLOR_PALETTES,
  EFFECT_PRESETS,
  getOutputDimensions,
  type AspectRatio,
  type AudioTrimRange,
  type BackdropSettings,
  type ClientHardwareInfo,
  type EncoderMode,
  type ExportFps,
  type ExportProgress,
  type ExportResolution,
  type ExportSettings,
  type InspectorTab,
  type LyricLine,
  type LyricsSettings,
  type PersonalAudioItem,
  type PersonalPhotoItem,
  type PhotoColorFilter,
  type SongMetadata,
  type SpectrumSettings,
  type SpectrumStyle,
  type TextOverlaySettings,
  type TransitionStyle,
  type UploadedAudio,
} from '../types/visualizer';
import { AudioTrimTimeline } from './AudioTrimTimeline';
import { SliderControl } from './SliderControl';
import { formatTimecode } from './TransportBar';

interface ControlSidebarProps {
  activeTab: InspectorTab;
  onSelectTab: (tab: InspectorTab) => void;
  audio: UploadedAudio | null;
  trimRange: AudioTrimRange;
  currentTime: number;
  isCuttingAudio: boolean;
  isExportingCleanWav: boolean;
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
  onDownloadCleanAudio: () => void;
  onPickLyricsFile: () => void;
  onUpdateLyrics: (patch: Partial<LyricsSettings>) => void;
  onClearLyrics: () => void;
  onUpdateSpectrum: (patch: Partial<SpectrumSettings>) => void;
  onResetSpectrum: () => void;
  onUpdateBackdrop: (patch: Partial<BackdropSettings>) => void;
  onResetBackdrop: () => void;
  onUpdateTextOverlay: (patch: Partial<TextOverlaySettings>) => void;
  onUpdateExportSettings: (patch: Partial<ExportSettings>) => void;
  onStartExport: () => void;
  onCancelExport: () => void;
  onDownloadExport: () => void;
}

const STYLE_OPTIONS: { id: SpectrumStyle; label: string }[] = [
  { id: 'bars', label: 'Bars' },
  { id: 'circular', label: 'Circular' },
  { id: 'waveform', label: 'Waveform' },
  { id: 'equalizer', label: 'Equalizer' },
];

const TRANSITION_OPTIONS: { id: TransitionStyle; label: string }[] = [
  { id: 'zoom-pop', label: 'Zoom Pop' },
  { id: 'crossfade', label: 'Crossfade' },
  { id: 'slide', label: 'Slide' },
  { id: 'flash-cut', label: 'Flash Cut' },
  { id: 'blur-whip', label: 'Blur Whip' },
];

const COLOR_FILTERS: { id: PhotoColorFilter; label: string }[] = [
  { id: 'none', label: 'Normal' },
  { id: 'cinematic', label: 'Sinematik' },
  { id: 'vivid', label: 'Vivid' },
  { id: 'warm', label: 'Hangat' },
  { id: 'cool', label: 'Dingin' },
  { id: 'mono', label: 'Monokrom' },
];

const ASPECT_RATIOS: { id: AspectRatio; label: string; sub: string }[] = [
  { id: '16:9', label: '16:9', sub: 'Landscape' },
  { id: '9:16', label: '9:16', sub: 'Reels / TikTok' },
  { id: '1:1', label: '1:1', sub: 'Square' },
];

const PANEL_TITLES: Record<InspectorTab, string> = {
  media: 'Media, Cut Audio & Metadata',
  effects: 'Efek Bass & Transisi Foto',
  spectrum: 'Spektrum Audio',
  lyrics: 'Lirik Lagu (.txt / .sub)',
  export: 'Export Video MP4',
};

function StyleGlyph({ style, active }: { style: SpectrumStyle; active: boolean }) {
  const stroke = active ? '#38BDF8' : '#A1A1AA';
  switch (style) {
    case 'bars':
      return (
        <svg viewBox="0 0 36 22" className="w-9 h-5.5" fill="none" aria-hidden="true">
          <rect x="2" y="12" width="3.5" height="8" rx="1.5" fill={stroke} />
          <rect x="8.5" y="7" width="3.5" height="13" rx="1.5" fill={stroke} />
          <rect x="15" y="3" width="3.5" height="17" rx="1.5" fill={stroke} />
          <rect x="21.5" y="8" width="3.5" height="12" rx="1.5" fill={stroke} />
          <rect x="28" y="13" width="3.5" height="7" rx="1.5" fill={stroke} />
        </svg>
      );
    case 'circular':
      return (
        <svg viewBox="0 0 36 22" className="w-9 h-5.5" fill="none" aria-hidden="true">
          <circle cx="18" cy="11" r="5" stroke={stroke} strokeWidth="1.5" />
          <path
            d="M18 2V4.5M18 17.5V20M9 11H11.5M24.5 11H27M11.6 4.6L13.4 6.4M22.6 15.6L24.4 17.4M24.4 4.6L22.6 6.4M13.4 15.6L11.6 17.4"
            stroke={stroke}
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'waveform':
      return (
        <svg viewBox="0 0 36 22" className="w-9 h-5.5" fill="none" aria-hidden="true">
          <path
            d="M2 11C5 11 6.5 4 9.5 4C12.5 4 13.5 18 16.5 18C19.5 18 21 5.5 24 5.5C27 5.5 28.5 15 31.5 15C33 15 34 11 35 11"
            stroke={stroke}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'equalizer':
      return (
        <svg viewBox="0 0 36 22" className="w-9 h-5.5" fill="none" aria-hidden="true">
          {[3, 10.5, 18, 25.5].map((x, col) => {
            const counts = [3, 5, 4, 2];
            return Array.from({ length: counts[col] }).map((_, row) => (
              <rect
                key={`${col}-${row}`}
                x={x}
                y={17 - row * 3.5}
                width="5.5"
                height="2.2"
                rx="0.8"
                fill={stroke}
              />
            ));
          })}
        </svg>
      );
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatEta(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return '--';
  if (seconds < 60) return `${Math.ceil(seconds)}d lagi`;
  const m = Math.floor(seconds / 60);
  const s = Math.ceil(seconds % 60);
  return `${m}m ${s}d lagi`;
}

export function ControlSidebar({
  activeTab,
  onSelectTab,
  audio,
  trimRange,
  currentTime,
  isCuttingAudio,
  isExportingCleanWav,
  personalPhotos,
  personalAudios,
  clientHardware,
  spectrum,
  backdrop,
  textOverlay,
  songMetadata,
  lyrics,
  parsedLyrics,
  exportSettings,
  exportProgress,
  exportResult,
  exportPreviewUrl,
  exportError,
  bassMeterBarRef,
  onPickPhotos,
  onTogglePhotoSelected,
  onMovePhoto,
  onJumpToPhoto,
  onDeletePersonalPhoto,
  onClearAllPhotos,
  onPickAudio,
  onSelectPersonalAudio,
  onDeletePersonalAudio,
  onSeek,
  onUpdateTrimRange,
  onApplyPermanentCut,
  onResetTrim,
  onUpdateSongMetadata,
  onDownloadCleanAudio,
  onPickLyricsFile,
  onUpdateLyrics,
  onClearLyrics,
  onUpdateSpectrum,
  onResetSpectrum,
  onUpdateBackdrop,
  onResetBackdrop,
  onUpdateTextOverlay,
  onUpdateExportSettings,
  onStartExport,
  onCancelExport,
  onDownloadExport,
}: ControlSidebarProps) {
  const isExporting =
    exportProgress.stage === 'analyzing' ||
    exportProgress.stage === 'rendering' ||
    exportProgress.stage === 'encoding' ||
    exportProgress.stage === 'muxing';

  const activePhotoCount = personalPhotos.filter((p) => p.selected).length;
  const outDims = getOutputDimensions(exportSettings.resolution, exportSettings.aspectRatio);
  const activeDuration = audio ? Math.max(0.1, trimRange.end - trimRange.start) : 0;
  const estimatedFrames = audio ? Math.max(1, Math.ceil(activeDuration * exportSettings.fps)) : 0;
  const isTrimmed = Boolean(
    audio && (trimRange.start > 0.05 || trimRange.end < audio.duration - 0.05)
  );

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
      <div className="hidden md:flex items-center justify-between px-5 py-3.5 border-b border-white/[0.08] shrink-0">
        <h2 className="font-display text-sm font-semibold text-zinc-100">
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

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-5 space-y-6">
        {activeTab === 'media' && (
          <>
            {/* Multi-Photo Personal Import & Playlist */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xs font-semibold text-zinc-200">
                  Foto Pribadi
                </h3>
                <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                  {activePhotoCount} / {personalPhotos.length} aktif
                </span>
              </div>

              <button
                type="button"
                onClick={onPickPhotos}
                className="w-full py-3 px-4 rounded-lg border border-dashed border-sky-400/45 hover:border-sky-400 bg-sky-400/[0.06] hover:bg-sky-400/[0.11] text-zinc-100 flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <ImagePlus className="w-4 h-4 text-sky-400" />
                <span>Tambah Foto (Bisa Pilih Banyak)</span>
              </button>

              {personalPhotos.length === 0 ? (
                <p className="text-xs text-zinc-500 leading-relaxed">
                  Belum ada foto. Tambahkan satu atau banyak foto (JPG, PNG, WEBP) dari komputer Anda.
                </p>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
                    <span>Centang foto untuk ikut transisi bass</span>
                    <button
                      type="button"
                      onClick={onClearAllPhotos}
                      className="text-zinc-500 hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      Hapus semua
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-0.5">
                    {personalPhotos.map((item, idx) => (
                      <div
                        key={item.id}
                        className={`flex items-center gap-2.5 p-2 rounded-md border bg-[#0B0C0F] transition-colors ${
                          item.selected
                            ? 'border-white/[0.12]'
                            : 'border-white/[0.05] opacity-55'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onTogglePhotoSelected(item.id)}
                          aria-label={
                            item.selected ? `Nonaktifkan ${item.name}` : `Aktifkan ${item.name}`
                          }
                          className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            item.selected
                              ? 'bg-sky-400 border-sky-400 text-zinc-950'
                              : 'border-white/20 bg-transparent text-transparent hover:border-white/40'
                          }`}
                        >
                          <Check className="w-3 h-3 stroke-[3]" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onJumpToPhoto(item.id)}
                          className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer focus-visible:outline-none"
                        >
                          <img
                            src={item.url}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="w-12 h-8 rounded object-cover bg-zinc-900 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-medium text-zinc-200 truncate">
                              {item.name}
                            </p>
                            <p className="font-mono text-[10px] text-zinc-500 tabular-nums">
                              #{idx + 1} · {item.width}×{item.height}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onMovePhoto(item.id, -1)}
                            aria-label="Pindah ke atas"
                            className="w-6 h-6 rounded text-zinc-500 hover:text-zinc-200 disabled:opacity-25 flex items-center justify-center cursor-pointer disabled:cursor-default"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === personalPhotos.length - 1}
                            onClick={() => onMovePhoto(item.id, 1)}
                            aria-label="Pindah ke bawah"
                            className="w-6 h-6 rounded text-zinc-500 hover:text-zinc-200 disabled:opacity-25 flex items-center justify-center cursor-pointer disabled:cursor-default"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeletePersonalPhoto(item.id)}
                            aria-label={`Hapus ${item.name}`}
                            className="w-6 h-6 rounded text-zinc-500 hover:text-rose-400 flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>

            <hr className="border-white/[0.07]" />

            {/* Personal Audio Section */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xs font-semibold text-zinc-200">
                  Audio / Musik Pribadi
                </h3>
                <span className="text-[11px] text-zinc-500">MP3 · WAV · M4A · OGG</span>
              </div>

              <button
                type="button"
                onClick={onPickAudio}
                className="w-full py-3 px-4 rounded-lg border border-dashed border-white/20 hover:border-sky-400/70 bg-[#0B0C0F] hover:bg-white/[0.03] text-zinc-100 flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <Music className="w-4 h-4 text-sky-400" />
                <span>{audio ? 'Tambah / Ganti Audio Pribadi' : 'Pilih Audio dari Komputer'}</span>
              </button>

              {personalAudios.length > 0 && (
                <div className="space-y-1.5">
                  {personalAudios.map((item) => {
                    const selected = audio?.id === item.id;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-md border bg-[#0B0C0F] transition-colors ${
                          selected
                            ? 'border-sky-400/60 bg-sky-400/[0.06]'
                            : 'border-white/[0.07] hover:border-white/20'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectPersonalAudio(item)}
                          className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left cursor-pointer"
                        >
                          <span className="text-xs text-zinc-200 truncate">{item.name}</span>
                          <span className="font-mono text-[11px] text-zinc-400 tabular-nums shrink-0">
                            {formatTimecode(item.duration)}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePersonalAudio(item.id)}
                          aria-label={`Hapus ${item.name}`}
                          className="w-6 h-6 rounded text-zinc-500 hover:text-rose-400 flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Unified 1-Timeline Cut Audio (Left = Cut Awal, Right = Cut Akhir) */}
            {audio && (
              <>
                <hr className="border-white/[0.07]" />

                <section className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Scissors className="w-3.5 h-3.5 text-amber-400" />
                      <h3 className="font-display text-xs font-semibold text-zinc-200">
                        Potong Audio (1 Timeline)
                      </h3>
                    </div>
                    <span className="text-[11px] text-zinc-500">Geser ujung kiri & kanan</span>
                  </div>

                  <AudioTrimTimeline
                    duration={audio.duration}
                    currentTime={currentTime}
                    trimRange={trimRange}
                    peaks={audio.waveformPeaks}
                    onChange={onUpdateTrimRange}
                    onSeek={onSeek}
                  />

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const nextStart = Math.max(0, Math.min(currentTime, trimRange.end - 0.5));
                        onUpdateTrimRange({ start: nextStart, end: trimRange.end });
                      }}
                      className="py-1.5 px-2.5 rounded-md bg-[#0B0C0F] hover:bg-white/[0.05] border border-white/[0.09] text-[11px] font-medium text-zinc-300 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Set Awal ({formatTimecode(currentTime)})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextEnd = Math.min(
                          audio.duration,
                          Math.max(currentTime, trimRange.start + 0.5)
                        );
                        onUpdateTrimRange({ start: trimRange.start, end: nextEnd });
                      }}
                      className="py-1.5 px-2.5 rounded-md bg-[#0B0C0F] hover:bg-white/[0.05] border border-white/[0.09] text-[11px] font-medium text-zinc-300 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Set Akhir ({formatTimecode(currentTime)})
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={!isTrimmed || isCuttingAudio}
                      onClick={onApplyPermanentCut}
                      className="flex-1 py-2 px-3 rounded-md bg-amber-400 hover:bg-amber-300 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      <Scissors className="w-3.5 h-3.5" />
                      <span>{isCuttingAudio ? 'Memotong...' : 'Potong Permanen'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={!isTrimmed}
                      onClick={onResetTrim}
                      className="py-2 px-3 rounded-md border border-white/[0.09] hover:border-white/25 disabled:opacity-40 text-xs font-medium text-zinc-300 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                    >
                      Reset
                    </button>
                  </div>
                </section>
              </>
            )}

            <hr className="border-white/[0.07]" />

            {/* Song Metadata Editor (Strips AI-Generated Source Tags on Export) */}
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <h3 className="font-display text-xs font-semibold text-zinc-200">
                    Metadata Lagu (Hapus Cap AI)
                  </h3>
                </div>
              </div>

              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Otomatis tertanam ke hasil <span className="text-zinc-200 font-medium">export video MP4</span> (tag iTunes &amp; XMP) maupun unduhan audio WAV. Metadata asli / cap AI generate dihapus bersih.
              </p>

              <div className="space-y-2">
                <input
                  type="text"
                  value={songMetadata.title}
                  onChange={(e) => onUpdateSongMetadata({ title: e.target.value })}
                  placeholder="Judul Lagu"
                  className="w-full px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.1] focus:border-sky-400 focus:outline-none text-xs text-zinc-100 placeholder:text-zinc-500"
                />
                <input
                  type="text"
                  value={songMetadata.artist}
                  onChange={(e) => onUpdateSongMetadata({ artist: e.target.value })}
                  placeholder="Artis / Pencipta"
                  className="w-full px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.1] focus:border-sky-400 focus:outline-none text-xs text-zinc-100 placeholder:text-zinc-500"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={songMetadata.album}
                    onChange={(e) => onUpdateSongMetadata({ album: e.target.value })}
                    placeholder="Album"
                    className="w-full px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.1] focus:border-sky-400 focus:outline-none text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                  <input
                    type="text"
                    value={songMetadata.year}
                    onChange={(e) => onUpdateSongMetadata({ year: e.target.value })}
                    placeholder="Tahun (mis. 2026)"
                    className="w-full px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.1] focus:border-sky-400 focus:outline-none text-xs text-zinc-100 placeholder:text-zinc-500 font-mono"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={songMetadata.genre}
                    onChange={(e) => onUpdateSongMetadata({ genre: e.target.value })}
                    placeholder="Genre (mis. Pop)"
                    className="w-full px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.1] focus:border-sky-400 focus:outline-none text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                  <input
                    type="text"
                    value={songMetadata.comment}
                    onChange={(e) => onUpdateSongMetadata({ comment: e.target.value })}
                    placeholder="Catatan / Hak Cipta"
                    className="w-full px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.1] focus:border-sky-400 focus:outline-none text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                </div>
              </div>

              {audio && (
                <button
                  type="button"
                  disabled={isExportingCleanWav}
                  onClick={onDownloadCleanAudio}
                  className="w-full py-2 px-3 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {isExportingCleanWav
                      ? 'Menyiapkan Audio Bersih...'
                      : 'Unduh Audio Bersih Tanpa Cap AI (WAV)'}
                  </span>
                </button>
              )}
            </section>
          </>
        )}

        {activeTab === 'effects' && (
          <>
            {/* Quick Pro Presets */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xs font-semibold text-zinc-200">
                  Preset Efek Cepat
                </h3>
                <button
                  type="button"
                  onClick={onResetBackdrop}
                  className="md:hidden text-xs text-zinc-400 hover:text-zinc-200 flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {EFFECT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onUpdateBackdrop(preset.patch)}
                    className="py-2 px-2 rounded-md bg-[#0B0C0F] hover:bg-white/[0.05] border border-white/[0.08] hover:border-sky-400/50 text-xs font-medium text-zinc-200 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {preset.name}
                  </button>
                ))}
              </div>
            </section>

            <hr className="border-white/[0.07]" />

            {/* Bass Zoom & Camera Motion */}
            <section className="space-y-4">
              <h3 className="font-display text-xs font-semibold text-zinc-200">
                Zoom & Gerak Mengikuti Bass
              </h3>

              <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                <div>
                  <span className="text-xs font-medium text-zinc-200 block">
                    Zoom Mengikuti Kekuatan Bass
                  </span>
                  <span className="text-[11px] text-zinc-500 block mt-0.5">
                    Foto membesar otomatis sekuat dentuman bass
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={backdrop.bassZoom}
                  onChange={(e) => onUpdateBackdrop({ bassZoom: e.target.checked })}
                  className="w-4 h-4 accent-sky-400 rounded cursor-pointer"
                />
              </label>

              {backdrop.bassZoom && (
                <SliderControl
                  id="bass-zoom-strength"
                  label="Kekuatan Bass Zoom"
                  min={1}
                  max={40}
                  step={1}
                  value={backdrop.bassZoomStrength}
                  displayValue={`+${Math.round(backdrop.bassZoomStrength)}%`}
                  onChange={(bassZoomStrength) => onUpdateBackdrop({ bassZoomStrength })}
                />
              )}

              <SliderControl
                id="bass-shake"
                label="Guncangan Bass (Shake)"
                min={0}
                max={100}
                step={2}
                value={backdrop.bassShake}
                displayValue={`${Math.round(backdrop.bassShake)}%`}
                onChange={(bassShake) => onUpdateBackdrop({ bassShake })}
              />

              <SliderControl
                id="bass-flash"
                label="Kilatan Bass (Flash)"
                min={0}
                max={60}
                step={2}
                value={backdrop.bassFlash}
                displayValue={`${Math.round(backdrop.bassFlash)}%`}
                onChange={(bassFlash) => onUpdateBackdrop({ bassFlash })}
              />
            </section>

            <hr className="border-white/[0.07]" />

            {/* Multi-Photo Bass Beat Transition Controls */}
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-xs font-semibold text-zinc-200">
                  Transisi Ganti Foto Saat Bass
                </h3>
                <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                  {activePhotoCount} foto
                </span>
              </div>

              <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                <div>
                  <span className="text-xs font-medium text-zinc-200 block">
                    Ganti Foto Otomatis Saat Bass
                  </span>
                  <span className="text-[11px] text-zinc-500 block mt-0.5">
                    {activePhotoCount < 2
                      ? 'Tambahkan minimal 2 foto di menu Media'
                      : 'Berpindah ke foto berikutnya saat beat bass kuat'}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={backdrop.autoSwitchOnBass}
                  onChange={(e) => onUpdateBackdrop({ autoSwitchOnBass: e.target.checked })}
                  className="w-4 h-4 accent-sky-400 rounded cursor-pointer"
                />
              </label>

              {/* Live Real-Time Bass Meter vs Beat Threshold */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-zinc-400">Level Bass Real-Time</span>
                  <span className="font-mono text-zinc-400 tabular-nums">
                    Ambang {Math.round(backdrop.beatThreshold * 100)}%
                  </span>
                </div>
                <div className="relative h-2.5 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    ref={bassMeterBarRef}
                    className="h-full rounded-full transition-[background-color] duration-75"
                    style={{ width: '0%', backgroundColor: '#71717a' }}
                  />
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 w-[2px] bg-white"
                    style={{ left: `${Math.round(backdrop.beatThreshold * 100)}%` }}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-medium text-zinc-300 block">Gaya Transisi Foto</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {TRANSITION_OPTIONS.map((opt) => {
                    const active = backdrop.transitionStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onUpdateBackdrop({ transitionStyle: opt.id })}
                        className={`py-2 px-2 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-sky-400/12 border-sky-400/60 text-zinc-100'
                            : 'bg-[#0B0C0F] border-white/[0.07] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <SliderControl
                id="beat-threshold"
                label="Ambang Beat Bass"
                min={0.2}
                max={0.9}
                step={0.02}
                value={backdrop.beatThreshold}
                displayValue={`${Math.round(backdrop.beatThreshold * 100)}%`}
                onChange={(beatThreshold) => onUpdateBackdrop({ beatThreshold })}
              />

              <SliderControl
                id="beat-interval"
                label="Jeda Minimal Antar Foto"
                min={0.3}
                max={4.0}
                step={0.05}
                value={backdrop.minBeatInterval}
                displayValue={`${backdrop.minBeatInterval.toFixed(2)} dtk`}
                onChange={(minBeatInterval) => onUpdateBackdrop({ minBeatInterval })}
              />

              <SliderControl
                id="transition-dur"
                label="Durasi Transisi"
                min={0.15}
                max={1.0}
                step={0.05}
                value={backdrop.transitionDuration}
                displayValue={`${backdrop.transitionDuration.toFixed(2)} dtk`}
                onChange={(transitionDuration) => onUpdateBackdrop({ transitionDuration })}
              />
            </section>

            <hr className="border-white/[0.07]" />

            {/* Photo Color Grading & Base Adjustments */}
            <section className="space-y-4">
              <h3 className="font-display text-xs font-semibold text-zinc-200">
                Warna & Penyesuaian Foto
              </h3>

              <div className="grid grid-cols-3 gap-1.5">
                {COLOR_FILTERS.map((f) => {
                  const active = backdrop.colorFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onUpdateBackdrop({ colorFilter: f.id })}
                      className={`py-1.5 px-2 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-sky-400/12 border-sky-400/60 text-zinc-100'
                          : 'bg-[#0B0C0F] border-white/[0.07] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                      }`}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              <SliderControl
                id="bg-brightness"
                label="Kecerahan"
                min={20}
                max={180}
                step={1}
                value={backdrop.brightness}
                displayValue={`${Math.round(backdrop.brightness)}%`}
                onChange={(brightness) => onUpdateBackdrop({ brightness })}
              />

              <SliderControl
                id="bg-blur"
                label="Blur"
                min={0}
                max={30}
                step={0.5}
                value={backdrop.blur}
                displayValue={`${backdrop.blur.toFixed(1)} px`}
                onChange={(blur) => onUpdateBackdrop({ blur })}
              />

              <SliderControl
                id="bg-zoom"
                label="Zoom Dasar"
                min={100}
                max={200}
                step={1}
                value={backdrop.zoom}
                displayValue={`${Math.round(backdrop.zoom)}%`}
                onChange={(zoom) => onUpdateBackdrop({ zoom })}
              />

              <SliderControl
                id="bg-vignette"
                label="Vignette Tepi"
                min={0}
                max={80}
                step={1}
                value={backdrop.vignette}
                displayValue={`${Math.round(backdrop.vignette)}%`}
                onChange={(vignette) => onUpdateBackdrop({ vignette })}
              />
            </section>

            <hr className="border-white/[0.07]" />

            {/* Optional Static Title Overlay */}
            <section className="space-y-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                <span className="font-display text-xs font-semibold text-zinc-200">
                  Teks Judul (Opsional)
                </span>
                <input
                  type="checkbox"
                  checked={textOverlay.enabled}
                  onChange={(e) => onUpdateTextOverlay({ enabled: e.target.checked })}
                  className="w-4 h-4 accent-sky-400 rounded cursor-pointer"
                />
              </label>

              {textOverlay.enabled && (
                <div className="space-y-2.5">
                  <input
                    type="text"
                    value={textOverlay.title}
                    onChange={(e) => onUpdateTextOverlay({ title: e.target.value })}
                    placeholder="Judul lagu atau teks utama..."
                    className="w-full px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.1] focus:border-sky-400 focus:outline-none text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                  <input
                    type="text"
                    value={textOverlay.subtitle}
                    onChange={(e) => onUpdateTextOverlay({ subtitle: e.target.value })}
                    placeholder="Artis / subjudul (opsional)..."
                    className="w-full px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.1] focus:border-sky-400 focus:outline-none text-xs text-zinc-100 placeholder:text-zinc-500"
                  />
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'top', label: 'Atas' },
                        { id: 'center', label: 'Tengah' },
                        { id: 'bottom', label: 'Bawah' },
                      ] as const
                    ).map((pos) => (
                      <button
                        key={pos.id}
                        type="button"
                        onClick={() => onUpdateTextOverlay({ position: pos.id })}
                        className={`py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                          textOverlay.position === pos.id
                            ? 'bg-sky-400/12 border-sky-400/60 text-zinc-100'
                            : 'bg-[#0B0C0F] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {pos.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === 'spectrum' && (
          <>
            <section className="space-y-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                <div>
                  <span className="font-display text-xs font-semibold text-zinc-200 block">
                    Tampilkan Spektrum Audio
                  </span>
                  <span className="text-[11px] text-zinc-500 block mt-0.5">
                    Matikan jika hanya ingin efek foto mengikuti bass
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={spectrum.enabled}
                  onChange={(e) => onUpdateSpectrum({ enabled: e.target.checked })}
                  className="w-4 h-4 accent-sky-400 rounded cursor-pointer"
                />
              </label>
            </section>

            {spectrum.enabled && (
              <>
                <hr className="border-white/[0.07]" />

                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-xs font-semibold text-zinc-200">
                      Gaya Spektrum
                    </h3>
                    <button
                      type="button"
                      onClick={onResetSpectrum}
                      className="md:hidden text-xs text-zinc-400 hover:text-zinc-200 flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {STYLE_OPTIONS.map((opt) => {
                      const active = spectrum.style === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateSpectrum({ style: opt.id })}
                          className={`p-3 rounded-lg border flex flex-col items-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                            active
                              ? 'bg-sky-400/10 border-sky-400/60 text-zinc-100'
                              : 'bg-[#0B0C0F] border-white/[0.07] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                          }`}
                        >
                          <StyleGlyph style={opt.id} active={active} />
                          <span className="text-xs font-medium whitespace-nowrap">{opt.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <hr className="border-white/[0.07]" />

                <section className="space-y-3.5">
                  <h3 className="font-display text-xs font-semibold text-zinc-200">Warna</h3>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.08] cursor-pointer">
                      <span className="text-xs text-zinc-300">Utama</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-zinc-400 uppercase">
                          {spectrum.primaryColor}
                        </span>
                        <input
                          type="color"
                          value={spectrum.primaryColor}
                          onChange={(e) => onUpdateSpectrum({ primaryColor: e.target.value })}
                          className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                        />
                      </div>
                    </label>

                    <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.08] cursor-pointer">
                      <span className="text-xs text-zinc-300">Aksen</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[11px] text-zinc-400 uppercase">
                          {spectrum.secondaryColor}
                        </span>
                        <input
                          type="color"
                          value={spectrum.secondaryColor}
                          onChange={(e) => onUpdateSpectrum({ secondaryColor: e.target.value })}
                          className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                        />
                      </div>
                    </label>
                  </div>

                  <div className="grid grid-cols-6 gap-2">
                    {COLOR_PALETTES.map((pal) => {
                      const selected =
                        spectrum.primaryColor.toLowerCase() === pal.primary.toLowerCase() &&
                        spectrum.secondaryColor.toLowerCase() === pal.secondary.toLowerCase();
                      return (
                        <button
                          key={pal.id}
                          type="button"
                          title={pal.name}
                          aria-label={`Terapkan warna ${pal.name}`}
                          onClick={() =>
                            onUpdateSpectrum({
                              primaryColor: pal.primary,
                              secondaryColor: pal.secondary,
                            })
                          }
                          className={`h-7 rounded-md border transition-transform hover:scale-105 cursor-pointer ${
                            selected ? 'border-white ring-1 ring-white/50' : 'border-white/15'
                          }`}
                          style={{
                            background: `linear-gradient(135deg, ${pal.primary} 0%, ${pal.secondary} 100%)`,
                          }}
                        />
                      );
                    })}
                  </div>
                </section>

                <hr className="border-white/[0.07]" />

                <section className="space-y-4">
                  <h3 className="font-display text-xs font-semibold text-zinc-200">
                    Ukuran & Dinamika
                  </h3>

                  <SliderControl
                    id="spec-size"
                    label="Ukuran"
                    min={0.3}
                    max={1.5}
                    step={0.02}
                    value={spectrum.size}
                    displayValue={`${Math.round(spectrum.size * 100)}%`}
                    onChange={(size) => onUpdateSpectrum({ size })}
                  />

                  <SliderControl
                    id="spec-height"
                    label="Tinggi / Amplitudo"
                    min={0.2}
                    max={2.0}
                    step={0.05}
                    value={spectrum.height}
                    displayValue={`${Math.round(spectrum.height * 100)}%`}
                    onChange={(height) => onUpdateSpectrum({ height })}
                  />

                  <SliderControl
                    id="spec-pos-x"
                    label="Posisi Horizontal"
                    min={10}
                    max={90}
                    step={1}
                    value={spectrum.positionX}
                    displayValue={`${Math.round(spectrum.positionX)}%`}
                    onChange={(positionX) => onUpdateSpectrum({ positionX })}
                  />

                  <SliderControl
                    id="spec-pos-y"
                    label="Posisi Vertikal"
                    min={10}
                    max={90}
                    step={1}
                    value={spectrum.positionY}
                    displayValue={`${Math.round(spectrum.positionY)}%`}
                    onChange={(positionY) => onUpdateSpectrum({ positionY })}
                  />

                  <SliderControl
                    id="spec-sensitivity"
                    label="Sensitivitas"
                    min={0.4}
                    max={3.0}
                    step={0.05}
                    value={spectrum.sensitivity}
                    displayValue={`${spectrum.sensitivity.toFixed(2)}×`}
                    onChange={(sensitivity) => onUpdateSpectrum({ sensitivity })}
                  />

                  <SliderControl
                    id="spec-glow"
                    label="Cahaya (Glow)"
                    min={0}
                    max={40}
                    step={1}
                    value={spectrum.glow}
                    displayValue={`${Math.round(spectrum.glow)} px`}
                    onChange={(glow) => onUpdateSpectrum({ glow })}
                  />

                  <SliderControl
                    id="spec-opacity"
                    label="Transparansi"
                    min={0.1}
                    max={1.0}
                    step={0.02}
                    value={spectrum.opacity}
                    displayValue={`${Math.round(spectrum.opacity * 100)}%`}
                    onChange={(opacity) => onUpdateSpectrum({ opacity })}
                  />
                </section>
              </>
            )}
          </>
        )}

        {activeTab === 'lyrics' && (
          <>
            {/* Upload .txt / .sub / .lrc / .srt & Toggle */}
            <section className="space-y-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
                <div>
                  <span className="font-display text-xs font-semibold text-zinc-200 block">
                    Tampilkan Lirik di Video
                  </span>
                  <span className="text-[11px] text-zinc-500 block mt-0.5">
                    Otomatis tampil sesuai waktu menit:detik lagu
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={lyrics.enabled}
                  onChange={(e) => onUpdateLyrics({ enabled: e.target.checked })}
                  className="w-4 h-4 accent-sky-400 rounded cursor-pointer"
                />
              </label>

              <button
                type="button"
                onClick={onPickLyricsFile}
                className="w-full py-3 px-4 rounded-lg border border-dashed border-sky-400/45 hover:border-sky-400 bg-sky-400/[0.06] hover:bg-sky-400/[0.11] text-zinc-100 flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer"
              >
                <FileText className="w-4 h-4 text-sky-400" />
                <span>Unggah File Lirik (.txt / .sub / .lrc / .srt)</span>
              </button>

              {lyrics.fileName && (
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.08] text-xs">
                  <span className="truncate text-zinc-300">{lyrics.fileName}</span>
                  <button
                    type="button"
                    onClick={onClearLyrics}
                    className="text-zinc-500 hover:text-rose-400 shrink-0 cursor-pointer"
                    aria-label="Hapus lirik"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </section>

            {/* Direct Lyrics Editor */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="lyrics-editor" className="text-xs font-medium text-zinc-300">
                  Isi Lirik & Waktu
                </label>
                <span className="font-mono text-[11px] text-sky-300 tabular-nums">
                  {parsedLyrics.length} baris aktif
                </span>
              </div>

              <textarea
                id="lyrics-editor"
                rows={6}
                value={lyrics.rawText}
                onChange={(e) => onUpdateLyrics({ rawText: e.target.value })}
                placeholder={`(00:05 ini adalah lirik baris pertama)\n(00:10 ini adalah lirik baris kedua)\n(01:15 lirik di menit 1 detik 15)`}
                className="w-full p-3 rounded-md bg-[#0B0C0F] border border-white/[0.1] focus:border-sky-400 focus:outline-none text-xs font-mono text-zinc-100 placeholder:text-zinc-600 leading-relaxed resize-y"
              />
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                Format: <span className="font-mono text-zinc-300">(01:10 teks lirik)</span>, <span className="font-mono text-zinc-300">[01:10] teks</span>, atau file <span className="font-mono text-zinc-300">.sub / .srt</span>.
              </p>
            </section>

            {/* Clickable Parsed Lyrics Timeline Preview */}
            {parsedLyrics.length > 0 && (
              <section className="space-y-2">
                <span className="text-xs font-medium text-zinc-300 block">
                  Daftar Waktu Lirik (Klik untuk lompat)
                </span>
                <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
                  {parsedLyrics.map((line) => (
                    <button
                      key={line.id}
                      type="button"
                      onClick={() => onSeek(line.startSec)}
                      className="w-full px-2.5 py-1.5 rounded-md bg-[#0B0C0F] hover:bg-white/[0.05] border border-white/[0.06] flex items-center gap-2.5 text-left transition-colors cursor-pointer"
                    >
                      <span className="font-mono text-[11px] text-sky-400 tabular-nums shrink-0">
                        {formatTimecode(line.startSec)}
                      </span>
                      <span className="text-xs text-zinc-200 truncate">{line.text}</span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            <hr className="border-white/[0.07]" />

            {/* Lyrics Styling & Timing Offset */}
            <section className="space-y-4">
              <h3 className="font-display text-xs font-semibold text-zinc-200">
                Tampilan Lirik
              </h3>

              <div className="space-y-2">
                <span className="text-xs font-medium text-zinc-300 block">Posisi Lirik</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'top', label: 'Atas' },
                      { id: 'center', label: 'Tengah' },
                      { id: 'bottom', label: 'Bawah' },
                    ] as const
                  ).map((pos) => (
                    <button
                      key={pos.id}
                      type="button"
                      onClick={() => onUpdateLyrics({ position: pos.id })}
                      className={`py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                        lyrics.position === pos.id
                          ? 'bg-sky-400/12 border-sky-400/60 text-zinc-100'
                          : 'bg-[#0B0C0F] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              </div>

              <SliderControl
                id="lyrics-size"
                label="Ukuran Huruf"
                min={18}
                max={54}
                step={1}
                value={lyrics.fontSize}
                displayValue={`${Math.round(lyrics.fontSize)} px`}
                onChange={(fontSize) => onUpdateLyrics({ fontSize })}
              />

              <SliderControl
                id="lyrics-offset"
                label="Geser Waktu Lirik"
                min={-5}
                max={5}
                step={0.1}
                value={lyrics.timeOffset}
                displayValue={`${lyrics.timeOffset >= 0 ? '+' : ''}${lyrics.timeOffset.toFixed(1)} dtk`}
                onChange={(timeOffset) => onUpdateLyrics({ timeOffset })}
              />

              <div className="flex items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={lyrics.showBackdrop}
                    onChange={(e) => onUpdateLyrics({ showBackdrop: e.target.checked })}
                    className="w-4 h-4 accent-sky-400 rounded cursor-pointer"
                  />
                  <span>Latar Gelap Lirik</span>
                </label>

                <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#0B0C0F] border border-white/[0.08] cursor-pointer">
                  <span className="text-xs text-zinc-300">Warna</span>
                  <input
                    type="color"
                    value={lyrics.color}
                    onChange={(e) => onUpdateLyrics({ color: e.target.value })}
                    className="w-5 h-5 rounded border-0 bg-transparent cursor-pointer p-0"
                  />
                </label>
              </div>
            </section>
          </>
        )}

        {activeTab === 'export' && (
          <section className="space-y-5">
            {/* Detected Local User Computer Hardware (Never Server) */}
            <div className="rounded-md bg-[#0B0C0F] border border-white/[0.08] p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
                <Cpu className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span>Hardware Komputer Anda (Lokal)</span>
              </div>
              {clientHardware ? (
                <div className="space-y-1.5 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500 shrink-0">GPU</span>
                    <span
                      className="font-mono text-zinc-300 truncate text-right"
                      title={clientHardware.gpuRenderer}
                    >
                      {clientHardware.gpuRenderer}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500 shrink-0">CPU & Sistem</span>
                    <span className="font-mono text-zinc-300 tabular-nums">
                      {clientHardware.cpuThreads} thread · {clientHardware.platform}
                      {clientHardware.deviceMemoryGb ? ` · ${clientHardware.deviceMemoryGb} GB` : ''}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500 shrink-0">Encoder Lokal</span>
                    <span className="font-mono text-sky-300">
                      {clientHardware.supportsHardwareH264
                        ? 'GPU H.264 Aktif'
                        : clientHardware.supportsSoftwareH264
                          ? 'CPU H.264 Aktif'
                          : 'WebCodecs Tidak Tersedia'}
                    </span>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-zinc-500">Mendeteksi hardware perangkat Anda...</p>
              )}
            </div>

            {/* Hardware Accelerator Choice */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-zinc-300 block">
                Pemrosesan Render (Perangkat Anda)
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'auto', label: 'Otomatis' },
                    { id: 'gpu', label: 'GPU' },
                    { id: 'cpu', label: 'CPU' },
                  ] as { id: EncoderMode; label: string }[]
                ).map((mode) => {
                  const active = exportSettings.encoderMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      disabled={isExporting}
                      onClick={() => onUpdateExportSettings({ encoderMode: mode.id })}
                      className={`py-2 px-2 rounded-md border text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-sky-400/12 border-sky-400/60 text-zinc-100'
                          : 'bg-[#0B0C0F] border-white/[0.08] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                      }`}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Aspect Ratio Selector */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-zinc-300 block">Rasio Layar</span>
              <div className="grid grid-cols-3 gap-2">
                {ASPECT_RATIOS.map((ar) => {
                  const active = exportSettings.aspectRatio === ar.id;
                  return (
                    <button
                      key={ar.id}
                      type="button"
                      disabled={isExporting}
                      onClick={() => onUpdateExportSettings({ aspectRatio: ar.id })}
                      className={`py-2 px-2 rounded-md border text-center transition-colors cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-sky-400/10 border-sky-400/60 text-zinc-100'
                          : 'bg-[#0B0C0F] border-white/[0.08] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                      }`}
                    >
                      <span className="font-mono text-xs font-semibold block">{ar.label}</span>
                      <span className="text-[10px] text-zinc-400">{ar.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Resolution Selector */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-zinc-300 block">Resolusi</span>
              <div className="grid grid-cols-2 gap-2">
                {(['720p', '1080p'] as ExportResolution[]).map((res) => {
                  const active = exportSettings.resolution === res;
                  const dims = getOutputDimensions(res, exportSettings.aspectRatio);
                  return (
                    <button
                      key={res}
                      type="button"
                      disabled={isExporting}
                      onClick={() => onUpdateExportSettings({ resolution: res })}
                      className={`py-2.5 px-3 rounded-md border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-sky-400/10 border-sky-400/60 text-zinc-100'
                          : 'bg-[#0B0C0F] border-white/[0.08] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                      }`}
                    >
                      <span className="text-xs font-semibold block">{res} HD</span>
                      <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                        {dims.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Frame Rate Selector */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-zinc-300 block">Frame Rate</span>
              <div className="grid grid-cols-2 gap-2">
                {([30, 60] as ExportFps[]).map((fps) => {
                  const active = exportSettings.fps === fps;
                  return (
                    <button
                      key={fps}
                      type="button"
                      disabled={isExporting}
                      onClick={() => onUpdateExportSettings({ fps })}
                      className={`py-2.5 px-3 rounded-md border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-sky-400/10 border-sky-400/60 text-zinc-100'
                          : 'bg-[#0B0C0F] border-white/[0.08] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                      }`}
                    >
                      <span className="text-xs font-semibold block font-mono tabular-nums">
                        {fps} FPS
                      </span>
                      <span className="text-[11px] text-zinc-400">
                        {fps === 60 ? 'Gerakan sangat mulus' : 'Render lebih cepat'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Output specification summary */}
            <div className="rounded-md bg-[#0B0C0F] border border-white/[0.07] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Dimensi</span>
                <span className="font-mono text-zinc-200 tabular-nums">
                  {outDims.width}×{outDims.height} @ {exportSettings.fps}fps
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Durasi Video</span>
                <span className="font-mono text-zinc-200 tabular-nums">
                  {audio
                    ? `${formatTimecode(activeDuration)} (${estimatedFrames.toLocaleString()} frame)`
                    : 'Belum ada audio'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">Lirik &amp; Cap AI</span>
                <span className="font-mono text-emerald-300 tabular-nums">
                  {lyrics.enabled && parsedLyrics.length > 0
                    ? `${parsedLyrics.length} baris · Bebas Cap AI`
                    : 'Bebas Cap AI'}
                </span>
              </div>
            </div>

            {/* Metadata from Media tab that will be embedded directly into the MP4 container */}
            <div className="rounded-md bg-[#0B0C0F] border border-white/[0.07] p-3.5 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-zinc-200 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Metadata Tertanam ke MP4</span>
                </span>
                <button
                  type="button"
                  onClick={() => onSelectTab('media')}
                  className="text-[11px] text-sky-400 hover:text-sky-300 font-medium cursor-pointer shrink-0"
                >
                  Ubah di Media
                </button>
              </div>
              {songMetadata.title.trim() ||
              songMetadata.artist.trim() ||
              songMetadata.album.trim() ||
              songMetadata.year.trim() ||
              songMetadata.genre.trim() ||
              songMetadata.comment.trim() ? (
                <div className="space-y-1 pt-0.5 text-[11px]">
                  {songMetadata.title.trim() && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-zinc-500 shrink-0">Judul</span>
                      <span className="text-zinc-200 truncate">{songMetadata.title.trim()}</span>
                    </div>
                  )}
                  {songMetadata.artist.trim() && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-zinc-500 shrink-0">Artis</span>
                      <span className="text-zinc-200 truncate">{songMetadata.artist.trim()}</span>
                    </div>
                  )}
                  {songMetadata.album.trim() && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-zinc-500 shrink-0">Album</span>
                      <span className="text-zinc-200 truncate">{songMetadata.album.trim()}</span>
                    </div>
                  )}
                  {(songMetadata.year.trim() || songMetadata.genre.trim()) && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-zinc-500 shrink-0">Tahun / Genre</span>
                      <span className="text-zinc-200 font-mono truncate">
                        {[songMetadata.year.trim(), songMetadata.genre.trim()]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </div>
                  )}
                  {songMetadata.comment.trim() && (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-zinc-500 shrink-0">Catatan / Hak Cipta</span>
                      <span className="text-zinc-200 truncate">{songMetadata.comment.trim()}</span>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-[11px] text-zinc-500">
                  Belum diisi. Isi di menu Media agar Judul, Artis, Album, Tahun, Genre &amp; Hak Cipta ikut tertanam di file MP4.
                </p>
              )}
            </div>

            {/* Primary Render & Auto-Download Button */}
            {!isExporting ? (
              <button
                type="button"
                onClick={onStartExport}
                disabled={!audio}
                className="w-full py-3 px-4 rounded-md bg-sky-400 hover:bg-sky-300 disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <Film className="w-4 h-4" />
                <span>{audio ? 'Render & Unduh MP4' : 'Pilih Audio di Menu Media'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onCancelExport}
                className="w-full py-3 px-4 rounded-md bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Batalkan Export</span>
              </button>
            )}

            {/* Live Progress Bar & Percentage */}
            {(isExporting || exportProgress.stage === 'done') && (
              <div className="space-y-2.5 pt-1">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-200 truncate">
                    {exportProgress.detail}
                  </span>
                  <span className="font-mono text-sm font-semibold text-sky-400 tabular-nums shrink-0">
                    {exportProgress.percent.toFixed(1)}%
                  </span>
                </div>

                <div className="w-full h-2 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className="h-full bg-sky-400 transition-[width] duration-150"
                    style={{ width: `${Math.max(2, Math.min(100, exportProgress.percent))}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[11px] text-zinc-400 font-mono tabular-nums">
                  <span>
                    {exportProgress.totalFrames > 0
                      ? `Frame ${exportProgress.currentFrame} / ${exportProgress.totalFrames}`
                      : 'Menyiapkan...'}
                  </span>
                  <span>{isExporting ? formatEta(exportProgress.etaSeconds) : 'Selesai'}</span>
                </div>
              </div>
            )}

            {exportError && (
              <div className="p-3 rounded-md bg-rose-500/10 border border-rose-500/30 flex items-start gap-2.5">
                <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="text-xs text-rose-200 leading-relaxed">{exportError}</div>
              </div>
            )}

            {exportResult && exportPreviewUrl && !isExporting && (
              <div className="space-y-3 pt-2 border-t border-white/[0.08]">
                <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Tersimpan di komputer Anda · {formatBytes(exportResult.blob.size)}</span>
                </div>

                <video
                  src={exportPreviewUrl}
                  controls
                  playsInline
                  className="w-full max-h-60 rounded-md bg-black border border-white/10"
                />

                <div className="text-[11px] text-zinc-400 flex items-center justify-between font-mono tabular-nums">
                  <span className="truncate max-w-[190px]">{exportResult.filename}</span>
                  <span>
                    {exportResult.width}×{exportResult.height} · {exportResult.fps}fps
                  </span>
                </div>

                {Object.keys(exportResult.embeddedMetadata).length > 0 && (
                  <div className="text-[11px] text-emerald-300/90 bg-emerald-500/10 border border-emerald-500/25 rounded-md px-2.5 py-2 space-y-0.5">
                    <div className="font-medium text-emerald-300">
                      Metadata terverifikasi di dalam file MP4:
                    </div>
                    <div className="text-zinc-300 truncate">
                      {[
                        exportResult.embeddedMetadata.title,
                        exportResult.embeddedMetadata.artist,
                        exportResult.embeddedMetadata.album,
                        exportResult.embeddedMetadata.year,
                        exportResult.embeddedMetadata.genre,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={onDownloadExport}
                  className="w-full py-2.5 px-4 rounded-md bg-emerald-400 hover:bg-emerald-300 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh MP4 ke Komputer</span>
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </aside>
  );
}
