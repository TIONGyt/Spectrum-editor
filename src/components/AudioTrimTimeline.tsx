import { useRef, useState, type PointerEvent } from 'react';
import type { AudioTrimRange } from '../types/visualizer';
import { formatTimecode } from './TransportBar';

interface AudioTrimTimelineProps {
  duration: number;
  currentTime: number;
  trimRange: AudioTrimRange;
  peaks: number[];
  onChange: (range: AudioTrimRange) => void;
  onSeek: (timeSec: number) => void;
}

type DragTarget = 'start' | 'end' | 'playhead' | null;

const MIN_TRIM_GAP_SEC = 0.5;

export function AudioTrimTimeline({
  duration,
  currentTime,
  trimRange,
  peaks,
  onChange,
  onSeek,
}: AudioTrimTimelineProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<DragTarget>(null);

  const safeDur = Math.max(0.1, duration);
  const startPct = Math.max(0, Math.min(100, (trimRange.start / safeDur) * 100));
  const endPct = Math.max(startPct, Math.min(100, (trimRange.end / safeDur) * 100));
  const playheadPct = Math.max(0, Math.min(100, (currentTime / safeDur) * 100));

  const timeFromClientX = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round(ratio * safeDur * 10) / 10;
  };

  const handleTrackPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const startX = (startPct / 100) * rect.width;
    const endX = (endPct / 100) * rect.width;

    // Pick closest handle if clicking near left or right cut edge, otherwise scrub playhead
    const distStart = Math.abs(x - startX);
    const distEnd = Math.abs(x - endX);
    let mode: DragTarget = 'playhead';
    if (distStart <= 18 && distStart <= distEnd) {
      mode = 'start';
    } else if (distEnd <= 18) {
      mode = 'end';
    }

    setDragging(mode);
    e.currentTarget.setPointerCapture(e.pointerId);

    const t = timeFromClientX(e.clientX);
    if (mode === 'start') {
      const clamped = Math.max(0, Math.min(t, trimRange.end - MIN_TRIM_GAP_SEC));
      onChange({ start: clamped, end: trimRange.end });
    } else if (mode === 'end') {
      const clamped = Math.min(safeDur, Math.max(t, trimRange.start + MIN_TRIM_GAP_SEC));
      onChange({ start: trimRange.start, end: clamped });
    } else {
      const clamped = Math.max(trimRange.start, Math.min(trimRange.end, t));
      onSeek(clamped);
    }
  };

  const handleTrackPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const t = timeFromClientX(e.clientX);

    if (dragging === 'start') {
      const clamped = Math.max(0, Math.min(t, trimRange.end - MIN_TRIM_GAP_SEC));
      onChange({ start: clamped, end: trimRange.end });
    } else if (dragging === 'end') {
      const clamped = Math.min(safeDur, Math.max(t, trimRange.start + MIN_TRIM_GAP_SEC));
      onChange({ start: trimRange.start, end: clamped });
    } else if (dragging === 'playhead') {
      const clamped = Math.max(trimRange.start, Math.min(trimRange.end, t));
      onSeek(clamped);
    }
  };

  const handleTrackPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDragging(null);
  };

  const barCount = Math.min(72, Math.max(36, peaks.length));
  const sampledPeaks: number[] = [];
  if (peaks.length > 0) {
    for (let i = 0; i < barCount; i++) {
      const idx = Math.min(peaks.length - 1, Math.floor((i / barCount) * peaks.length));
      sampledPeaks.push(peaks[idx]);
    }
  }

  return (
    <div className="space-y-2">
      {/* Start / Active Duration / End tabular readouts */}
      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
        <span className="text-amber-300">Awal {formatTimecode(trimRange.start)}</span>
        <span className="text-zinc-400">
          Durasi {formatTimecode(Math.max(0, trimRange.end - trimRange.start))}
        </span>
        <span className="text-amber-300">Akhir {formatTimecode(trimRange.end)}</span>
      </div>

      {/* Single Unified Waveform Timeline with Left (Cut Awal) & Right (Cut Akhir) Handles */}
      <div
        ref={trackRef}
        onPointerDown={handleTrackPointerDown}
        onPointerMove={handleTrackPointerMove}
        onPointerUp={handleTrackPointerUp}
        onPointerCancel={handleTrackPointerUp}
        className="relative h-14 rounded-lg bg-[#0B0C0F] border border-white/[0.1] overflow-hidden select-none touch-none cursor-pointer"
        aria-label="Timeline potong audio awal dan akhir"
      >
        {/* Waveform bars across the entire single timeline */}
        <div className="absolute inset-x-1 inset-y-2 flex items-center gap-[2px] pointer-events-none">
          {sampledPeaks.map((peak, idx) => {
            const pct = (idx / sampledPeaks.length) * 100;
            const inside = pct >= startPct && pct <= endPct;
            return (
              <div
                key={idx}
                className={`flex-1 rounded-full ${
                  inside ? 'bg-sky-400/80' : 'bg-zinc-700/50'
                }`}
                style={{ height: `${Math.max(16, Math.round(peak * 100))}%` }}
              />
            );
          })}
        </div>

        {/* Dimmed cut-off left zone */}
        <div
          className="pointer-events-none absolute inset-y-0 left-0 bg-black/65"
          style={{ width: `${startPct}%` }}
        />

        {/* Dimmed cut-off right zone */}
        <div
          className="pointer-events-none absolute inset-y-0 right-0 bg-black/65"
          style={{ width: `${Math.max(0, 100 - endPct)}%` }}
        />

        {/* Active kept window top & bottom border highlight */}
        <div
          className="pointer-events-none absolute inset-y-0 border-y-2 border-amber-400/85 bg-amber-400/[0.04]"
          style={{
            left: `${startPct}%`,
            width: `${Math.max(0, endPct - startPct)}%`,
          }}
        />

        {/* Live playhead line */}
        <div
          className="pointer-events-none absolute top-0 bottom-0 w-[2px] bg-white/90"
          style={{ left: `calc(${playheadPct}% - 1px)` }}
        />

        {/* Left Handle: Cut Awal */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Geser batas potong awal"
          aria-valuemin={0}
          aria-valuemax={Math.round(trimRange.end - MIN_TRIM_GAP_SEC)}
          aria-valuenow={Math.round(trimRange.start)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              onChange({
                start: Math.min(trimRange.end - MIN_TRIM_GAP_SEC, trimRange.start + 0.5),
                end: trimRange.end,
              });
            } else if (e.key === 'ArrowLeft') {
              onChange({
                start: Math.max(0, trimRange.start - 0.5),
                end: trimRange.end,
              });
            }
          }}
          className={`absolute top-0 bottom-0 w-3.5 -ml-1.5 flex items-center justify-center rounded-l-sm bg-amber-400 hover:bg-amber-300 cursor-ew-resize z-10 shadow-md ${
            dragging === 'start' ? 'bg-amber-300 ring-2 ring-amber-200/60' : ''
          }`}
          style={{ left: `${startPct}%` }}
        >
          <span className="w-[2px] h-5 rounded-full bg-zinc-950/70" />
        </div>

        {/* Right Handle: Cut Akhir */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Geser batas potong akhir"
          aria-valuemin={Math.round(trimRange.start + MIN_TRIM_GAP_SEC)}
          aria-valuemax={Math.round(safeDur)}
          aria-valuenow={Math.round(trimRange.end)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              onChange({
                start: trimRange.start,
                end: Math.min(safeDur, trimRange.end + 0.5),
              });
            } else if (e.key === 'ArrowLeft') {
              onChange({
                start: trimRange.start,
                end: Math.max(trimRange.start + MIN_TRIM_GAP_SEC, trimRange.end - 0.5),
              });
            }
          }}
          className={`absolute top-0 bottom-0 w-3.5 -ml-2 flex items-center justify-center rounded-r-sm bg-amber-400 hover:bg-amber-300 cursor-ew-resize z-10 shadow-md ${
            dragging === 'end' ? 'bg-amber-300 ring-2 ring-amber-200/60' : ''
          }`}
          style={{ left: `${endPct}%` }}
        >
          <span className="w-[2px] h-5 rounded-full bg-zinc-950/70" />
        </div>
      </div>
    </div>
  );
}
