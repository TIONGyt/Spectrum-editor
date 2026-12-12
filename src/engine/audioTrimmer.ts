import type { SongMetadata } from '../types/visualizer';
import { appendWavInfoMetadata } from './mp4Metadata';

/**
 * Extracts a precise trimmed AudioBuffer slice [startSec, endSec] with a gentle 10ms anti-click
 * fade at the cut boundaries so trimmed loops and exported MP4 audio sound studio-clean.
 */
export function sliceAudioBuffer(
  source: AudioBuffer,
  startSec: number,
  endSec: number
): AudioBuffer {
  const sampleRate = source.sampleRate;
  const safeStart = Math.max(0, Math.min(source.duration - 0.1, startSec));
  const safeEnd = Math.max(safeStart + 0.1, Math.min(source.duration, endSec));

  const startSample = Math.floor(safeStart * sampleRate);
  const endSample = Math.min(source.length, Math.ceil(safeEnd * sampleRate));
  const frameCount = Math.max(1, endSample - startSample);
  const numChannels = source.numberOfChannels;

  const trimmed = new AudioBuffer({
    length: frameCount,
    numberOfChannels: numChannels,
    sampleRate,
  });

  const fadeSamples = Math.min(Math.floor(sampleRate * 0.01), Math.floor(frameCount / 6));

  for (let ch = 0; ch < numChannels; ch++) {
    const srcData = source.getChannelData(ch);
    const dstData = trimmed.getChannelData(ch);
    dstData.set(srcData.subarray(startSample, startSample + frameCount));

    // Gentle 10ms anti-click fade in/out at cut points
    for (let i = 0; i < fadeSamples; i++) {
      const gain = i / fadeSamples;
      dstData[i] *= gain;
      dstData[frameCount - 1 - i] *= gain;
    }
  }

  return trimmed;
}

/**
 * Applies smooth musical cosine fade-in / fade-out envelopes to a cloned AudioBuffer.
 */
export function applyAudioFades(
  source: AudioBuffer,
  fadeInSec: number,
  fadeOutSec: number
): AudioBuffer {
  const safeIn = Math.max(0, Math.min(source.duration * 0.45, fadeInSec));
  const safeOut = Math.max(0, Math.min(source.duration * 0.45, fadeOutSec));
  if (safeIn <= 0.01 && safeOut <= 0.01) return source;

  const sampleRate = source.sampleRate;
  const numChannels = source.numberOfChannels;
  const length = source.length;
  const out = new AudioBuffer({ length, numberOfChannels: numChannels, sampleRate });

  const inSamples = Math.min(length, Math.floor(safeIn * sampleRate));
  const outSamples = Math.min(length, Math.floor(safeOut * sampleRate));

  for (let ch = 0; ch < numChannels; ch++) {
    const src = source.getChannelData(ch);
    const dst = out.getChannelData(ch);
    dst.set(src);

    if (inSamples > 0) {
      for (let i = 0; i < inSamples; i++) {
        const t = i / inSamples;
        const gain = 0.5 - 0.5 * Math.cos(Math.PI * t);
        dst[i] *= gain;
      }
    }

    if (outSamples > 0) {
      const start = length - outSamples;
      for (let i = 0; i < outSamples; i++) {
        const t = i / outSamples;
        const gain = 0.5 + 0.5 * Math.cos(Math.PI * t);
        dst[start + i] *= gain;
      }
    }
  }

  return out;
}

/**
 * Encodes an AudioBuffer into a standard lossless 16-bit stereo/mono PCM WAV Blob locally in browser.
 */
export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numSamples = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numSamples * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

/**
 * Permanently trims excess audio from a user's uploaded audio File into a crisp local WAV File.
 */
export async function createTrimmedAudioFile(
  sourceFile: File,
  startSec: number,
  endSec: number,
  metadata?: SongMetadata
): Promise<{ file: File; buffer: AudioBuffer }> {
  const arrBuf = await sourceFile.arrayBuffer();
  const ctx = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(arrBuf.slice(0));
  } finally {
    await ctx.close().catch(() => {});
  }

  const sliced = sliceAudioBuffer(decoded, startSec, endSec);
  const rawWav = audioBufferToWavBlob(sliced);
  const taggedWav = metadata ? await appendWavInfoMetadata(rawWav, metadata) : rawWav;
  const stem = (metadata?.title.trim() || sourceFile.name.replace(/\.[^/.]+$/, '')).slice(0, 48);
  const trimmedFile = new File([taggedWav], `${stem}-cut.wav`, { type: 'audio/wav' });

  return { file: trimmedFile, buffer: sliced };
}

/**
 * Exports a clean WAV audio file directly on the user's computer:
 * decoding to raw PCM strips all source ID3/Suno/Udio/AI tags, then applies user's metadata.
 */
export async function exportCleanedAudioWav(
  sourceFile: File,
  startSec: number,
  endSec: number,
  metadata: SongMetadata,
  fadeInSec = 0,
  fadeOutSec = 0
): Promise<{ blob: Blob; filename: string }> {
  const arrBuf = await sourceFile.arrayBuffer();
  const ctx = new AudioContext();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(arrBuf.slice(0));
  } finally {
    await ctx.close().catch(() => {});
  }

  const isTrimmed = startSec > 0.02 || endSec < decoded.duration - 0.02;
  const sliced = isTrimmed ? sliceAudioBuffer(decoded, startSec, endSec) : decoded;
  const active = applyAudioFades(sliced, fadeInSec, fadeOutSec);
  const rawWav = audioBufferToWavBlob(active);
  const taggedWav = await appendWavInfoMetadata(rawWav, metadata);

  const cleanTitle = metadata.title.trim();
  const cleanArtist = metadata.artist.trim();
  const rawName =
    cleanArtist && cleanTitle
      ? `${cleanArtist} - ${cleanTitle}`
      : cleanTitle || sourceFile.name.replace(/\.[^/.]+$/, '');
  const cleanStem = rawName
    .replace(/[^a-zA-Z0-9_\- ]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 56);

  return {
    blob: taggedWav,
    filename: `${cleanStem || 'audio-clean'}.wav`,
  };
}
