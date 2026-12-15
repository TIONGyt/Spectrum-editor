import {
  CheckCircle2,
  Cpu,
  Download,
  Film,
  ShieldCheck,
  Square,
  XCircle,
} from 'lucide-react';
import type { Mp4ExportResult } from '../../engine/mp4Exporter';
import {
  getOutputDimensions,
  type AspectRatio,
  type AudioTrimRange,
  type ClientHardwareInfo,
  type EncoderMode,
  type ExportFps,
  type ExportProgress,
  type ExportQuality,
  type ExportResolution,
  type ExportSettings,
  type InspectorTab,
  type LyricLine,
  type LyricsSettings,
  type SongMetadata,
  type UploadedAudio,
} from '../../types/visualizer';
import { SliderControl } from '../SliderControl';
import { formatTimecode } from '../TransportBar';

interface ExportPanelProps {
  audio: UploadedAudio | null;
  trimRange: AudioTrimRange;
  clientHardware: ClientHardwareInfo | null;
  songMetadata: SongMetadata;
  lyrics: LyricsSettings;
  parsedLyrics: LyricLine[];
  exportSettings: ExportSettings;
  exportProgress: ExportProgress;
  exportResult: Mp4ExportResult | null;
  exportPreviewUrl: string | null;
  exportError: string | null;
  onSelectTab: (tab: InspectorTab) => void;
  onUpdateExportSettings: (patch: Partial<ExportSettings>) => void;
  onStartExport: () => void;
  onCancelExport: () => void;
  onDownloadExport: () => void;
}

const ASPECT_RATIOS: { id: AspectRatio; label: string; sub: string }[] = [
  { id: '16:9', label: '16:9', sub: 'YouTube' },
  { id: '9:16', label: '9:16', sub: 'Reels / TikTok' },
  { id: '1:1', label: '1:1', sub: 'Square' },
];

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

export function ExportPanel({
  audio,
  trimRange,
  clientHardware,
  songMetadata,
  lyrics,
  parsedLyrics,
  exportSettings,
  exportProgress,
  exportResult,
  exportPreviewUrl,
  exportError,
  onSelectTab,
  onUpdateExportSettings,
  onStartExport,
  onCancelExport,
  onDownloadExport,
}: ExportPanelProps) {
  const isExporting =
    exportProgress.stage === 'analyzing' ||
    exportProgress.stage === 'rendering' ||
    exportProgress.stage === 'encoding' ||
    exportProgress.stage === 'muxing';

  const outDims = getOutputDimensions(exportSettings.resolution, exportSettings.aspectRatio);
  const activeDuration = audio ? Math.max(0.1, trimRange.end - trimRange.start) : 0;
  const estimatedFrames = audio ? Math.max(1, Math.ceil(activeDuration * exportSettings.fps)) : 0;

  const hasMetadata = Boolean(
    songMetadata.title.trim() ||
      songMetadata.artist.trim() ||
      songMetadata.album.trim() ||
      songMetadata.year.trim() ||
      songMetadata.genre.trim() ||
      songMetadata.comment.trim()
  );

  return (
    <div className="p-5 space-y-5">
      {/* Detected Local User Computer Hardware */}
      <div className="rounded-md bg-[#0B0C0F] border border-white/[0.08] p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-zinc-200">
          <span className="flex items-center gap-2">
            <Cpu className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>Hardware Komputer Anda (100% Lokal)</span>
          </span>
          {clientHardware?.gpuTier === 'dedicated' && (
            <span className="text-[10px] font-mono font-medium text-emerald-300 shrink-0">
              GPU Dedicated
            </span>
          )}
        </div>
        {clientHardware ? (
          <div className="space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 shrink-0">GPU Aktif</span>
              <span
                className={`font-mono truncate text-right ${
                  clientHardware.gpuTier === 'dedicated' ? 'text-emerald-300' : 'text-zinc-300'
                }`}
                title={clientHardware.gpuRenderer}
              >
                {clientHardware.gpuRenderer}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 shrink-0">CPU &amp; Sistem</span>
              <span className="font-mono text-zinc-300 tabular-nums">
                {clientHardware.cpuThreads} thread · {clientHardware.platform}
                {clientHardware.deviceMemoryGb ? ` · ${clientHardware.deviceMemoryGb} GB` : ''}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500 shrink-0">Encoder Lokal</span>
              <span className="font-mono text-sky-300">
                {clientHardware.supportsHardwareH264
                  ? 'GPU Dedicated H.264 (Lokal)'
                  : clientHardware.supportsSoftwareH264
                    ? 'CPU H.264 Lokal'
                    : 'WebCodecs Tidak Tersedia'}
              </span>
            </div>
            {clientHardware.gpuTier === 'integrated' && (
              <p className="pt-1.5 mt-1 border-t border-white/[0.06] text-[10px] text-amber-300/90 leading-relaxed">
                Browser sedang diarahkan OS ke GPU bawaan prosesor (iGPU). Jika laptop memakai GPU dedicated (mis. NVIDIA GTX/RTX), atur browser ke <span className="font-semibold text-amber-200">High Performance</span> di Windows Settings → Display → Graphics agar NVENC/GPU dedicated dipakai penuh.
              </p>
            )}
            <p className="pt-1.5 mt-1 border-t border-white/[0.06] text-[10px] text-zinc-400 leading-relaxed">
              Semua render MP4, analisis audio, &amp; hapus cap AI berjalan 100% di komputer Anda — tanpa mengunggah file atau membebani server web.
            </p>
          </div>
        ) : (
          <p className="text-[11px] text-zinc-500">Mendeteksi GPU dedicated perangkat Anda...</p>
        )}
      </div>

      {/* Hardware Accelerator Choice */}
      <div className="space-y-2">
        <span className="text-xs font-medium text-zinc-300 block">
          Pemrosesan Render (Prioritas GPU Dedicated Lokal)
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'gpu', label: 'GPU Dedicated' },
              { id: 'auto', label: 'Otomatis' },
              { id: 'cpu', label: 'CPU Lokal' },
            ] as { id: EncoderMode; label: string }[]
          ).map((mode) => {
            const active = exportSettings.encoderMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                disabled={isExporting}
                onClick={() => onUpdateExportSettings({ encoderMode: mode.id })}
                className={`py-2 px-1.5 rounded-md border text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap ${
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

      {/* Aspect Ratio */}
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

      {/* Resolution & Frame Rate */}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <span className="text-xs font-medium text-zinc-300 block">Resolusi</span>
          <div className="grid grid-cols-2 gap-1.5">
            {(['720p', '1080p'] as ExportResolution[]).map((res) => {
              const active = exportSettings.resolution === res;
              return (
                <button
                  key={res}
                  type="button"
                  disabled={isExporting}
                  onClick={() => onUpdateExportSettings({ resolution: res })}
                  className={`py-2 px-2 rounded-md border text-xs font-mono font-semibold transition-colors cursor-pointer disabled:opacity-50 ${
                    active
                      ? 'bg-sky-400/10 border-sky-400/60 text-zinc-100'
                      : 'bg-[#0B0C0F] border-white/[0.08] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                  }`}
                >
                  {res}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-xs font-medium text-zinc-300 block">Frame Rate</span>
          <div className="grid grid-cols-2 gap-1.5">
            {([30, 60] as ExportFps[]).map((fps) => {
              const active = exportSettings.fps === fps;
              return (
                <button
                  key={fps}
                  type="button"
                  disabled={isExporting}
                  onClick={() => onUpdateExportSettings({ fps })}
                  className={`py-2 px-2 rounded-md border text-xs font-mono font-semibold tabular-nums transition-colors cursor-pointer disabled:opacity-50 ${
                    active
                      ? 'bg-sky-400/10 border-sky-400/60 text-zinc-100'
                      : 'bg-[#0B0C0F] border-white/[0.08] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                  }`}
                >
                  {fps}fps
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bitrate Quality Selector */}
      <div className="space-y-2">
        <span className="text-xs font-medium text-zinc-300 block">Kualitas Video (Bitrate)</span>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: 'standard', label: 'Standar', desc: 'File lebih ringkas' },
              { id: 'studio', label: 'Studio Master', desc: 'Tajam untuk YouTube/Reels' },
            ] as { id: ExportQuality; label: string; desc: string }[]
          ).map((q) => {
            const active = exportSettings.quality === q.id;
            return (
              <button
                key={q.id}
                type="button"
                disabled={isExporting}
                onClick={() => onUpdateExportSettings({ quality: q.id })}
                className={`py-2 px-3 rounded-md border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'bg-sky-400/10 border-sky-400/60 text-zinc-100'
                    : 'bg-[#0B0C0F] border-white/[0.08] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                }`}
              >
                <span className="text-xs font-semibold block">{q.label}</span>
                <span className="text-[10px] text-zinc-400">{q.desc}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Audio Fade In / Fade Out */}
      <div className="space-y-3 pt-1 border-t border-white/[0.07]">
        <span className="text-xs font-medium text-zinc-300 block">Fade Audio (Haluskan Awal &amp; Akhir)</span>
        <SliderControl
          id="audio-fade-in"
          label="Fade In Audio"
          min={0}
          max={5}
          step={0.5}
          value={exportSettings.audioFadeIn}
          displayValue={exportSettings.audioFadeIn > 0 ? `${exportSettings.audioFadeIn.toFixed(1)} dtk` : 'Mati'}
          onChange={(audioFadeIn) => onUpdateExportSettings({ audioFadeIn })}
        />
        <SliderControl
          id="audio-fade-out"
          label="Fade Out Audio"
          min={0}
          max={5}
          step={0.5}
          value={exportSettings.audioFadeOut}
          displayValue={exportSettings.audioFadeOut > 0 ? `${exportSettings.audioFadeOut.toFixed(1)} dtk` : 'Mati'}
          onChange={(audioFadeOut) => onUpdateExportSettings({ audioFadeOut })}
        />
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

      {/* Metadata from Media tab embedded into MP4 */}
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
        {hasMetadata ? (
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
                  {[songMetadata.year.trim(), songMetadata.genre.trim()].filter(Boolean).join(' · ')}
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

      {/* Live Progress Bar */}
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
            className="w-full max-h-56 rounded-md bg-black border border-white/10"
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
    </div>
  );
}
