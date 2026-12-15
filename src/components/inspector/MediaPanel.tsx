import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  ImagePlus,
  Music,
  Scissors,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {
  AudioTrimRange,
  CleanAudioFormat,
  PersonalAudioItem,
  PersonalPhotoItem,
  SongMetadata,
  UploadedAudio,
} from '../../types/visualizer';
import { AudioTrimTimeline } from '../AudioTrimTimeline';
import { formatTimecode } from '../TransportBar';
import { InspectorSection } from './InspectorSection';

interface MediaPanelProps {
  audio: UploadedAudio | null;
  trimRange: AudioTrimRange;
  currentTime: number;
  isCuttingAudio: boolean;
  exportingCleanFormat: CleanAudioFormat | null;
  personalPhotos: PersonalPhotoItem[];
  personalAudios: PersonalAudioItem[];
  songMetadata: SongMetadata;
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
}

export function MediaPanel({
  audio,
  trimRange,
  currentTime,
  isCuttingAudio,
  exportingCleanFormat,
  personalPhotos,
  personalAudios,
  songMetadata,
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
}: MediaPanelProps) {
  const [cleanFormat, setCleanFormat] = useState<CleanAudioFormat>('mp3');
  const isExportingClean = exportingCleanFormat !== null;
  const activePhotoCount = personalPhotos.filter((p) => p.selected).length;
  const isTrimmed = Boolean(
    audio && (trimRange.start > 0.05 || trimRange.end < audio.duration - 0.05)
  );
  const metadataFilledCount = [
    songMetadata.title,
    songMetadata.artist,
    songMetadata.album,
    songMetadata.year,
    songMetadata.genre,
    songMetadata.comment,
  ].filter((v) => v.trim().length > 0).length;

  return (
    <div>
      {/* 1. Multi-Photo Import & Playlist */}
      <InspectorSection
        title="Foto Pribadi"
        meta={`${activePhotoCount}/${personalPhotos.length} aktif`}
        defaultOpen
      >
        <button
          type="button"
          onClick={onPickPhotos}
          className="w-full py-2.5 px-4 rounded-md border border-dashed border-sky-400/45 hover:border-sky-400 bg-sky-400/[0.06] hover:bg-sky-400/[0.11] text-zinc-100 flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <ImagePlus className="w-4 h-4 text-sky-400" />
          <span>Tambah Foto (Bisa Pilih Banyak)</span>
        </button>

        {personalPhotos.length === 0 ? (
          <p className="text-xs text-zinc-500 leading-relaxed">
            Tambahkan satu atau banyak foto (JPG, PNG, WEBP) dari komputer Anda untuk transisi mengikuti bass.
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

            <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-0.5">
              {personalPhotos.map((item, idx) => (
                <div
                  key={item.id}
                  className={`flex items-center gap-2.5 p-2 rounded-md border bg-[#0B0C0F] transition-colors ${
                    item.selected ? 'border-white/[0.12]' : 'border-white/[0.05] opacity-55'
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
                      className="w-11 h-7 rounded object-cover bg-zinc-900 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-zinc-200 truncate">{item.name}</p>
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
      </InspectorSection>

      {/* 2. Audio Import & 1-Timeline Cut */}
      <InspectorSection
        title="Audio & Potong Timeline"
        meta={audio ? formatTimecode(trimRange.end - trimRange.start) : 'Kosong'}
        defaultOpen
      >
        <button
          type="button"
          onClick={onPickAudio}
          className="w-full py-2.5 px-4 rounded-md border border-dashed border-white/20 hover:border-sky-400/70 bg-[#0B0C0F] hover:bg-white/[0.03] text-zinc-100 flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <Music className="w-4 h-4 text-sky-400" />
          <span>{audio ? 'Tambah / Ganti Audio Pribadi' : 'Pilih Audio (MP3, WAV, M4A, OGG)'}</span>
        </button>

        {personalAudios.length > 0 && (
          <div className="space-y-1.5 max-h-[140px] overflow-y-auto pr-0.5">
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

        {audio && (
          <div className="pt-2 space-y-3 border-t border-white/[0.06]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                <Scissors className="w-3.5 h-3.5 text-amber-400" />
                <span>Potong Audio (1 Timeline)</span>
              </span>
              <span className="text-[11px] text-zinc-500">Ujung kiri &amp; kanan</span>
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
          </div>
        )}
      </InspectorSection>

      {/* 3. Song Metadata (Carried into MP4 Export & Clean WAV/MP3 Download) */}
      <InspectorSection
        title="Metadata Lagu (Hapus Cap AI)"
        meta={metadataFilledCount > 0 ? `${metadataFilledCount} terisi` : 'Opsional'}
        icon={<ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
        defaultOpen
      >
        <p className="text-[11px] text-zinc-400 leading-relaxed">
          Otomatis tertanam ke hasil <span className="text-zinc-200 font-medium">export video MP4</span> (tag iTunes &amp; XMP) maupun unduhan audio bersih <span className="text-zinc-200 font-medium">WAV / MP3</span>. Metadata asli / cap AI generate dihapus bersih.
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
              placeholder="Tahun (2026)"
              className="w-full px-3 py-2 rounded-md bg-[#0B0C0F] border border-white/[0.1] focus:border-sky-400 focus:outline-none text-xs text-zinc-100 placeholder:text-zinc-500 font-mono"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={songMetadata.genre}
              onChange={(e) => onUpdateSongMetadata({ genre: e.target.value })}
              placeholder="Genre (Pop)"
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
          <div className="space-y-2 pt-1">
            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-zinc-400 block">
                Format Unduhan Audio Bersih
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'wav', label: 'WAV', sub: 'Lossless PCM' },
                    { id: 'mp3', label: 'MP3', sub: '320 kbps · ID3' },
                  ] as const
                ).map((opt) => {
                  const active = cleanFormat === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      disabled={isExportingClean}
                      onClick={() => setCleanFormat(opt.id)}
                      className={`py-1.5 px-2.5 rounded-md border text-center transition-colors cursor-pointer disabled:opacity-50 ${
                        active
                          ? 'bg-emerald-500/15 border-emerald-400/60 text-emerald-200'
                          : 'bg-[#0B0C0F] border-white/[0.08] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                      }`}
                    >
                      <span className="font-mono text-xs font-semibold block">{opt.label}</span>
                      <span className="text-[10px] text-zinc-400">{opt.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              disabled={isExportingClean}
              onClick={() => onDownloadCleanAudio(cleanFormat)}
              className="w-full py-2 px-3 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {isExportingClean
                  ? `Menyiapkan Audio Bersih (${exportingCleanFormat.toUpperCase()})...`
                  : `Unduh Audio Bersih Tanpa Cap AI (${cleanFormat.toUpperCase()})`}
              </span>
            </button>
          </div>
        )}
      </InspectorSection>
    </div>
  );
}
