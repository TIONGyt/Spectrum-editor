import type { LyricLine } from '../types/visualizer';

function parseTimestampToSeconds(ts: string): number | null {
  const clean = ts.trim().replace(',', '.');
  const parts = clean.split(':');
  if (parts.length === 2) {
    const mins = Number(parts[0]);
    const secs = Number(parts[1]);
    if (Number.isFinite(mins) && Number.isFinite(secs) && mins >= 0 && secs >= 0) {
      return mins * 60 + secs;
    }
  } else if (parts.length === 3) {
    const hours = Number(parts[0]);
    const mins = Number(parts[1]);
    const secs = Number(parts[2]);
    if (
      Number.isFinite(hours) &&
      Number.isFinite(mins) &&
      Number.isFinite(secs) &&
      hours >= 0 &&
      mins >= 0 &&
      secs >= 0
    ) {
      return hours * 3600 + mins * 60 + secs;
    }
  }
  return null;
}

/**
 * Parses timed lyrics from .txt, .sub, .srt, or .lrc content.
 * Supports:
 * 1. Parenthesized lines: (01:10 ini adalah lirik baris pertama)
 * 2. Plain timestamp lines: 01:10 ini adalah lirik baris pertama
 * 3. LRC lines: [01:10] ini adalah lirik / [01:10.50] ini adalah lirik
 * 4. SRT / VTT blocks: 00:01:10,000 --> 00:01:15,000
 * 5. SubViewer .sub blocks: 00:01:10.00,00:01:15.00
 * 6. MicroDVD .sub lines: {1750}{1875}ini adalah lirik (at 25fps)
 */
export function parseLyricsText(rawText: string): LyricLine[] {
  if (!rawText || !rawText.trim()) return [];

  const normalized = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const result: LyricLine[] = [];

  const srtArrowRe =
    /^(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\s*-->\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)/;
  const subViewerRe =
    /^(\d{1,2}:\d{2}:\d{2}(?:[.,]\d{1,3})?)\s*,\s*(\d{1,2}:\d{2}:\d{2}(?:[.,]\d{1,3})?)$/;
  const microDvdRe = /^\{(\d+)\}\{(\d+)\}(.+)$/;
  const parenLineRe =
    /^\(\s*(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\s*(?:[-–|]\s*)?(.+?)\s*\)$/;
  const lrcTagRe = /\[(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)\]/g;
  const plainLineRe =
    /^(?:\[?\s*|\(\s*)?(\d{1,2}:\d{2}(?::\d{2})?(?:[.,]\d{1,3})?)(?:\s*[\])])?\s*(?:[-–|]\s*)?(.+)$/;

  let i = 0;
  let seq = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.toUpperCase() === 'WEBVTT') {
      i++;
      continue;
    }

    // 1. SRT / WebVTT block
    const srtMatch = trimmed.match(srtArrowRe);
    if (srtMatch) {
      const startSec = parseTimestampToSeconds(srtMatch[1]);
      const endSec = parseTimestampToSeconds(srtMatch[2]);
      const textParts: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== '') {
        textParts.push(lines[i].trim().replace(/<[^>]+>/g, ''));
        i++;
      }
      const text = textParts.join(' ').trim();
      if (startSec !== null && text) {
        result.push({
          id: `lyric-${seq++}`,
          startSec,
          endSec: endSec !== null && endSec > startSec ? endSec : null,
          text,
        });
      }
      continue;
    }

    // 2. SubViewer .sub block (00:01:10.00,00:01:15.00 followed by text)
    const subViewerMatch = trimmed.match(subViewerRe);
    if (subViewerMatch) {
      const startSec = parseTimestampToSeconds(subViewerMatch[1]);
      const endSec = parseTimestampToSeconds(subViewerMatch[2]);
      const textParts: string[] = [];
      i++;
      while (i < lines.length && lines[i].trim() !== '') {
        textParts.push(lines[i].trim().replace(/\[br\]/gi, ' '));
        i++;
      }
      const text = textParts.join(' ').trim();
      if (startSec !== null && text) {
        result.push({
          id: `lyric-${seq++}`,
          startSec,
          endSec: endSec !== null && endSec > startSec ? endSec : null,
          text,
        });
      }
      continue;
    }

    // Skip standalone SRT index numbers if next line is an SRT timestamp arrow
    if (/^\d+$/.test(trimmed) && i + 1 < lines.length && srtArrowRe.test(lines[i + 1].trim())) {
      i++;
      continue;
    }

    // 3. MicroDVD .sub ({startFrame}{endFrame}text)
    const microMatch = trimmed.match(microDvdRe);
    if (microMatch) {
      const fps = 25;
      const startSec = Number(microMatch[1]) / fps;
      const endSec = Number(microMatch[2]) / fps;
      const text = microMatch[3].replace(/\|/g, ' ').trim();
      if (Number.isFinite(startSec) && text) {
        result.push({
          id: `lyric-${seq++}`,
          startSec,
          endSec: Number.isFinite(endSec) && endSec > startSec ? endSec : null,
          text,
        });
      }
      i++;
      continue;
    }

    // 4. Parenthesized single line: (01:10 ini adalah lirik baris pertama)
    const parenMatch = trimmed.match(parenLineRe);
    if (parenMatch) {
      const startSec = parseTimestampToSeconds(parenMatch[1]);
      const text = parenMatch[2].trim();
      if (startSec !== null && text) {
        result.push({
          id: `lyric-${seq++}`,
          startSec,
          endSec: null,
          text,
        });
      }
      i++;
      continue;
    }

    // 5. LRC line with one or multiple [MM:SS] tags
    const lrcMatches = Array.from(trimmed.matchAll(lrcTagRe));
    if (lrcMatches.length > 0) {
      const text = trimmed.replace(lrcTagRe, '').trim();
      if (text) {
        for (const m of lrcMatches) {
          const startSec = parseTimestampToSeconds(m[1]);
          if (startSec !== null) {
            result.push({
              id: `lyric-${seq++}`,
              startSec,
              endSec: null,
              text,
            });
          }
        }
      }
      i++;
      continue;
    }

    // 6. Plain timestamp line: 01:10 ini adalah lirik baris pertama
    const plainMatch = trimmed.match(plainLineRe);
    if (plainMatch) {
      const startSec = parseTimestampToSeconds(plainMatch[1]);
      const text = plainMatch[2].replace(/\)$/, '').trim();
      if (startSec !== null && text) {
        result.push({
          id: `lyric-${seq++}`,
          startSec,
          endSec: null,
          text,
        });
      }
      i++;
      continue;
    }

    i++;
  }

  result.sort((a, b) => a.startSec - b.startSec);
  return result;
}

export interface ActiveLyricState {
  current: LyricLine;
  /** 0..1 smooth fade-in / fade-out alpha */
  alpha: number;
  /** Elapsed seconds since this lyric line started */
  elapsed: number;
}

/**
 * Finds the active lyric line at the exact playback/render timestamp,
 * computing smooth 0.22s entry and exit transitions.
 */
export function getActiveLyricAt(
  lines: LyricLine[],
  timeSec: number,
  offsetSec: number = 0
): ActiveLyricState | null {
  if (lines.length === 0) return null;
  const t = timeSec + offsetSec;

  // Binary / reverse scan for latest line whose startSec <= t
  let activeIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startSec <= t) {
      activeIdx = i;
    } else {
      break;
    }
  }

  if (activeIdx < 0) return null;
  const current = lines[activeIdx];
  const next = activeIdx + 1 < lines.length ? lines[activeIdx + 1] : null;
  const effectiveEnd =
    current.endSec !== null
      ? next
        ? Math.min(current.endSec, next.startSec)
        : current.endSec
      : next
        ? next.startSec
        : current.startSec + 10;

  if (t > effectiveEnd) return null;

  const elapsed = t - current.startSec;
  const remaining = effectiveEnd - t;
  const fadeDur = 0.22;

  let alpha = 1;
  if (elapsed < fadeDur) {
    alpha = Math.max(0, elapsed / fadeDur);
  } else if (remaining < fadeDur) {
    alpha = Math.max(0, remaining / fadeDur);
  }

  return { current, alpha, elapsed };
}
