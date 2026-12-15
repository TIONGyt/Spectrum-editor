import { Clock, Download, FileText, Trash2 } from 'lucide-react';
import { getActiveLyricAt } from '../../engine/lyricsParser';
import type { LyricLine, LyricsSettings } from '../../types/visualizer';
import { SliderControl } from '../SliderControl';
import { formatTimecode } from '../TransportBar';
import { InspectorSection } from './InspectorSection';

interface LyricsPanelProps {
  lyrics: LyricsSettings;
  parsedLyrics: LyricLine[];
  currentTime: number;
  hasAudio: boolean;
  onPickLyricsFile: () => void;
  onUpdateLyrics: (patch: Partial<LyricsSettings>) => void;
  onClearLyrics: () => void;
  onSeek: (timeSec: number) => void;
}

function formatLyricStamp(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const HAS_TIMESTAMP_LINE =
  /^\s*(\(\s*\d{1,2}:\d{2}|\[\s*\d{1,2}:\d{2}|\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?\s+\S)/;

export function LyricsPanel({
  lyrics,
  parsedLyrics,
  currentTime,
  hasAudio,
  onPickLyricsFile,
  onUpdateLyrics,
  onClearLyrics,
  onSeek,
}: LyricsPanelProps) {
  const activeLyric = getActiveLyricAt(parsedLyrics, currentTime, lyrics.timeOffset);

  // Tap-Sync: automatically stamps current playback time (MM:SS ...) onto the next untimed lyric line,
  // or appends a fresh timestamp template line if all existing lines are already timed.
  const handleStampCurrentTime = () => {
    const stamp = formatLyricStamp(currentTime);
    const rawLines = lyrics.rawText.split(/\r?\n/);
    const untimedIndex = rawLines.findIndex(
      (line) => line.trim().length > 0 && !HAS_TIMESTAMP_LINE.test(line)
    );

    if (untimedIndex >= 0) {
      rawLines[untimedIndex] = `(${stamp} ${rawLines[untimedIndex].trim()})`;
      onUpdateLyrics({ rawText: rawLines.join('\n'), enabled: true });
      return;
    }

    const prefix = lyrics.rawText.trim().length > 0 ? `${lyrics.rawText.trimEnd()}\n` : '';
    onUpdateLyrics({ rawText: `${prefix}(${stamp} )`, enabled: true });
  };

  const handleDownloadLyricsTxt = () => {
    if (!lyrics.rawText.trim()) return;
    const blob = new Blob([lyrics.rawText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = lyrics.fileName ? lyrics.fileName.replace(/\.[^/.]+$/, '.txt') : 'lirik-lagu.txt';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  };

  const untimedLineCount = lyrics.rawText
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0 && !HAS_TIMESTAMP_LINE.test(l)).length;

  return (
    <div>
      <div className="px-5 py-4 border-b border-white/[0.07] space-y-3">
        <label className="flex items-center justify-between gap-3 cursor-pointer select-none">
          <div>
            <span className="font-display text-xs font-semibold text-zinc-200 block">
              Tampilkan Lirik di Video
            </span>
            <span className="text-[11px] text-zinc-500 block mt-0.5">
              Otomatis tampil sinkron di pratinjau &amp; video MP4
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
          className="w-full py-2.5 px-4 rounded-md border border-dashed border-sky-400/45 hover:border-sky-400 bg-sky-400/[0.06] hover:bg-sky-400/[0.11] text-zinc-100 flex items-center justify-center gap-2 text-xs font-semibold transition-colors cursor-pointer"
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
      </div>

      {/* Editor + Tap-Sync Timestamp Stamper */}
      <InspectorSection
        title="Editor & Tap Waktu Lirik"
        meta={`${parsedLyrics.length} baris`}
        defaultOpen
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!hasAudio}
            onClick={handleStampCurrentTime}
            className="flex-1 py-2 px-3 rounded-md bg-sky-400/15 hover:bg-sky-400/25 disabled:opacity-40 border border-sky-400/40 text-sky-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>
              {untimedLineCount > 0
                ? `Tap Waktu (${formatLyricStamp(currentTime)}) · Sisa ${untimedLineCount}`
                : `Sisipkan (${formatLyricStamp(currentTime)})`}
            </span>
          </button>

          <button
            type="button"
            disabled={!lyrics.rawText.trim()}
            onClick={handleDownloadLyricsTxt}
            title="Unduh file lirik (.txt)"
            aria-label="Unduh file lirik"
            className="py-2 px-2.5 rounded-md bg-[#0B0C0F] hover:bg-white/[0.05] disabled:opacity-35 border border-white/[0.09] text-zinc-300 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-default"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>

        <textarea
          id="lyrics-editor"
          rows={6}
          value={lyrics.rawText}
          onChange={(e) => onUpdateLyrics({ rawText: e.target.value })}
          placeholder={`(01:10 ini adalah lirik baris pertama)\n(01:15 ini adalah lirik baris kedua)\n\nTips: Tempel lirik polos per baris, putar lagu, lalu klik "Tap Waktu" di setiap awal bait.`}
          className="w-full p-3 rounded-md bg-[#0B0C0F] border border-white/[0.1] focus:border-sky-400 focus:outline-none text-xs font-mono text-zinc-100 placeholder:text-zinc-600 leading-relaxed resize-y"
        />

        <p className="text-[11px] text-zinc-500 leading-relaxed">
          Format: <span className="font-mono text-zinc-300">(01:10 teks lirik)</span>,{' '}
          <span className="font-mono text-zinc-300">[01:10] teks</span>, atau{' '}
          <span className="font-mono text-zinc-300">.sub / .srt</span>.
        </p>

        {parsedLyrics.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <span className="text-[11px] font-medium text-zinc-400 block">
              Klik baris untuk melompat ke menit tersebut
            </span>
            <div className="max-h-40 overflow-y-auto space-y-1 pr-0.5">
              {parsedLyrics.map((line) => {
                const isActive = activeLyric?.current.id === line.id;
                return (
                  <button
                    key={line.id}
                    type="button"
                    onClick={() => onSeek(line.startSec)}
                    className={`w-full px-2.5 py-1.5 rounded-md border flex items-center gap-2.5 text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-sky-400/12 border-sky-400/50'
                        : 'bg-[#0B0C0F] hover:bg-white/[0.04] border-white/[0.06]'
                    }`}
                  >
                    <span className="font-mono text-[11px] text-sky-400 tabular-nums shrink-0">
                      {formatTimecode(line.startSec)}
                    </span>
                    <span
                      className={`text-xs truncate ${
                        isActive ? 'text-white font-medium' : 'text-zinc-300'
                      }`}
                    >
                      {line.text}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </InspectorSection>

      {/* Styling & Timing Fine-Tune */}
      <InspectorSection title="Tampilan & Sinkronisasi Lirik" defaultOpen>
        <div className="space-y-3">
          <div className="space-y-2">
            <span className="text-xs font-medium text-zinc-300 block">Posisi Lirik</span>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'top', label: 'Atas', y: 14 },
                  { id: 'center', label: 'Tengah', y: 50 },
                  { id: 'bottom', label: 'Bawah', y: 86 },
                  { id: 'custom', label: 'Manual', y: null },
                ] as const
              ).map((pos) => (
                <button
                  key={pos.id}
                  type="button"
                  onClick={() => {
                    if (pos.id === 'custom') {
                      onUpdateLyrics({ position: 'custom' });
                    } else {
                      onUpdateLyrics({ position: pos.id, positionY: pos.y, positionX: 50 });
                    }
                  }}
                  className={`py-1.5 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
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

          <div className="p-3 rounded-md bg-[#0B0C0F] border border-white/[0.07] space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-zinc-300">Atur Posisi Manual</span>
              <span className="text-[10px] text-zinc-500">
                5% atas/kiri · 95% bawah/kanan
              </span>
            </div>

            <SliderControl
              id="lyrics-pos-y"
              label="Posisi Vertikal (Atas - Bawah)"
              min={5}
              max={95}
              step={1}
              value={lyrics.positionY}
              displayValue={`${Math.round(lyrics.positionY)}%`}
              onChange={(positionY) => onUpdateLyrics({ position: 'custom', positionY })}
            />

            <SliderControl
              id="lyrics-pos-x"
              label="Posisi Horizontal (Kiri - Kanan)"
              min={5}
              max={95}
              step={1}
              value={lyrics.positionX}
              displayValue={lyrics.positionX === 50 ? 'Tengah (50%)' : `${Math.round(lyrics.positionX)}%`}
              onChange={(positionX) => onUpdateLyrics({ position: 'custom', positionX })}
            />

            <p className="text-[10px] text-zinc-500">
              Tips: Anda juga bisa langsung klik &amp; geser lirik di layar pratinjau.
            </p>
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
      </InspectorSection>
    </div>
  );
}
