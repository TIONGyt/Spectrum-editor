import {
  Maximize2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useRef, type PointerEvent, type RefObject } from 'react';
import type { AudioTrimRange, UploadedAudio } from '../types/visualizer';

interface TransportBarProps {
  audio: UploadedAudio | null;
  trimRange: AudioTrimRange;
  activePhotoCount: number;
  activeLyricText: string | null;
  vuMeterBarRef: RefObject<HTMLDivElement | null>;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  isLooping: boolean;
  onTogglePlay: () => void;
  onSeek: (timeSec: number) => void;
  onVolumeChange: (val: number) => void;
  onToggleMute: () => void;
  onToggleLoop: () => void;
  onFullscreen: () => void;
}

export function formatTimecode(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00.0';
  const mins = Math.floor(sec / 60);
  const rem = sec - mins * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${String(mins).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}

export function TransportBar({
  audio,
  trimRange,
  activePhotoCount,
  activeLyricText,
  vuMeterBarRef,
  isPlaying,
  currentTime,
  duration,
  volume,
  isMuted,
  isLooping,
  onTogglePlay,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleLoop,
  onFullscreen,
}: TransportBarProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const progress = duration > 0 ? Math.max(0, Math.min(1, currentTime / duration)) : 0;
  const startRatio = duration > 0 ? Math.max(0, Math.min(1, trimRange.start / duration)) : 0;
  const endRatio = duration > 0 ? Math.max(startRatio, Math.min(1, trimRange.end / duration)) : 1;
  const isTrimmed = Boolean(audio && (trimRange.start > 0.05 || trimRange.end < duration - 0.05));

  const seekFromClientX = (clientX: number) => {
    if (!trackRef.current || duration <= 0) return;
    const rect = trackRef.current.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const targetSec = Math.max(trimRange.start, Math.min(trimRange.end, ratio * duration));
    onSeek(targetSec);
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!audio) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    seekFromClientX(e.clientX);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!audio || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    seekFromClientX(e.clientX);
  };

  const skipBy = (deltaSec: number) => {
    if (!audio) return;
    const clamped = Math.max(trimRange.start, Math.min(trimRange.end, currentTime + deltaSec));
    onSeek(clamped);
  };

  const peaks = audio?.waveformPeaks ?? [];

  return (
    <div className="bg-[#111216] border-t border-white/[0.08] px-5 py-3 shrink-0">
      {/* Interactive waveform scrubber with visual cut boundaries */}
      <div className="flex items-center gap-3.5 mb-2.5">
        <span className="font-mono text-xs text-zinc-200 tabular-nums w-14 shrink-0">
          {formatTimecode(currentTime)}
        </span>

        <div
          ref={trackRef}
          role="slider"
          tabIndex={audio ? 0 : -1}
          aria-label="Timeline audio"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onKeyDown={(e) => {
            if (!audio) return;
            if (e.key === 'ArrowRight') skipBy(3);
            if (e.key === 'ArrowLeft') skipBy(-3);
          }}
          className={`relative flex-1 h-9 flex items-center select-none rounded-md px-1.5 bg-white/[0.03] border border-white/[0.06] overflow-hidden ${
            audio ? 'cursor-pointer' : 'cursor-default opacity-50'
          }`}
        >
          {peaks.length > 0 ? (
            <div className="w-full h-6 flex items-center gap-[2px]">
              {peaks.map((peak, idx) => {
                const ratio = idx / peaks.length;
                const insideTrim = ratio >= startRatio && ratio <= endRatio;
                const played = ratio <= progress;
                return (
                  <div
                    key={idx}
                    className={`flex-1 rounded-full transition-colors duration-75 ${
                      !insideTrim
                        ? 'bg-zinc-800/50'
                        : played
                          ? 'bg-sky-400'
                          : 'bg-zinc-500/75'
                    }`}
                    style={{ height: `${Math.max(14, Math.round(peak * 100))}%` }}
                  />
                );
              })}
            </div>
          ) : (
            <div className="w-full h-[2px] bg-white/10 rounded-full" />
          )}

          {/* Shaded cut-out overlays & crisp cut markers */}
          {audio && isTrimmed && (
            <>
              <div
                className="pointer-events-none absolute inset-y-0 left-0 bg-black/55 border-r-2 border-amber-400"
                style={{ width: `${startRatio * 100}%` }}
              />
              <div
                className="pointer-events-none absolute inset-y-0 right-0 bg-black/55 border-l-2 border-amber-400"
                style={{ width: `${Math.max(0, (1 - endRatio) * 100)}%` }}
              />
            </>
          )}

          {audio && (
            <div
              className="pointer-events-none absolute top-1 bottom-1 w-[2px] bg-zinc-100 rounded-full"
              style={{ left: `calc(${progress * 100}% - 1px)` }}
            />
          )}
        </div>

        <span className="font-mono text-xs text-zinc-500 tabular-nums w-14 text-right shrink-0">
          {formatTimecode(isTrimmed ? trimRange.end - trimRange.start : duration)}
        </span>
      </div>

      {/* Transport controls + live VU + clean unboxed metadata */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => skipBy(-5)}
            disabled={!audio}
            aria-label="Mundur 5 detik"
            title="Mundur 5 detik"
            className="w-8 h-9 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] disabled:opacity-30 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-default"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            disabled={!audio}
            aria-label={isPlaying ? 'Jeda musik' : 'Putar musik'}
            className="w-10 h-10 rounded-md bg-zinc-100 hover:bg-white disabled:bg-zinc-800 disabled:text-zinc-500 text-zinc-950 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => skipBy(5)}
            disabled={!audio}
            aria-label="Maju 5 detik"
            title="Maju 5 detik"
            className="w-8 h-9 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] disabled:opacity-30 flex items-center justify-center transition-colors cursor-pointer disabled:cursor-default"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleLoop}
            aria-label={isLooping ? 'Matikan ulangi' : 'Aktifkan ulangi'}
            title={isLooping ? 'Ulangi aktif' : 'Ulangi mati'}
            className={`h-9 px-2.5 rounded-md border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              isLooping
                ? 'border-sky-400/50 bg-sky-400/10 text-sky-300'
                : 'border-white/[0.08] bg-transparent text-zinc-400 hover:text-zinc-200 hover:border-white/20'
            }`}
          >
            <Repeat className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Ulangi</span>
          </button>

          <div className="flex items-center gap-2 pl-2 border-l border-white/[0.08]">
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Bunyikan audio' : 'Bisukan audio'}
              className="w-8 h-9 rounded-md text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.05] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
            <input
              type="range"
              aria-label="Volume"
              min={0}
              max={1}
              step={0.01}
              value={isMuted ? 0 : volume}
              onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
              className="studio-slider w-20"
              style={{
                background: `linear-gradient(to right, #e4e4e7 0%, #e4e4e7 ${
                  (isMuted ? 0 : volume) * 100
                }%, rgba(255,255,255,0.14) ${(isMuted ? 0 : volume) * 100}%, rgba(255,255,255,0.14) 100%)`,
              }}
            />
            {/* Compact zero-re-render live VU meter */}
            <div
              aria-hidden="true"
              className="hidden md:block w-14 h-1.5 rounded-full bg-white/[0.08] overflow-hidden"
            >
              <div
                ref={vuMeterBarRef}
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-emerald-400 to-amber-300"
                style={{ width: '0%' }}
              />
            </div>
          </div>
        </div>

        {/* Clean unboxed metadata / active lyric preview + Fullscreen trigger */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-400 truncate max-w-[380px]">
            {activeLyricText ? (
              <span className="truncate text-sky-300 font-medium">{activeLyricText}</span>
            ) : (
              <>
                <span className="font-mono tabular-nums text-zinc-300 shrink-0">
                  {activePhotoCount} foto aktif
                </span>
                <span aria-hidden="true" className="text-zinc-600">·</span>
                <span className="truncate text-zinc-300">
                  {audio ? audio.name : 'Belum ada audio'}
                </span>
                {isTrimmed && (
                  <>
                    <span aria-hidden="true" className="text-zinc-600">·</span>
                    <span className="font-mono tabular-nums text-amber-300 shrink-0">
                      {formatTimecode(trimRange.start)}–{formatTimecode(trimRange.end)}
                    </span>
                  </>
                )}
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onFullscreen}
            aria-label="Layar penuh"
            className="h-9 px-3 rounded-md border border-white/[0.08] hover:border-white/20 text-xs font-medium text-zinc-300 hover:text-zinc-100 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Fullscreen</span>
          </button>
        </div>
      </div>
    </div>
  );
}
